import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { HOLES } from '../src/engine/atmosphere.ts';
import { decode, opening, type MusicFile } from '../src/engine/music.ts';
import type { Release } from '../src/engine/types.ts';
import { analysisHash, fileHash, isCurrent, readEnvelope, songsWithAudio } from '../scripts/music-files.mjs';

// No flashing (decision 6): nothing the music does may change the whole picture's brightness by 3% or
// more within a third of a second. Our own bar, far stricter than WCAG 2.3.1's flash count.
const FLASH = 0.03;
const FLASH_SECONDS = 1 / 3;

/** The largest share of a hole's opening (or filling in) that falls within FLASH_SECONDS. */
function fastestOpening(): number {
  let worst = 0;
  for (let t = 0; t < 4; t += 0.002) worst = Math.max(worst, Math.abs(opening(t + FLASH_SECONDS) - opening(t)));
  return worst;
}

/**
 * The fog's holes are the one reaction that changes the picture's brightness. `change` is how much
 * they change it from shut to fully open; they open over FOG_OPEN, so only part of that falls within
 * a third of a second (`fastestOpening`). To be measured on screen: the camera held still, the holes
 * held fully open (`journey.musicOverride` with fog 1) against shut, at several stops and accents,
 * the largest share of the picture's mean brightness found, with a margin, at these HOLES.
 * Not measured yet (2026-12-20: under software WebGL the world kept building between shots, and the
 * camera moved), so no world may open them. The pines' swing and the rings on the water move things
 * without changing how bright they are.
 */
const FOG_MEASURED: { holes: typeof HOLES; change: number } | null = null;

const releasesDir = new URL('../src/releases/', import.meta.url);
const analysis = analysisHash();
const songs = (await songsWithAudio()).filter((s) => s.present);

for (const slug of readdirSync(releasesDir).filter((s) => !s.startsWith('_') && existsSync(new URL(`${s}/release.ts`, releasesDir)))) {
  const release: Release = (await import(new URL(`${slug}/release.ts`, releasesDir).href)).default;
  const fog = release.react?.fog ?? 0;
  if (!fog) continue;
  test(`${slug}: the fog's holes never flash the picture (under ${FLASH * 100}% within a third of a second)`, (t) => {
    // The holes open as far as the accent is strong, times the world's strength.
    let strongest = 0;
    for (const s of songs.filter((s) => s.album === slug)) {
      const stored = readEnvelope(s.envelope);
      if (!stored || !isCurrent(stored, fileHash(s.mp3), analysis)) continue;
      const e = decode(stored as MusicFile);
      for (const i of e.accents) strongest = Math.max(strongest, e.kickStrengths[i]);
    }
    assert.ok(FOG_MEASURED, 'the fog holes have not been measured against the flash rule yet: see FOG_MEASURED');
    assert.deepEqual(HOLES, FOG_MEASURED.holes, 'the holes changed since they were measured: measure them again');
    const share = fastestOpening();
    const worst = FOG_MEASURED.change * fog * (strongest || 1) * share;
    t.diagnostic(`worst: ${(worst * 100).toFixed(2)}% (strongest accent ${strongest.toFixed(2)}, fog ${fog}, ${(share * 100).toFixed(0)}% of the opening within ${FLASH_SECONDS.toFixed(2)} s)`);
    assert.ok(worst < FLASH, `the holes change the picture's brightness by up to ${(worst * 100).toFixed(2)}%`);
  });
}

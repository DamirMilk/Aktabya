import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { HOLE_EDGES, holeEdge, HOLES } from '../src/engine/atmosphere.ts';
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

// The shader's hash13 and vnoise (noiseGLSL in atmosphere.ts), in JavaScript, to check HOLE_EDGES.
function hash13(x: number, y: number, z: number): number {
  const qx = Math.imul(Math.floor(x) | 0, 1597334673) >>> 0;
  const qy = Math.imul(Math.floor(y) | 0, 3812015801 | 0) >>> 0;
  const qz = Math.imul(Math.floor(z) | 0, 2798796415 | 0) >>> 0;
  let n = Math.imul((qx ^ qy ^ qz) >>> 0, 1597334673) >>> 0;
  n = Math.imul((n ^ (n >>> 15)) >>> 0, 2246822519 | 0) >>> 0;
  return ((n ^ (n >>> 13)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const ease = (f: number) => f * f * (3 - 2 * f);
  const fx = ease(x - ix), fy = ease(y - iy), fz = ease(z - iz);
  const h = (a: number, b: number, c: number) => hash13(ix + a, iy + b, iz + c);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), fx), mix(h(0, 1, 0), h(1, 1, 0), fx), fy),
    mix(mix(h(0, 0, 1), h(1, 0, 1), fx), mix(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}

test('HOLE_EDGES clear the share of the fog they say', () => {
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const values: number[] = [];
  for (let i = 0; i < 60000; i++) {
    const [x, y, z] = [rnd() * 2000, rnd() * 2000, rnd() * 2000];
    values.push(vnoise(x, y, z) * 0.65 + vnoise(x * 2.3 + 11, y * 2.3 + 11, z * 2.3 + 11) * 0.35);
  }
  for (const share of [0.1, 0.2, 0.35]) {
    const cleared = values.filter((v) => v > holeEdge(share)).length / values.length;
    assert.ok(Math.abs(cleared - share) < 0.02, `edge for ${share} clears ${cleared.toFixed(3)}`);
  }
  assert.equal(HOLE_EDGES.length, 11);
});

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

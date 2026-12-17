import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { secondsOf } from '../src/engine/timeline.ts';
import { lengthOf, mp3Seconds } from '../scripts/mp3-length.mjs';
import type { Song } from '../src/engine/types.ts';

// Every song of every release on the site (folders and files starting with _ are left out, as on the site).
const releases = new URL('../src/releases/', import.meta.url);
const pub = new URL('../public', import.meta.url);
const songs: { file: string; song: Song }[] = [];
for (const album of readdirSync(releases).filter((a) => !a.startsWith('_') && existsSync(new URL(`${a}/songs/`, releases)))) {
  for (const file of readdirSync(new URL(`${album}/songs/`, releases)).filter((f) => /^\d+-.+\.ts$/.test(f))) {
    songs.push({ file: `${album}/songs/${file}`, song: (await import(new URL(`${album}/songs/${file}`, releases).href)).default });
  }
}

test('every song with an mp3 says how long it is, so the timeline is drawn to scale', () => {
  for (const { file, song } of songs) {
    if (!song.audio) continue;
    assert.ok(secondsOf(song.length) !== undefined, `${file} has an mp3 but no length like '3:42'`);
  }
});

test("a song's length matches its mp3, within 2 seconds", () => {
  for (const { file, song } of songs) {
    if (!song.audio) continue;
    const mp3 = new URL(`${pub.href}${song.audio}`);
    if (!existsSync(mp3)) continue; // Not in this checkout; the deploy has it in storage.
    const real = mp3Seconds(readFileSync(mp3));
    if (real === undefined) continue;
    assert.ok(Math.abs(secondsOf(song.length)! - real) <= 2, `${file}: length '${song.length}', the mp3 is ${lengthOf(real)}`);
  }
});

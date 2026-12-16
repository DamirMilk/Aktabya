import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { sampleCamera } from '../src/engine/cameraPath.ts';
import { atOf, layoutOf, shotsOf } from '../src/engine/layout.ts';
import type { Release, Song, View } from '../src/engine/types.ts';

const folder = new URL('../src/releases/foggy-valley/', import.meta.url);
const load = async (file: string) => import(new URL(file, folder).href);
const release: Release = (await load('release.ts')).default;
const { height, RIVER_LEVEL, TARN } = await load('terrain.ts');
const files = readdirSync(new URL('songs/', folder)).filter((f) => /^\d+-.+\.ts$/.test(f)).sort();
const songs: (Song & { view: View })[] = [];
for (const file of files) songs.push((await load(`songs/${file}`)).default);

const path = { ...release, songs };
const layout = layoutOf(path);
const shots = shotsOf(path, layout, false, false);

/** The ground, or the water where it is higher. */
function surface(x: number, z: number): number {
  const inLake = Math.hypot(x - TARN.x, z - TARN.z) < TARN.radius * 1.3;
  return Math.max(height(x, z), inLake ? TARN.level : RIVER_LEVEL);
}

/** The song being travelled to, for a message that says where to look. */
const near = (at: number) => {
  const i = layout.songs.findIndex((m) => at <= atOf(layout, m.end, false, false));
  return i < 0 ? 'the way out' : files[i];
};

test('every song of Foggy Valley has its own place on the route', () => {
  assert.equal(songs.length, 12);
  songs.forEach((s, i) => assert.ok(s.view, `${files[i]} has no view`));
});

test('the camera stays at least 2 m above the ground and the water, all the way', () => {
  const steps = 6000; // Every half metre or so.
  for (let i = 0; i <= steps; i++) {
    const at = i / steps;
    const [x, y, z] = sampleCamera(shots, at).position;
    const clear = y - surface(x, z);
    assert.ok(clear >= 2, `${clear.toFixed(1)} m above the ground at [${[x, y, z].map(Math.round)}], on the way to ${near(at)}`);
  }
});

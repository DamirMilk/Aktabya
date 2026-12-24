import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEEP, zoneWanted } from '../src/engine/zones.ts';
import { layoutOf, atOf } from '../src/engine/layout.ts';
import { moodAt, moodKeys, moodOf } from '../src/engine/mood.ts';
import { buildChunk, CHUNK, toChunk, type ChunkData } from '../src/kit/chunk.ts';
import type { Atmosphere } from '../src/engine/types.ts';

test('a zone is built within reach and kept a little longer, whatever the height', () => {
  const zone = { center: [100, -200] as [number, number], reach: 600 };
  assert.equal(zoneWanted(zone, [[100, 900, 400]], false), true);
  assert.equal(zoneWanted(zone, [[100, 0, 401]], false), false);
  assert.equal(zoneWanted(zone, [[100, 0, 401]], true), true);
  assert.equal(zoneWanted(zone, [[100, 0, 401 + KEEP]], true), false);
});

test('one camera within reach is enough: a jump is seen from where it leaves and where it lands', () => {
  const zone = { center: [0, 0] as [number, number], reach: 300 };
  assert.equal(zoneWanted(zone, [[5000, 0, 0], [10, 0, 0]], false), true);
  assert.equal(zoneWanted(zone, [[5000, 0, 0], [900, 0, 0]], false), false);
});

const hills = (x: number, z: number) => Math.sin(x * 0.031) * 14 + Math.cos(z * 0.047 + x * 0.01) * 9 + x * 0.05;

function finish(g: Generator<void, ChunkData>): ChunkData {
  for (;;) {
    const step = g.next();
    if (step.done) return step.value;
  }
}

/** Position and normal of every ground vertex on one line, keyed by the coordinate along it. */
function edge({ position, normal, row }: ChunkData, axis: 0 | 2, value: number) {
  const out = new Map<number, number[]>();
  for (let v = 0; v < row * row; v++) {
    const p = [...position.slice(v * 3, v * 3 + 3)];
    if (p[axis] === Math.fround(value)) out.set(p[2 - axis], [...p, ...normal.slice(v * 3, v * 3 + 3)]);
  }
  return out;
}

test('neighbouring chunks agree exactly on their shared edge, points and light', () => {
  const west = finish(buildChunk(hills, [-1, 2]));
  const east = finish(buildChunk(hills, [0, 2]));
  const north = finish(buildChunk(hills, [0, 1]));
  for (const [a, b, axis, value] of [[west, east, 0, 0], [north, east, 2, 2 * CHUNK]] as const) {
    const left = edge(a, axis, value);
    assert.equal(left.size, 241);
    assert.deepEqual(left, edge(b, axis, value));
  }
});

test('a coarse chunk uses every second point of the fine one, with the same light', () => {
  const fine = edge(finish(buildChunk(hills, [0, 0])), 0, CHUNK);
  const coarse = edge(finish(buildChunk(hills, [1, 0], 2)), 0, CHUNK);
  assert.equal(coarse.size, 121);
  for (const [z, point] of coarse) assert.deepEqual(point, fine.get(z));
});

test('every ground triangle of a chunk faces up, and its normals are the slope of the ground', () => {
  const { position, normal, index, row } = finish(buildChunk((x, z) => 0.5 * x - 0.25 * z, [0, 0], 2));
  const p = (v: number) => [...position.slice(v * 3, v * 3 + 3)];
  for (let t = 0; t < (row - 1) * (row - 1) * 6; t += 3) {
    const [a, b, c] = [p(index[t]), p(index[t + 1]), p(index[t + 2])];
    assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0, `triangle ${t / 3} faces down`);
  }
  const length = Math.hypot(0.5, 1, 0.25);
  [-0.5, 1, 0.25].forEach((n, i) => assert.ok(Math.abs(normal[i] - n / length) < 1e-5));
  assert.ok(Math.max(...index) < position.length / 3);
});

const valley: Atmosphere = {
  sky: { zenith: '#6d7d82', horizon: '#c3cbc8', falloff: 2.2 },
  sun: { direction: [0.35, 0.3, -1], color: '#fff1da' },
  fog: { density: 0.014, height: 24 },
};
const layout = layoutOf({ songs: [{}, {}, {}] });

test('a world whose songs change nothing has one mood, its own', () => {
  const keys = moodKeys({ atmosphere: valley, songs: [{}, {}, {}] }, layout, false, false);
  assert.equal(keys.length, 1);
  assert.deepEqual(moodAt(keys, 0.7), moodOf(valley));
});

test('a song changes only what it names', () => {
  const m = moodOf(valley, { fog: { base: 140 }, sky: { horizon: '#ffffff' } });
  const own = moodOf(valley);
  assert.equal(m.base, 140);
  assert.equal(m.density, 0.014);
  assert.deepEqual(m.zenith, own.zenith);
  assert.deepEqual(m.horizon, [1, 1, 1]);
  assert.deepEqual(m.ground, [1, 1, 1], 'the ground follows the horizon unless the album sets it');
  assert.equal(own.base, 0);
});

test('moods hold at their song and blend between songs without a jump or an overshoot', () => {
  const songs = [{}, { atmosphere: { fog: { base: 300 }, sun: { direction: [-1, 0.1, 0] as [number, number, number] } } }, {}];
  const keys = moodKeys({ atmosphere: valley, songs }, layout, false, false);
  const at = (r: number) => moodAt(keys, atOf(layout, r, false, false));
  const { songs: marks, album } = layout;
  assert.equal(at(album.start).base, 0);
  assert.equal(at(marks[0].end).base, 0);
  assert.equal(at(marks[1].start).base, 300);
  assert.equal(at((marks[1].start + marks[1].end) / 2).base, 300);
  assert.equal(at(marks[2].start).base, 0);
  let previous = at(marks[0].end).base;
  for (let r = marks[0].end; r <= marks[1].start; r += 0.01) {
    const m = at(r);
    assert.ok(m.base >= previous - 1e-9 && m.base <= 300 + 1e-9);
    assert.ok(m.base - previous < 5, `jumped at ${r}`);
    assert.ok(Math.abs(Math.hypot(...m.sunDirection) - 1) < 1e-9);
    previous = m.base;
  }
});

test('the way out keeps the mood of the last song', () => {
  const keys = moodKeys({ atmosphere: valley, songs: [{}, {}, { atmosphere: { fog: { base: 420 } } }] }, layout, false, false);
  assert.equal(moodAt(keys, 1).base, 420);
});

test('the rough stand-in of a chunk lies on the same ground, with a sixteenth of the points', () => {
  const fine = finish(buildChunk(hills, [1, 0]));
  const rough = finish(buildChunk(hills, [1, 0], 4));
  assert.ok(rough.row * rough.row < (fine.row * fine.row) / 15);
  for (let v = 0; v < rough.row * rough.row; v += 7) {
    const [x, y, z] = rough.position.subarray(v * 3, v * 3 + 3);
    assert.ok(Math.abs(y - hills(x, z)) < 1e-3);
  }
});

test('how far a point is from a chunk', () => {
  assert.equal(toChunk([0, -3], 43, -955), 0);
  assert.equal(toChunk([1, -3], 43, -955), 357);
  assert.equal(toChunk([-2, 0], 0, -300), 500);
});

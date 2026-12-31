import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { sampleCamera } from '../src/engine/cameraPath.ts';
import { atOf, centred, layoutOf, shotsOf } from '../src/engine/layout.ts';
import type { Release, Song, View } from '../src/engine/types.ts';

const folder = new URL('../src/releases/foggy-valley/', import.meta.url);
const load = async (file: string) => import(new URL(file, folder).href);
const release: Release = (await load('release.ts')).default;
const { height, riverLevel, TARN } = await load('terrain.ts');
const files = readdirSync(new URL('songs/', folder)).filter((f) => /^\d+-.+\.ts$/.test(f)).sort();
const songs: (Song & { view: View })[] = [];
for (const file of files) songs.push((await load(`songs/${file}`)).default);

const path = centred({ ...release, songs });
const layout = layoutOf(path);
const shots = shotsOf(path, layout, false, false);

/** The ground, or the water where it is higher. */
function surface(x: number, z: number): number {
  const inLake = Math.hypot(x - TARN.x, z - TARN.z) < TARN.radius * 1.3;
  return Math.max(height(x, z), inLake ? TARN.level : riverLevel(z));
}

/** The song being travelled to, for a message that says where to look. */
const near = (at: number) => {
  const i = layout.songs.findIndex((m) => at <= atOf(layout, m.end, false, false));
  return i < 0 ? 'the way out' : files[i];
};

test('every song of Foggy Valley has its own place on the route', () => {
  assert.equal(songs.length, 13);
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

// The models are not part of the height function, so the camera is checked against their real triangles.
const { BRIDGE, MILL, HUT, CABIN, CHAPEL, toWorld } = await load('places.ts');
const { NodeIO } = await import('@gltf-transform/core');
const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
const { MeshoptDecoder } = await import('meshoptimizer');

type V = [number, number, number];

async function trianglesOf(placed: { url: string }): Promise<V[][]> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(new URL(`../public${placed.url}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
  const out: V[][] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION')!;
      const idx = prim.getIndices();
      const at = (i: number): V => {
        const v = pos.getElement(i, []);
        return toWorld(placed, [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]) as V);
      };
      const n = idx ? idx.getCount() : pos.getCount();
      for (let i = 0; i < n; i += 3) out.push([0, 1, 2].map((k) => at(idx ? idx.getScalar(i + k) : i + k)));
    }
  }
  return out;
}

/** Distance from a point to a triangle (closest point on it, as in Ericson's Real-Time Collision Detection). */
function distance(p: V, [a, b, c]: V[]): number {
  const sub = (u: V, v: V): V => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u: V, v: V) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const len = (q: V) => Math.hypot(...sub(p, q));
  const along = (o: V, d: V, t: number): V => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return len(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return len(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(along(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return len(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(along(a, ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const denom = 1 / (va + vb + vc);
  return len(along(along(a, ab, vb * denom), ac, vc * denom));
}

test('the camera keeps 1 m from every building, the bridge and the chapel', async () => {
  const steps = 12000;
  const camera = Array.from({ length: steps + 1 }, (_, i) => ({ at: i / steps, p: sampleCamera(shots, i / steps).position as V }));
  for (const [name, placed] of Object.entries({ BRIDGE, MILL, HUT, CABIN, CHAPEL })) {
    const tris = await trianglesOf(placed);
    const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
    for (const t of tris) for (const v of t) for (let k = 0; k < 3; k++) [lo[k], hi[k]] = [Math.min(lo[k], v[k]), Math.max(hi[k], v[k])];
    for (const { at, p } of camera) {
      if (p.some((v, k) => v < lo[k] - 1 || v > hi[k] + 1)) continue;
      let nearest = Infinity;
      for (const t of tris) nearest = Math.min(nearest, distance(p, t));
      assert.ok(nearest >= 1, `${nearest.toFixed(2)} m from the ${name.toLowerCase()} at [${p.map(Math.round)}], on the way to ${near(at)}`);
    }
  }
});

test('no sheep stands in a wall or inside another sheep', async () => {
  const { herd, toWall, WALL_CLEAR, SHEEP_APART } = await load('herd.ts');
  const sheep: { position: [number, number, number] }[] = herd(() => Infinity);
  assert.ok(sheep.length >= 190, `only ${sheep.length} sheep`);
  for (const s of sheep) {
    const [x, , z] = s.position;
    assert.ok(toWall(x, z) >= WALL_CLEAR, `a sheep at ${x.toFixed(1)}, ${z.toFixed(1)} stands in a wall`);
    for (const o of sheep)
      if (o !== s) assert.ok(Math.hypot(o.position[0] - x, o.position[2] - z) >= SHEEP_APART, `two sheep in each other at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test('every grave lies clear of the walls, the trodden way, the open grave and the others', async () => {
  const { graves, inside, toWay, onGrave, OPEN, GRAVE_CLEAR } = await load('graves.ts');
  type Lying = { x: number; z: number; turn: number };
  const all: Lying[] = graves(() => Infinity);
  assert.ok(all.length >= 60, `only ${all.length} graves`);
  /** Points round the edge of the 2.3 x 1 m of earth over a grave. */
  const edge = (g: Lying) =>
    [-1.15, 0, 1.15].flatMap((a) => [-0.5, 0.5].map((b) => [g.x + a * Math.cos(g.turn) + b * Math.sin(g.turn), g.z - a * Math.sin(g.turn) + b * Math.cos(g.turn)]));
  for (const g of all) {
    const where = `the grave at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`;
    assert.ok(inside(g.x, g.z) >= GRAVE_CLEAR, `${where} is in a wall or outside`);
    assert.ok(toWay(g.x, g.z) >= 1.4, `${where} lies on the way`);
    for (const [x, z] of edge(g)) {
      assert.ok(inside(x, z) > 0.4, `${where} reaches into a wall`);
      for (const o of [...all, OPEN]) {
        if (o === g) continue;
        const [along, across] = onGrave(o, x, z);
        assert.ok(Math.abs(along) > 1.15 || Math.abs(across) > 0.5, `${where} lies over the one at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
      }
    }
  }
});

test('the graveyard has a way in, and the camera passes over its walls', async () => {
  const { toWall, GATE, GRAVEYARD_WALLS } = await load('herd.ts');
  assert.ok(toWall(GATE[0], GATE[1]) > 0.9, 'something stands in the gate');
  assert.ok(GRAVEYARD_WALLS.length > 0);
  for (let i = 0; i <= 6000; i++) {
    const [x, y, z] = sampleCamera(shots, i / 6000).position;
    if (toWall(x, z) < 1) assert.ok(y - height(x, z) > 2.6, `${(y - height(x, z)).toFixed(1)} m over a wall at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('ground laid on the terrain follows its triangles, not the height function', async () => {
  const { buildChunk, drawnGround, CELL, CHUNK } = await import('../src/kit/chunk.ts');
  const build = buildChunk(height, [0, -3]);
  let step = build.next();
  while (!step.done) step = build.next();
  const { position, index, row } = step.value;
  const ground = drawnGround(height);
  // The middle of every triangle around the graveyard.
  let checked = 0;
  for (let i = 0; i < (row - 1) * (row - 1) * 6; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => (position[index[i] * 3 + k] + position[index[i + 1] * 3 + k] + position[index[i + 2] * 3 + k]) / 3);
    if (x < 40 || x > 90 || z < -992 || z > -940) continue;
    checked++;
    assert.ok(Math.abs(ground(x, z) - y) < 1e-3, `${(ground(x, z) - y).toFixed(3)} m off at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  assert.ok(checked > 2 * 28 * 28 && CHUNK / CELL === row - 1);
});

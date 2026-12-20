import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMusic, atmosphereUniforms, HOLE_EDGES, holeEdge } from '../src/engine/atmosphere.ts';
import { SILENT } from '../src/engine/music.ts';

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

test('a kick at full velocity clears 80% of the fog in its holes, never all of it; a softer one less', () => {
  const depth = (fog: number) => {
    applyMusic({ ...SILENT, index: 0, fog }, { fog: 1 }, false);
    return atmosphereUniforms.uKick.value.w;
  };
  assert.ok(Math.abs(depth(1) - 0.8) < 1e-9);
  assert.ok(Math.abs(depth(0.5) - 0.4) < 1e-9, 'in a straight line with velocity');
  assert.equal(depth(0), 0);
  applyMusic({ ...SILENT, index: 0, fog: 1 }, { fog: 1 }, true);
  assert.equal(atmosphereUniforms.uKick.value.y, 0, 'nothing with reduced motion');
});

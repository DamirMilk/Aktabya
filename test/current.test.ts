import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts-imports.ts';

const { current } = await import('../src/kit/current.ts');

/** A river 20 m wide running to +z, a rock in the middle of it at z 30. */
function run(input: object) {
  const work = current({ from: [-12, 0], size: [24, 80], step: 0.5, depth: (x: number) => (10 - Math.abs(x)) * 0.5, flow: () => [0, 1], ...input });
  let step = work.next();
  while (!step.done) step = work.next();
  const { data, width } = step.value;
  return (x: number, z: number) => {
    const n = (Math.floor(z / 0.5) * width + Math.floor((x + 12) / 0.5)) * 4;
    return { u: data[n], w: data[n + 1], foam: data[n + 2], depth: data[n + 3] };
  };
}

test('foam trails down the current behind a rock, not before it', () => {
  const at = run({ obstacles: [{ x: 0, z: 30, r: 1 }] });
  const most = (z: number) => Math.max(...[-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].map((x) => at(x, z).foam));
  assert.ok(most(29) > 0.35, `against its front: ${most(29)}`);
  assert.ok(most(34) > 0.25, `behind it: ${most(34)}`);
  assert.ok(most(34) > most(45), 'less further on');
  assert.ok(most(24) < 0.05, `none upstream: ${most(24)}`);
});

test('the current stands still in a rock, runs faster past it and turns back behind it', () => {
  const at = run({ obstacles: [{ x: 0, z: 30, r: 1 }] });
  assert.equal(Math.hypot(at(0, 30).u, at(0, 30).w), 0);
  assert.ok(at(1.6, 30).w > 1.15);
  assert.ok(at(0, 31.7).w < 0.05);
  assert.ok(at(0, 20).w > 0.9);
});

test('water without a current foams only where it falls in', () => {
  const at = run({ flow: undefined, obstacles: [{ x: 0, z: 30, r: 2, churn: 1 }] });
  assert.ok(at(0, 30).foam > 0.6);
  assert.equal(at(0, 40).foam, 0);
  assert.equal(at(5, 10).w, 0);
});

test('a bank that stands in the current foams far more than a straight one', () => {
  // The right bank steps 5 m into the river at z 40.
  const depth = (x: number, z: number) => (z > 40 ? Math.min(10 - x, 10 + x) - 5 * smooth(z - 40) * (x > 0 ? 1 : 0) : 10 - Math.abs(x)) * 0.5;
  const smooth = (v: number) => Math.min(1, Math.max(0, v / 2));
  const at = run({ depth, obstacles: [] });
  const most = (x0: number, x1: number, z0: number, z1: number) => {
    let foam = 0;
    for (let x = x0; x < x1; x += 0.5) for (let z = z0; z < z1; z += 0.5) if (at(x, z).depth > 0) foam = Math.max(foam, at(x, z).foam);
    return foam;
  };
  assert.ok(most(4, 11, 38, 44) > 2 * most(-11, 0, 38, 44), `the step ${most(4, 11, 38, 44)}, the straight bank ${most(-11, 0, 38, 44)}`);
});

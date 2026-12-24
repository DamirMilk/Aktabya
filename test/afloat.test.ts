import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts-imports.ts';

const { afloat, chop, float } = await import('../src/kit/afloat.ts');

const PLACE = { x: -14, z: -58, heading: 0.9, length: 5.5, beam: 2.1 };
const degrees = (r: number) => (r * 180) / Math.PI;

function ride(heightAt: (x: number, z: number, t: number) => number, seconds: number, dt = 1 / 60) {
  const boat = afloat();
  const most = { heave: 0, pitch: 0, roll: 0 };
  let sum = 0;
  let n = 0;
  for (let t = 0; t < seconds; t += dt, n++) {
    float(boat, dt, PLACE, (x, z) => heightAt(x, z, t));
    for (const k of ['heave', 'pitch', 'roll'] as const) most[k] = Math.max(most[k], Math.abs(boat[k].at));
    sum += boat.roll.at ** 2;
  }
  return { boat, heave: most.heave, pitch: degrees(most.pitch), roll: degrees(most.roll), usual: degrees(Math.sqrt(sum / n)) };
}

test('the river rocks the boat calmly, but for all to see', () => {
  for (const dt of [1 / 144, 1 / 60, 0.1]) {
    const r = ride((x, z, t) => chop(x, z, t, [0.35, 1]), 300, dt);
    const told = JSON.stringify({ ...r, boat: undefined });
    assert.ok(r.usual > 1 && r.roll > 2.5 && r.roll < 6, told);
    assert.ok(r.pitch > 1.5 && r.pitch < 5, told);
    assert.ok(r.heave > 0.04 && r.heave < 0.2, told);
  }
});

test('a wave from the side lifts that side, and still water lets it come to rest', () => {
  const [cos, sin] = [Math.cos(PLACE.heading), Math.sin(PLACE.heading)];
  // Higher to starboard.
  const { boat } = ride((x, z) => 0.1 * ((x - PLACE.x) * cos - (z - PLACE.z) * sin), 30);
  assert.ok(boat.roll.at > 0.08 && Math.abs(boat.pitch.at) < 0.01);
  const still = ride((_x, _z, t) => (t < 1 ? 0.3 : 0), 40);
  assert.ok(Math.abs(still.boat.heave.at) < 1e-3);
});

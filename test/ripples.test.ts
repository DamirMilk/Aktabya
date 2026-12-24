import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts-imports.ts';

const { rippleSlopes } = await import('../src/kit/ripples.ts');

test('the ripple picture repeats without a seam, is level on average, and knows how rough it is', () => {
  const size = 128;
  const r = rippleSlopes(size);
  let a = 0;
  let b = 0;
  let aa = 0;
  let bb = 0;
  let inside = 0;
  let seam = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      a += r[i];
      b += r[i + 1];
      aa += r[i + 2];
      bb += r[i + 3];
      const step = Math.abs(r[i] - r[(y * size + ((x + 1) % size)) * 4]);
      if (x === size - 1) seam += step / size;
      else inside += step / (size * (size - 1));
    }
  }
  const n = size * size;
  assert.ok(Math.abs(a / n) < 1e-3 && Math.abs(b / n) < 1e-3, 'level');
  assert.ok(Math.abs((aa + bb) / n - 1) < 1e-3, 'steepness 1');
  assert.ok(aa > 2 * bb, 'most crests lie across the wind');
  assert.ok(seam < 1.4 * inside, 'no seam');
});

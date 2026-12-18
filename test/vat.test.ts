import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { VatMeta } from '../src/kit/vat.ts';

// After ts-imports: vat.ts imports engine files without their extension.
const { Choreography } = await import('../src/kit/vat.ts');

const meta: VatMeta = JSON.parse(readFileSync(new URL('../public/models/sheep.vat.json', import.meta.url), 'utf8'));
// The shader reads rows floor(row) and floor(row) + 1: both must be the same clip's.
const inClip = (row: number) => Object.values(meta.clips).some((c) => row >= c.row && Math.floor(row) + 1 <= c.row + c.frames - 1);

test('the herd only ever reads frames of one clip, and blends between 0 and 1', () => {
  const herd = new Choreography(120, meta, { graze: 3, idle: 1 }, 5);
  for (let frame = 0; frame < 60 * 60 * 10; frame++) {
    herd.update(1 / 60);
    if (frame % 7) continue;
    for (let i = 0; i < 120; i++) {
      const [a, b, w] = herd.play.subarray(i * 4, i * 4 + 3);
      assert.ok(inClip(a) && inClip(b), `sheep ${i} reads row ${a} or ${b}, outside its clip`);
      assert.ok(w >= 0 && w <= 1, `sheep ${i} blends by ${w}`);
    }
  }
});

test('no two sheep do the same thing at the same moment, and some stand still', () => {
  const herd = new Choreography(120, meta, { graze: 3, idle: 1 }, 5);
  for (let frame = 0; frame < 60 * 90; frame++) herd.update(1 / 60);
  const before = Array.from({ length: 120 }, (_, i) => herd.play[i * 4]);
  herd.update(0.5);
  const rows = Array.from({ length: 120 }, (_, i) => herd.play[i * 4].toFixed(1));
  assert.ok(new Set(rows).size > 90, `only ${new Set(rows).size} different poses among 120 sheep`);
  const holding = before.filter((r, i) => r === herd.play[i * 4]).length;
  assert.ok(holding >= 5 && holding < 80, `${holding} of 120 sheep hold still`);
});

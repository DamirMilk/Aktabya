import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATTACK, SWAY, swayEnd, swing, treeOf } from '../src/engine/music.ts';

/** A quick twitch, the same for every tree and every length. */
const OLD = { bend: 0.08, curve: 1, attack: 0.01, hz: 2.2, damping: 0.45, hold: 0, lean: 0.6, chaos: 0, from: 120, speed: 110 };
const { heardAt, SITE, SOME, LADDERS, envelopeOf } = await import('../src/sandbox/notes.ts');

test('without hold a tree is only struck: a note\'s length changes nothing', () => {
  const w = 2 * Math.PI * 2.2;
  for (let t = 0.012; t < 1.49; t += 0.013) {
    const struck = Math.exp(-0.45 * w * t) * Math.cos(w * Math.sqrt(1 - 0.45 ** 2) * t);
    assert.ok(Math.abs(swing(t, 0, OLD) - struck) < 1e-9, `the strike at ${t}`);
    assert.ok(Math.abs(swing(t, 1.032, OLD) - struck) < 1e-9, `and with a long note at ${t}`);
  }
});

test('with hold a tree leans for as long as its note, then swings back, without a jump', () => {
  const held = { ...OLD, hold: 1 };
  assert.ok(Math.abs(swing(0.9, 1, held) - held.lean) < 0.02, 'leaning at the end of the note');
  assert.ok(swing(1.25, 1, held) < 0, 'then past rest');
  assert.equal(swing(swayEnd(1, held), 1, held), 0);
  let before = swing(0.02, 1, held);
  for (let t = 0.021; t < 3; t += 0.001) {
    const now = swing(t, 1, held);
    assert.ok(Math.abs(now - before) < 0.03, `a jump at ${t}`);
    before = now;
  }
});

test('the trees are struck together, then each swings in its own way', () => {
  const trees = SOME.map(([height, a, b]) => treeOf(height, a, b));
  const spread = (t: number, of = trees) => {
    const all = of.map((tree) => swing(t, 0.06, SWAY, tree));
    return Math.max(...all) - Math.min(...all);
  };
  assert.ok(spread(ATTACK) < 0.06, 'one strike');
  assert.ok(spread(0.6) > 0.5, `apart after half a second, ${spread(0.6).toFixed(2)}`);
  assert.equal(spread(0.6, SOME.map(([height, a, b]) => treeOf(height, a, b, 0))), 0, 'no chaos: all alike');
  assert.ok(treeOf(22, 0.5, 0.5).speed < treeOf(8, 0.5, 0.5).speed, 'tall trees are slower');
  // The calmest and the wildest tree are both still when the stroke is dropped.
  for (const b of [0, 1]) assert.ok(Math.abs(swing(swayEnd() - 1e-6, 0, SWAY, treeOf(24, 0, b))) < 2e-3);
});

test('the sandbox loops its notes: the next round is like the first, numbered on', () => {
  const { notes, loop } = LADDERS.lengths;
  assert.equal(envelopeOf(notes, loop, 2).strokeTimes.length, notes.length * 2);
  // In the third round: until then the trees still swing from the rounds before it. 0.25 s into a held note.
  const at = 4.5 + loop * 2;
  const first = heardAt(notes, loop, at);
  const second = heardAt(notes, loop, at + loop);
  assert.ok(Math.abs(first.sway - second.sway) < 1e-6 && first.sway > 0.3);
  assert.equal(second.throws[0].id - first.throws[0].id, notes.length);
  assert.deepEqual(SITE, { ...SWAY });
  const kicks = notes.map((n) => ({ ...n, drum: 'kick' as const }));
  assert.equal(heardAt(kicks, loop, at).sway, 0, 'a kick alone never throws the trees here');
});

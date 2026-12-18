import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barAt, EMPTY_SECONDS, fromBar, GAP_SECONDS, knotsOf, secondsOf } from '../src/engine/timeline.ts';

// Two worlds on the scroll, as journey.centreOf would place them: songs at 2, 4 and 6 screens,
// glide ends at 7 and 13, the second world's title at 9, the bottom of the page at 14.
const worlds = [{ songs: [{ length: '1:00' }, { length: '3:00' }] }, { songs: [{ length: '2:00' }] }];
const ticks: Record<string, number> = { '0': 0.5, '0/0': 2, '0/1': 4, '1': 9, '1/0': 11 };
const knots = knotsOf(
  worlds,
  (i, j = null) => ticks[j === null ? `${i}` : `${i}/${j}`],
  (i) => (i === 0 ? 7 : 13),
  14,
);

test('lengths read as minutes and seconds', () => {
  assert.equal(secondsOf('2:41'), 161);
  assert.equal(secondsOf('0:40'), 40);
  assert.equal(secondsOf('3:7'), undefined);
  assert.equal(secondsOf(undefined), undefined);
});

test('each song takes as much of the bar as it is long', () => {
  const first = barAt(knots, 4) - barAt(knots, 2); // 1:00
  const second = barAt(knots, 7) - barAt(knots, 4); // 3:00, to its glide end
  const third = barAt(knots, 13) - barAt(knots, 11); // 2:00
  assert.ok(Math.abs(second / first - 3) < 1e-9, `3:00 against 1:00 is ${second / first}`);
  assert.ok(Math.abs(third / first - 2) < 1e-9, `2:00 against 1:00 is ${third / first}`);
  const total = 60 + 180 + 120 + 4 * GAP_SECONDS;
  assert.ok(Math.abs(first - 60 / total) < 1e-9);
});

test('a third of the way between two ticks is a third of the song', () => {
  const a = barAt(knots, 4);
  const b = barAt(knots, 7);
  assert.ok(Math.abs(barAt(knots, 5) - (a + (b - a) / 3)) < 1e-9);
});

test('the bar runs from 0 at the top to 1 at the bottom, never back', () => {
  assert.equal(barAt(knots, 0.5), 0);
  assert.equal(barAt(knots, 14), 1);
  let previous = 0;
  for (let x = 0.5; x <= 14; x += 0.05) {
    const now = barAt(knots, x);
    assert.ok(now >= previous - 1e-12, `went back at ${x}`);
    previous = now;
  }
});

test('a world without songs gets room for its name, and no error', () => {
  const k = knotsOf([{ songs: [] }, { songs: [{ length: '1:00' }] }], (i, j = null) => (j === null ? i * 5 + 0.5 : i * 5 + 2), () => 8, 9);
  // Its stretch (title to the next title) is EMPTY_SECONDS; then the second world: gap, its song, gap.
  const total = EMPTY_SECONDS + GAP_SECONDS + 60 + GAP_SECONDS;
  assert.ok(Math.abs(barAt(k, 5.5) - EMPTY_SECONDS / total) < 1e-9);
  assert.equal(barAt(k, 9), 1);
});

test('a click on the bar finds the song under it and how far into it', () => {
  // A third of the way through the 3:00 song (from its tick at 4 to its glide end at 7).
  const at = barAt(knots, 5);
  const found = fromBar(knots, at);
  assert.ok(Math.abs(found.at - 5) < 1e-9);
  assert.deepEqual({ ...found.song, share: Math.round(found.song!.share * 1000) / 1000 }, { index: 0, song: 1, share: 0.333 });
});

test('a click between songs (an album title, a gap) is no song', () => {
  assert.equal(fromBar(knots, barAt(knots, 1)).song, undefined, 'album title to first song');
  assert.equal(fromBar(knots, barAt(knots, 8)).song, undefined, 'last song to the next album');
  assert.equal(fromBar(knots, 1).song, undefined);
});

test('bar to scroll and back lands where it started', () => {
  for (let x = 0.5; x <= 14; x += 0.37) {
    const back = fromBar(knots, barAt(knots, x)).at;
    assert.ok(Math.abs(back - x) < 1e-9, `${x} came back as ${back}`);
  }
});

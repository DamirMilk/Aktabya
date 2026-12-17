import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrivalOf, boundaries, locate, progressOf } from '../src/engine/route.ts';
import { checkShots, sampleCamera, stayThenGo, steady, TRAVEL_SECONDS, travelSeconds } from '../src/engine/cameraPath.ts';
import type { Shot } from '../src/engine/types.ts';

const b = boundaries([3, 3, 4]);

test('top of the page is the first stop at progress 0, the bottom is the last stop at 1', () => {
  assert.deepEqual(locate(b, 0.5), { from: 0, to: 0, mix: 0, active: 0 });
  assert.equal(progressOf(b, 0, 0.5), 0);
  assert.deepEqual(locate(b, 9.5), { from: 2, to: 2, mix: 0, active: 2 });
  assert.equal(progressOf(b, 2, 9.5), 1);
});

test('the mix runs 0 to 1 across a boundary without a jump', () => {
  let previous = -1;
  for (let c = 2.5; c <= 3.5; c += 0.01) {
    const s = locate(b, c);
    const mix = s.from === s.to ? s.active : s.mix;
    assert.ok(mix >= previous - 1e-9, `mix went back at ${c}`);
    assert.ok(mix - Math.max(previous, 0) < 0.02, `mix jumped at ${c}`);
    previous = mix;
  }
  assert.equal(locate(b, 3.2).active, 1);
  assert.equal(locate(b, 2.8).active, 0);
});

test('jumping to a stop lands outside any transition', () => {
  for (const i of [0, 1, 2]) {
    const s = locate(b, arrivalOf(b, i) + 0.5);
    assert.deepEqual(s, { from: i, to: i, mix: 0, active: i });
  }
});

test('a single release works', () => {
  const one = boundaries([2]);
  assert.equal(locate(one, 1.5).active, 0);
  assert.equal(progressOf(one, 0, 1.5), 1);
});

const shots: Shot[] = [
  { at: 0, position: [0, 0, 0], target: [0, 0, -1] },
  { at: 0.3, position: [0, 10, -5], target: [0, 0, -10], fov: 40 },
  { at: 1, position: [0, 12, -50], target: [0, 0, -90] },
];

test('the camera passes through its shots and holds outside them', () => {
  for (const s of shots) assert.deepEqual(sampleCamera(shots, s.at).position, s.position);
  assert.deepEqual(sampleCamera(shots, -1).position, [0, 0, 0]);
  assert.deepEqual(sampleCamera(shots, 2).position, [0, 12, -50]);
  assert.equal(sampleCamera(shots, 0.3).fov, 40);
});

test('the camera does not overshoot a shot or jump', () => {
  let y = 0;
  for (let at = 0; at <= 1; at += 0.005) {
    const next = sampleCamera(shots, at).position[1];
    assert.ok(next >= y - 1e-9 && next <= 12 + 1e-9);
    assert.ok(next - y < 0.4);
    y = next;
  }
});

test('shots out of order are rejected by name', () => {
  assert.throws(() => checkShots('my-single', [shots[1], shots[0]]), /my-single/);
  assert.throws(() => checkShots('my-single', []), /my-single/);
});

// Inside a world: album, songs, and the camera path through them.
import { atOf, fillViews, focusOf, glideEnd, layoutOf, shotsOf, songLevel } from '../src/engine/layout.ts';
import type { View } from '../src/engine/types.ts';

const v = (z: number): View => ({ position: [0, 10, z], target: [0, 0, z - 100] });
const album = { arrive: [v(100)], leave: [v(-300)], songs: [{ view: v(0) }, { view: v(-100), via: [v(-50)] }, { view: v(-200) }] };

test('every song gets a stretch of scroll, after the album title and in order', () => {
  const l = layoutOf(album);
  assert.equal(l.album.start, 0.5);
  let previous = l.album.end;
  for (const m of l.songs) {
    assert.ok(m.start > previous && m.end > m.start);
    previous = m.end;
  }
  assert.ok(l.length - 0.5 > previous, 'room to leave after the last song');
  assert.ok(l.songs[1].start - l.songs[0].end > l.songs[2].start - l.songs[1].end, 'via points add travel');
});

test('adding a song makes the world longer and leaves the earlier stops where they were', () => {
  const before = layoutOf(album);
  const after = layoutOf({ ...album, songs: [...album.songs, { view: v(-250) }] });
  assert.deepEqual(after.songs.slice(0, 3), before.songs);
  assert.ok(after.length > before.length);
});

test('a world without songs still has a way in and out', () => {
  const l = layoutOf({ songs: [] });
  assert.ok(l.length >= 2);
  const shots = shotsOf({ arrive: [v(0)], leave: [v(-100)], songs: [] }, l, false, false);
  assert.deepEqual(shots.map((s) => s.at), [0, 1]);
});

test('the camera stands at each song view while its text shows', () => {
  for (const [first, last] of [[true, false], [false, false], [false, true], [true, true]]) {
    const l = layoutOf(album);
    const shots = shotsOf(album, l, first, last);
    checkShots('album', shots);
    const from = first ? 0.5 : -0.5;
    const to = last ? l.length - 0.5 : l.length + 0.5;
    l.songs.forEach((m, i) => {
      const at = (m.start - from) / (to - from);
      assert.deepEqual(sampleCamera(shots, at).position, album.songs[i].view.position);
      assert.deepEqual(focusOf(l, m.start + 0.01), { album: false, song: i });
    });
    assert.equal(shots[0].at, 0);
    assert.equal(shots.at(-1)!.at, 1);
  }
});

test('between stops no text shows, and songs crossfade', () => {
  const l = layoutOf(album);
  const gap = (l.songs[0].end + l.songs[1].start) / 2;
  assert.deepEqual(focusOf(l, gap), { album: false, song: null });
  assert.deepEqual(focusOf(l, 0.6), { album: true, song: null });
  assert.equal(songLevel(l, 0, l.songs[0].start + 0.5), 1);
  assert.ok(songLevel(l, 0, gap) > 0 && songLevel(l, 0, gap) < 1);
  assert.equal(songLevel(l, 0, l.songs[2].start), 0);
});

test('songs without a view are spread between the stops around them', () => {
  const views = fillViews([v(100)], [{}, { view: v(0) }, {}, {}], [v(-300)]);
  assert.deepEqual(views.map((w) => w.position[2]), [50, 0, -100, -200]);
});

test('while a song plays the camera glides to the next song, and after the last one part of the way out', () => {
  for (const [first, last] of [[true, false], [false, true]]) {
    const l = layoutOf(album);
    const shots = shotsOf(album, l, first, last);
    for (const i of [0, 1]) {
      const end = sampleCamera(shots, atOf(l, glideEnd(l, i), first, last));
      assert.deepEqual(end.position, album.songs[i + 1].view.position);
    }
    const tail = glideEnd(l, 2);
    assert.ok(tail > l.songs[2].end && tail < l.length - 0.5);
  }
});

test('a steady glide covers the same distance in every part of the song', () => {
  const l = layoutOf(album);
  const shots = shotsOf(album, l, false, false);
  const from = atOf(l, l.songs[0].start, false, false);
  const to = atOf(l, glideEnd(l, 0), false, false);
  const way = steady(shots, from, to);
  assert.ok(Math.abs(way(0) - from) < 1e-9 && Math.abs(way(1) - to) < 1e-9);
  const z = (t: number) => sampleCamera(shots, way(t)).position[2];
  const whole = Math.abs(z(1) - z(0));
  for (let i = 0; i < 10; i++) {
    const part = Math.abs(z((i + 1) / 10) - z(i / 10)) / whole;
    assert.ok(part > 0.07 && part < 0.13, `part ${i + 1} of 10 covers ${(part * 100).toFixed(1)}% of the way`);
  }
});

test('the arrows step through every album title and song, from wherever the camera is', async () => {
  const { stepFrom } = await import('../src/engine/route.ts');
  const marks = [
    { index: 0, song: null, at: 0.5 },
    { index: 0, song: 0, at: 2.1 },
    { index: 0, song: 1, at: 4.1 },
    { index: 1, song: null, at: 6.5 },
  ];
  // Standing at a song, or a little past it as the camera creeps on.
  assert.equal(stepFrom(marks, 2.1, 1)?.song, 1);
  assert.equal(stepFrom(marks, 2.3, -1)?.song, null);
  assert.equal(stepFrom(marks, 4.2, 1)?.index, 1);
  // Halfway between two songs: forwards to the next, back to the one just left.
  assert.equal(stepFrom(marks, 3.1, 1)?.song, 1);
  assert.equal(stepFrom(marks, 3.1, -1)?.song, 0);
  // Nothing before the first or after the last.
  assert.equal(stepFrom(marks, 0.5, -1), null);
  assert.equal(stepFrom(marks, 6.5, 1), null);
});

test('a song glide sets off and arrives gently, and covers the whole way', async () => {
  const { eased } = await import('../src/engine/cameraPath.ts');
  assert.equal(eased(0, 240), 0);
  assert.equal(eased(240, 240), 1);
  // No jump in speed anywhere: compare the step at the very start and end with a steady one.
  const step = (t: number) => eased(t + 0.1, 240) - eased(t, 240);
  assert.ok(step(0) < step(120) / 20, 'starts from rest');
  assert.ok(step(239.9) < step(120) / 20, 'comes to rest');
  // Speed never falls back in the middle and the whole way is covered once.
  let last = 0;
  for (let t = 0; t <= 240; t += 0.5) {
    const f = eased(t, 240);
    assert.ok(f >= last - 1e-12 && f <= 1 + 1e-12);
    last = f;
  }
  // Short songs ease for a quarter of their length at most.
  assert.ok(Math.abs(eased(10, 20) - 0.5) < 1e-9);
});

test('the camera stays on a song until its last stretch, then travels on and arrives as it ends', () => {
  const song = 161; // Hungry Soil
  assert.equal(stayThenGo(song / 2, song).go, 0, 'halfway through it is still at the stop');
  assert.equal(stayThenGo(song - TRAVEL_SECONDS - 0.1, song).go, 0, 'until the last stretch');
  assert.ok(stayThenGo(song - TRAVEL_SECONDS + 2, song).go > 0, 'then it sets off');
  assert.equal(stayThenGo(song, song).go, 1, 'and is at the next stop as the song ends');
  let previous = 0;
  for (let t = 0; t <= song; t += 0.25) {
    const { go } = stayThenGo(t, song);
    assert.ok(go >= previous - 1e-12, `went back at ${t}`);
    assert.ok(go - previous < 0.03, `jumped at ${t}`);
    previous = go;
  }
});

test('a short song still stays for two thirds of it', () => {
  assert.equal(stayThenGo(25, 40).go, 0);
  assert.ok(stayThenGo(30, 40).go > 0);
  assert.equal(stayThenGo(40, 40).go, 1);
});

test('the way on takes as long as its metres need, within limits', () => {
  assert.equal(travelSeconds(240), 20);
  assert.equal(travelSeconds(20), 8);
  assert.equal(travelSeconds(1000), 30);
  // A 30 s way in a 40 s song still leaves two thirds of it at the stop.
  assert.equal(stayThenGo(26, 40, 30).go, 0);
});

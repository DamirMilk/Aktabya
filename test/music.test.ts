import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as m from '../scripts/music-analysis.mjs';
import { analysisHash, drumsKey, fileHash, isCurrent, readEnvelope, songsWithAudio, sourceHash } from '../scripts/music-files.mjs';
import { mp3Seconds } from '../scripts/mp3-length.mjs';
import {
  ATTACK, BLAST, BLAST_SLOTS, blastsAt, decode, faded, cleared, FOG_LENGTH, FOG_QUICKEST, FOG_SETTLE, FOG_SLOWEST, fly, fogAt, settleOf, CRASH, RIDE, GATE_SECONDS, HIT_ATTACK, HIT_DECAY, hitAt, KICK, puffsAt, QUAKE_SECONDS, SURGE, surgeEnd, surgeHeight, surgeWidth, SURGE_SLOTS, surgesAt, SCARE, SCARE_SLOTS, scareEnd, scaresAt, SNARE, THROW_SLOTS, throwsAt,
  quakeAt, sample, SILENT, stepGate, stilled, SWAY, swayAt, swayEnd, swing, valuesAt,
  type Envelope,
} from '../src/engine/music.ts';

const SR = m.SAMPLE_RATE;

/** Levels are mean square in dB, as in the analysis: a sine of amplitude a is 10 log10(a^2 / 2). */
const sineAmp = (db: number) => Math.sqrt(2 * 10 ** (db / 10));
const noiseAmp = (db: number) => Math.sqrt(3 * 10 ** (db / 10)); // uniform noise in [-a, a]

function silence(seconds: number) {
  return new Float32Array(Math.round(seconds * SR));
}
function addSine(x: Float32Array, hz: number, db: number, from = 0, to = x.length / SR, fadeIn = 0) {
  const a = sineAmp(db);
  for (let i = Math.round(from * SR); i < Math.min(x.length, Math.round(to * SR)); i++) {
    const t = i / SR;
    const fade = fadeIn ? Math.min(1, (t - from) / fadeIn) : 1;
    x[i] += a * fade * Math.sin(2 * Math.PI * hz * t);
  }
  return x;
}
let seed = 1;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
function addNoise(x: Float32Array, db: number, from = 0, to = x.length / SR) {
  const a = noiseAmp(db);
  for (let i = Math.round(from * SR); i < Math.min(x.length, Math.round(to * SR)); i++) x[i] += a * random();
  return x;
}

const curveOf = (b64: string) => Array.from(Buffer.from(b64, 'base64'), (v) => v / 255);
const run = (x: Float32Array) => m.analyse([x], SR);
/** Where a level in dBFS lands on a curve's fixed range. */
const on = ([lo, hi]: number[], db: number) => Math.min(1, Math.max(0, (db - lo) / (hi - lo)));
const inRange = ([lo, hi]: number[], share: number) => lo + share * (hi - lo);

test('a steady tone gives flat curves and no hits', () => {
  const e = run(addSine(silence(20), 440, inRange(m.ENERGY_DB, 0.5)));
  for (const name of ['energy', 'swell'] as const) {
    const c = curveOf(e[name]);
    assert.ok(Math.max(...c) - Math.min(...c) <= 2 / 255, `${name} moves on a steady tone`);
  }
  assert.deepEqual(e.hits, []);
  assert.deepEqual(e.quakes, []);
});

test('energy is centred: half way up no later than 0.3 s after a step up, down within 2.5 s after a step down', () => {
  const quiet = inRange(m.ENERGY_DB, 0.15);
  const loud = inRange(m.ENERGY_DB, 0.85);
  const half = on(m.ENERGY_DB, (quiet + loud) / 2);
  const up = curveOf(run(addSine(addSine(silence(20), 440, quiet, 0, 10), 440, loud, 10, 20)).energy);
  const upAt = up.findIndex((v) => v >= half) / m.RATE;
  assert.ok(upAt <= 10.3, `half way at ${upAt} s`);
  assert.ok(upAt > 6, `half way already at ${upAt} s`);
  const down = curveOf(run(addSine(addSine(silence(20), 440, loud, 0, 10), 440, quiet, 10, 20)).energy);
  const downAt = down.findIndex((v) => v <= half) / m.RATE;
  assert.ok(downAt >= 10 && downAt <= 12.5, `half way down at ${downAt} s`);
});

test('a 1 s break in a song hardly moves energy (power is smoothed, not decibels)', () => {
  const db = inRange(m.ENERGY_DB, 0.6);
  const c = curveOf(run(addSine(addSine(silence(20), 440, db, 0, 10), 440, db, 11, 20)).energy);
  const steady = c[5 * m.RATE];
  const lowest = Math.min(...c.slice(9 * m.RATE, 12 * m.RATE));
  assert.ok(steady - lowest < 0.1, `energy drops by ${(steady - lowest).toFixed(3)}`);
});

test('one scale for all songs: the same tone 12 dB quieter gives a lower energy', () => {
  const db = inRange(m.ENERGY_DB, 0.9);
  const loud = curveOf(run(addSine(silence(10), 440, db)).energy)[100];
  const quiet = curveOf(run(addSine(silence(10), 440, db - 12)).energy)[100];
  assert.ok(quiet < loud - 0.2, `${quiet} against ${loud}`);
});

test('a 60 Hz tone moves low and not air, an 8 kHz tone the reverse', () => {
  const bass = run(addSine(silence(10), 60, -12));
  assert.ok(curveOf(bass.low)[100] > 0.5);
  assert.equal(Math.max(...curveOf(bass.air)), 0);
  const high = run(addSine(silence(10), 8000, -12));
  assert.ok(curveOf(high.air)[100] > 0.5);
  assert.equal(Math.max(...curveOf(high.low)), 0);
});

test('a sharp burst in quiet noise is a hit, on time', () => {
  const x = addNoise(addNoise(silence(30), -60), -15, 12, 12.1);
  const { hits } = run(x);
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(hits[0] - 12) <= 0.1, `hit at ${hits[0]}`);
});

test('hits: at most one per started minute, at least 8 s apart, none under the floor', () => {
  const tenApart = addNoise(silence(60), -60);
  for (let t = 5; t < 60; t += 10) addNoise(tenApart, -15, t, t + 0.1);
  assert.equal(run(tenApart).hits.length, 1);

  const twoApart = addNoise(silence(120), -60);
  for (let t = 3; t < 118; t += 2) addNoise(twoApart, -15, t, t + 0.1);
  const { hits } = run(twoApart);
  assert.ok(hits.length >= 1 && hits.length <= 2);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i] - hits[i - 1] >= m.HIT_GAP);

  const faint = silence(30);
  for (let t = 5; t < 30; t += 10) addNoise(faint, -60, t, t + 0.1);
  assert.deepEqual(run(faint).hits, []);
});

test('silence gives zeros, not NaN', () => {
  const e = run(silence(10));
  for (const name of ['energy', 'swell', 'low', 'air'] as const) assert.ok(curveOf(e[name]).every((v) => v === 0));
  assert.deepEqual(e.hits, []);
  assert.deepEqual(e.quakes, []);
  assert.equal(e.seconds, 10);
});

test('a sudden strong 40 Hz burst is a quake, on time; quieter, slower or higher ones are not', () => {
  const strong = m.QUAKE_FLOOR + 8;
  const quake = run(addSine(silence(40), 40, strong, 20, 20.3)).quakes;
  assert.equal(quake.length, 1);
  assert.ok(Math.abs(quake[0][0] - 20) <= 0.1, `quake at ${quake[0][0]}`);
  assert.ok(quake[0][1] > 0 && quake[0][1] <= 1);

  assert.deepEqual(run(addSine(silence(40), 40, m.QUAKE_FLOOR - 3, 20, 20.3)).quakes, [], 'under the floor');
  assert.deepEqual(run(addSine(silence(40), 40, strong, 5, 40, 5)).quakes, [], 'a drone fading in');
  assert.deepEqual(run(addSine(silence(40), 80, strong, 20, 20.3)).quakes, [], 'above the band');
});

test('equal quakes are taken earliest first, then 60 s apart', () => {
  const x = silence(110);
  for (let t = 10; t < 100; t += 20) addSine(x, 40, m.QUAKE_FLOOR + 8, t, t + 0.3);
  const times = run(x).quakes.map(([t]) => t);
  assert.equal(times.length, 2, `quakes at ${times}`);
  assert.ok(Math.abs(times[0] - 10) <= 0.1 && Math.abs(times[1] - 70) <= 0.1, `quakes at ${times}`);
});

/** A kick drum: a 60 Hz thump that dies away over about 0.1 s, at `db` (a sine's level at its start). */
function addKick(x: Float32Array, at: number, db: number) {
  const a = sineAmp(db);
  for (let i = Math.round(at * SR); i < Math.min(x.length, Math.round((at + 0.4) * SR)); i++) {
    const t = i / SR - at;
    x[i] += a * Math.exp(-t / 0.1) * Math.sin(2 * Math.PI * 60 * t);
  }
  return x;
}

test('every kick is found where it is heard, louder ones stronger', () => {
  const x = silence(12);
  const times = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5];
  times.forEach((t, i) => addKick(x, t, m.KICK_FLOOR + (i % 2 ? 6 : 16)));
  const { kicks } = run(x);
  assert.equal(kicks.length, times.length, `kicks at ${kicks.map(([t]) => t)}`);
  kicks.forEach(([t], i) => assert.ok(Math.abs(t - times[i]) <= 0.03, `kick at ${t}, not ${times[i]}`));
  assert.ok(kicks[0][1] > kicks[1][1], 'the louder kick is the stronger');
  for (const [, strength] of kicks) assert.ok(strength > 0 && strength <= 1);
});

test('no kicks under the floor, and a held bass note is no kick', () => {
  const quiet = silence(6);
  for (let t = 1; t < 5; t += 0.5) addKick(quiet, t, m.KICK_FLOOR - 8);
  assert.deepEqual(run(quiet).kicks, []);
  const held = addSine(silence(8), 55, m.KICK_FLOOR + 14, 2, 8);
  assert.deepEqual(run(held).kicks, [], 'a bass note that goes on is not a kick');
});

test('every cymbal stroke is found where it is heard, and a kick is none', () => {
  const x = silence(6);
  const times = [1, 1.25, 1.5, 2, 3];
  for (const t of times) addNoise(x, m.CYMBAL_FLOOR + 15, t, t + 0.004);
  // The noise's top above 5 kHz is about half of it; a short burst surges on in the filter.
  const { cymbals } = run(x);
  assert.equal(cymbals.length, times.length, `cymbals at ${cymbals.map(([t]) => t)}`);
  cymbals.forEach(([t], i) => assert.ok(Math.abs(t - times[i]) <= 0.015, `cymbal at ${t}, not ${times[i]}`));
  assert.deepEqual(run(addKick(silence(4), 1, m.KICK_FLOOR + 16)).cymbals, []);
});

test("the analysis module's hash is the same with CRLF and LF line endings", () => {
  assert.equal(sourceHash('const a = 1;\r\nconst b = 2;\r\n'), sourceHash('const a = 1;\nconst b = 2;\n'));
  assert.notEqual(sourceHash('const a = 1;\n'), sourceHash('const a = 2;\n'));
});

// Missing or stale envelopes are skipped, not failed: CI makes them before the build (and a song whose
// analysis failed there must not stop the deploy), and envelopes made in CI are not in a local checkout.
const analysis = analysisHash();
for (const s of (await songsWithAudio()).filter((s) => s.present)) {
  test(`the envelope of ${s.key} fits its mp3`, (t) => {
    const envelope = readEnvelope(s.envelope);
    if (!isCurrent(envelope, fileHash(s.mp3), analysis, drumsKey(s.drums, s.song.drums))) {
      t.skip(`${envelope ? 'stale' : 'missing'}: run npm run music ${s.key}`);
      return;
    }
    const seconds = mp3Seconds(readFileSync(s.mp3));
    if (seconds !== undefined) assert.ok(Math.abs(envelope.seconds - seconds) <= 0.5, `${envelope.seconds} s, the mp3 is ${seconds} s`);
    for (const name of ['energy', 'swell', 'low', 'air']) {
      const length = Buffer.from(envelope[name], 'base64').length;
      assert.ok(Math.abs(length - envelope.seconds * envelope.rate) <= 1.5, `${name} has ${length} values`);
    }
    for (const h of envelope.hits) assert.ok(h >= 0 && h <= envelope.seconds);
    for (const [q, strength] of envelope.quakes) assert.ok(q >= 0 && q <= envelope.seconds && strength >= 0 && strength <= 1);
  });
}

// At run time (src/engine/music.ts).
const envelope = (values: number[], hits: number[] = [], quakes: [number, number][] = [], kicks: [number, number][] = [], rides: [number, number][] = [], snares: [number, number][] = []): Envelope => {
  const curve = Uint8Array.from(values);
  const file = { version: 1, seconds: values.length / 20, rate: 20, energy: '', swell: '', low: '', air: '', hits, quakes, kicks, rides, snares };
  return { ...decode(file), energy: curve, swell: curve, low: curve, air: curve };
};

test('decode reads the stored bytes back', () => {
  const e = decode({ version: 1, seconds: 0.15, rate: 20, energy: btoa('\x00\x80\xff'), swell: '', low: '', air: '', hits: [1], quakes: [], kicks: [[0.1, 0.5]], rides: [[0.05, 0.3]] });
  assert.deepEqual(Array.from(e.strokeTimes), [0.05, 0.1], 'kicks and rides in time order');
  assert.deepEqual(Array.from(e.strokeKind), [RIDE, KICK]);
  assert.deepEqual(Array.from(e.energy), [0, 128, 255]);
  assert.deepEqual(e.hits, [1]);
});

test('sample interpolates between values, reads ahead and holds at both ends', () => {
  const e = envelope([0, 255, 0]);
  assert.equal(sample(e, 'energy', 0), 0);
  assert.equal(sample(e, 'energy', 0.025), 0.5);
  assert.equal(sample(e, 'energy', 0.05), 1);
  assert.equal(sample(e, 'energy', 0, 0.05), 1, 'lead');
  assert.equal(sample(e, 'energy', -3), 0);
  assert.equal(sample(e, 'energy', 99), 0);
  assert.equal(sample(envelope([]), 'energy', 1), 0);
});

test('a hit rises from the moment it is heard, then falls, without a step', () => {
  const e = envelope(new Array(400).fill(0), [5]);
  assert.equal(hitAt(e, 4.99), 0);
  assert.equal(hitAt(e, 5), 0);
  assert.equal(hitAt(e, 5 + HIT_ATTACK), 1);
  assert.equal(hitAt(e, 5 + HIT_ATTACK + HIT_DECAY + 0.01), 0);
  for (let t = 4; t < 10; t += 0.016) assert.ok(Math.abs(hitAt(e, t + 0.016) - hitAt(e, t)) < 0.03, `step at ${t}`);
});

test('quakeAt gives the latest quake for QUAKE_SECONDS after it', () => {
  const e = envelope(new Array(400).fill(0), [], [[5, 0.8]]);
  assert.equal(quakeAt(e, 4.9), null);
  assert.deepEqual(quakeAt(e, 5), { age: 0, strength: 0.8 });
  assert.ok(Math.abs(quakeAt(e, 6)!.age - 1) < 1e-9);
  assert.equal(quakeAt(e, 5 + QUAKE_SECONDS), null);
});

// A beat: a kick and a snare every half second for 30 s, every fourth one loud, a ride between them.
const beat: [number, number][] = Array.from({ length: 60 }, (_, i) => [i * 0.5, i % 4 ? 0.5 : 0.9]);
const hats: [number, number][] = Array.from({ length: 60 }, (_, i) => [i * 0.5 + 0.25, 0.8]);
const beating = envelope(new Array(600).fill(0), [], [], beat, hats, beat);

test('a snare throws a tree from its beat on: out to 1 within its attack, back past rest, settling', () => {
  assert.equal(swing(0), 0);
  assert.ok(swing(0.01, 1) > 0, 'it starts on the beat');
  assert.ok(swing(SWAY.attack, 2 * SWAY.attack) > 0.99, 'all of it at the end of the attack, while the note holds it');
  let back = 0;
  for (let t = 0; t < swayEnd(); t += 0.001) back = Math.min(back, swing(t));
  assert.ok(back < -0.1 && back > -1, 'it swings back past rest');
  assert.equal(swing(swayEnd()), 0);
  assert.equal(swayAt(beating, -1), 0);
    const snares = envelope(new Array(600).fill(0), [], [], [], [], beat);
  const once = song({ snares: [[2, 0.9, 1]] });
  assert.equal(swayAt(once, 1.999), 0);
  assert.ok(swayAt(once, 2 + SWAY.attack) > 0.99 * 0.9 ** SWAY.curve, 'a snare throws the trees');
  assert.equal(swayAt(beating, 10.26), swayAt(snares, 10.26), 'the trees do not answer the kick or the ride');
});

test('a kick clears the fog at once, by its velocity; the fog comes back over its note length', () => {
  assert.equal(cleared(0, 1), 0);
  assert.ok(cleared(ATTACK, 1000) > 0.999, 'all of it within ATTACK');
  assert.ok(cleared(0.2, 1) > 0.85, 'coming back slowly at first');
  assert.equal(cleared(1, 1), 0, 'back after its settling time');
  assert.equal(settleOf(0.03), 0.03 * FOG_LENGTH, 'a 30 ms note: back in 0.3 s');
  assert.equal(settleOf(0.24), 0.24 * FOG_LENGTH);
  assert.equal(settleOf(0.001), FOG_QUICKEST);
  assert.equal(settleOf(5), FOG_SLOWEST);
  assert.equal(settleOf(undefined), FOG_SETTLE);
  const one = (v: number, length: number) => envelope(new Array(400).fill(0), [], [], [[1, v, length]]);
  assert.ok(Math.abs(fogAt(one(0.9, 0.1), 1 + ATTACK).open - 0.9) < 1e-3, 'a hard kick clears a lot');
  assert.ok(Math.abs(fogAt(one(0.3, 0.1), 1 + ATTACK).open - 0.3) < 1e-3, 'a soft one a little');
  assert.equal(fogAt(one(0.9, 0.1), 0.99).open, 0, 'nothing before the kick');
  assert.ok(fogAt(one(0.9, 0.5), 3).open > fogAt(one(0.9, 0.1), 3).open, 'a longer note: the fog comes back more slowly');
  assert.equal(fogAt(one(0.9, 0.1), 1 + 0.1 * FOG_LENGTH).open, 0);
  // On the beat, every kick clears further on top of what is still clear, never past all of it.
  const before = fogAt(beating, 10.49).open;
  const after = fogAt(beating, 10.5 + ATTACK).open;
  assert.ok(after > before, 'the next kick shows');
  assert.ok(after < 1);
  assert.equal(fogAt(beating, 12.3).seed, 0, 'the holes stay in place');
});

const song = (parts: object) => decode({ version: 3, seconds: 60, rate: 20, energy: '', swell: '', low: '', air: '', hits: [], quakes: [], kicks: [], ...parts });

test('the water gets the last few rides, newest first', () => {
  const surges = surgesAt(beating, 10.3);
  assert.ok(surges.length > 1 && surges.length <= SURGE_SLOTS);
  for (let k = 1; k < surges.length; k++) assert.ok(surges[k].age > surges[k - 1].age);
  for (const k of surges) assert.ok(k.age >= 0 && k.age < surgeEnd());
  assert.ok(surges.every((k) => Math.abs(k.strength - 0.8) < 1e-6), 'the rides, not the kicks');
  assert.deepEqual(surgesAt(beating, -1), []);
});

test('a wave is there at once, as high as the velocity, broader for a longer note, and gone once past', () => {
  for (const start of [SURGE.near, SURGE.from]) {
    assert.equal(surgeHeight(0, 1, start), 0);
    assert.ok(surgeHeight(0.01, 1, start) > 0.1 * SURGE.height, 'it shows within 10 ms');
    assert.ok(surgeHeight(1, 1, start) > 0.99 * SURGE.height);
    assert.ok(surgeHeight(1, 0.4, start) < 0.4 * surgeHeight(1, 1, start));
    assert.ok(surgeHeight(start / SURGE.speed, 1, start) > 0.99 * SURGE.height, 'still whole when it reaches us');
    assert.ok(Math.abs(surgeHeight(surgeEnd(), 1, start)) < 1e-6);
  }
  assert.equal(surgeWidth(0), SURGE.width);
  assert.equal(surgeWidth(1), SURGE.width + SURGE.hold);
});

test('each drum has its own part of the world: kick fog, snare trees, crash birds, ride water', () => {
  const e = song({ kicks: [[1, 0.99, 0.1]], snares: [[2, 0.9, 0.5]], crashes: [[3, 0.8, 0.1]], rides: [[4, 0.5]] });
  assert.deepEqual(Array.from(e.strokeKind), [KICK, SNARE, CRASH, RIDE]);
  const ids = (strokes: { id: number }[]) => strokes.map((k) => k.id);
  assert.equal(swayAt(e, 1.05), 0, 'the kick leaves the trees alone');
  assert.ok(fogAt(e, 1.05).open > 0.9 && swayAt(e, 2 + SWAY.attack) > 0.5);
  assert.equal(fogAt(e, 2.05).open, 0, 'the snare leaves the fog alone');
  const v = valuesAt(e, 0, 4.1);
  assert.deepEqual([ids(v.throws), ids(v.surges), ids(v.scares), ids(v.puffs)], [[1], [3], [2], [0]], 'the wall of the kick is still on its way');
});

test('a song with only kicks moves only the fog', () => {
  const e = song({ kicks: [[1, 1, 0.1]] });
  for (const t of [1, 1.05, 1.5, 3]) {
    const v = valuesAt(e, 0, t);
    assert.deepEqual([v.sway, v.throws, v.surges, v.scares, v.blasts], [0, [], [], [], []]);
  }
  assert.ok(valuesAt(e, 0, 1.05).fog > 0.9);
});

test('a snare between fast hi-hats keeps the trees until they are still', () => {
  const e = song({ snares: [[1, 1, 0.06]], rides: Array.from({ length: 200 }, (_, i) => [1 + i * 0.05, 0.8]) });
  assert.deepEqual(throwsAt(e, 6).map((k) => k.strength), [1]);
  assert.ok(throwsAt(beating, 20).length <= THROW_SLOTS);
});

test('a crash scares the birds, longer with a longer note; more crashes while they flee add nothing', () => {
  assert.equal(scareEnd(0), SCARE.back);
  assert.ok(scareEnd(0.5) > scareEnd(0.1));
  assert.equal(scareEnd(99), SCARE.slowest);
  const one = song({ crashes: [[1, 0.8, 0.1]] });
  assert.deepEqual(scaresAt(one, 0.99), []);
  assert.equal(scaresAt(one, 1)[0].settle, scareEnd(0.1));
  assert.deepEqual(scaresAt(one, 1 + scareEnd(0.1)), []);
  // A held crash on every beat for a minute: never more than the shader takes, so none is cut off early.
  const ride = song({ crashes: Array.from({ length: 120 }, (_, i) => [i * 0.5, 1, 5]) });
  for (let t = 0; t < 60; t += 0.5) {
    const alive = ride.strokeTimes.filter((s, i) => ride.strokeScares[i] && s <= t && t - s < SCARE.slowest).length;
    assert.ok(alive <= SCARE_SLOTS && scaresAt(ride, t).length === alive);
  }
  assert.deepEqual(puffsAt(ride, 10), []);
});

test('every crash knocks the birds about, also those that no longer scare them', () => {
  const e = song({ crashes: [[1, 0.8, 0.1], [2, 1, 0.1]], snares: [[2.1, 1]] });
  assert.equal(scaresAt(e, 2.2).length, 1, 'the second finds them fleeing');
  assert.deepEqual(blastsAt(e, 2.2).map((k) => k.id), [1, 0]);
  assert.deepEqual(blastsAt(e, 2.01 + BLAST.seconds), []);
  const ride = song({ crashes: Array.from({ length: 60 }, (_, i) => [i * 0.25, 1]) });
  let blows = fly([], blastsAt(ride, 5), 0.01, BLAST_SLOTS);
  for (let t = 5; t < 9; t += 1 / 60) blows = fly(blows, blastsAt(ride, t), 1 / 60, BLAST_SLOTS);
  assert.equal(blows.length, BLAST_SLOTS);
  assert.ok(blows[0].age < 0.3 && blows.every((k, i) => !i || k.age > blows[i - 1].age), 'the newest first, the oldest left out');
  const v = valuesAt(e, 3, 2.2);
  assert.deepEqual(faded(v, 0).blasts, v.blasts, 'a pause does not put them back with a jump');
});

test('scared birds finish their flight through a pause, a seek and the end of the song', () => {
  const e = song({ crashes: [[1, 0.8, 0]] });
  const at = (t: number) => scaresAt(e, t);
  let flying = fly([], at(1.01), 1 / 60);
  assert.equal(flying.length, 1);
  flying = fly(flying, at(1.03), 0.02);
  assert.equal(flying.length, 1, 'one crash, one flight');
  assert.ok(Math.abs(flying[0].age - 0.03) < 1e-6);
  flying = fly(flying, [], 2); // paused
  assert.ok(Math.abs(flying[0].age - 2.03) < 1e-6, 'they fly on');
  assert.equal(fly(flying, at(3.5), 0.01).length, 1, 'playing on adds nothing');
  assert.equal(fly([], at(3.5), 0.01).length, 0, 'jumping to after the crash does not put them in the air');
  assert.equal(fly(flying, at(1.01), 0.01).length, 2, 'the crash heard again sends them up again');
  assert.equal(fly(flying, [], SCARE.back).length, 0, 'and they land');
  const paused = faded({ ...valuesAt(e, 3, 2), scares: flying }, 0);
  assert.deepEqual([paused.index, paused.scares, paused.sway], [3, flying, 0]);
});

test('the gate comes in and settles over GATE_SECONDS, and scales every value', () => {
  let g = 0;
  for (let i = 0; i < 9; i++) g = stepGate(g, true, GATE_SECONDS / 10);
  assert.ok(g > 0.89 && g < 1);
  g = stepGate(g, true, GATE_SECONDS / 5);
  assert.equal(g, 1);
  const v = valuesAt(envelope(new Array(40).fill(255), [0.5], [[0.5, 1]], [], [[0.5, 1], [0.95, 0.8]], [[0.5, 1], [0.95, 0.8]]), 2, 1);
  assert.ok(v.sway !== 0 && v.throws.length === 2 && v.surges.length === 2);
  assert.deepEqual(faded(v, 1), v);
  assert.deepEqual(faded(v, 0), { ...SILENT, index: 2, surges: v.surges }, 'the surges run out by themselves');
  assert.equal(faded({ ...v, surges: [] }, 0), SILENT);
  const half = faded(v, 0.5);
  assert.equal(half.index, 2);
  assert.equal(half.energy, 0.5);
  assert.equal(half.quake!.strength, 0.5);
  assert.equal(half.sway, v.sway / 2);
  assert.deepEqual(half.surges, v.surges);
  assert.equal(half.throws[0].strength, v.throws[0].strength / 2);
  assert.deepEqual(stilled(v), { ...v, swell: 0, low: 0, air: 0, hit: 0, quake: null, sway: 0, fog: 0, throws: [], surges: [], scares: [], blasts: [], puffs: [] });
});

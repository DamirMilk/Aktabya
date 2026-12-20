import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as m from '../scripts/music-analysis.mjs';
import { analysisHash, drumsKey, fileHash, isCurrent, readEnvelope, songsWithAudio, sourceHash } from '../scripts/music-files.mjs';
import { mp3Seconds } from '../scripts/mp3-length.mjs';
import {
  ATTACK, CYMBAL_WEIGHT, decode, faded, cleared, FOG_LENGTH, FOG_QUICKEST, FOG_SETTLE, FOG_SLOWEST, fogAt, settleOf, GATE_SECONDS, HIT_ATTACK, HIT_DECAY, hitAt, KICK_SLOTS, QUAKE_SECONDS,
  quakeAt, ringingAt, sample, SILENT, stepGate, stilled, SWAY_SECONDS, swayAt, swing, valuesAt,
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
  // The noise's top above 5 kHz is about half of it; a short burst rings on in the filter.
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
const envelope = (values: number[], hits: number[] = [], quakes: [number, number][] = [], kicks: [number, number][] = [], cymbals: [number, number][] = []): Envelope => {
  const curve = Uint8Array.from(values);
  const file = { version: 1, seconds: values.length / 20, rate: 20, energy: '', swell: '', low: '', air: '', hits, quakes, kicks, cymbals };
  return { ...decode(file), energy: curve, swell: curve, low: curve, air: curve };
};

test('decode reads the stored bytes back', () => {
  const e = decode({ version: 1, seconds: 0.15, rate: 20, energy: btoa('\x00\x80\xff'), swell: '', low: '', air: '', hits: [1], quakes: [], kicks: [[0.1, 0.5]], cymbals: [[0.05, 0.3]] });
  assert.deepEqual(Array.from(e.strokeTimes), [0.05, 0.1], 'kicks and cymbals in time order');
  assert.deepEqual(Array.from(e.strokeKick), [0, 1]);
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

// A beat: a kick every half second for 30 s, every fourth one loud, a cymbal between the kicks.
const beat: [number, number][] = Array.from({ length: 60 }, (_, i) => [i * 0.5, i % 4 ? 0.5 : 0.9]);
const hats: [number, number][] = Array.from({ length: 60 }, (_, i) => [i * 0.5 + 0.25, 0.8]);
const beating = envelope(new Array(600).fill(0), [], [], beat, hats);

test('a kick throws a tree at once: out to 1 within ATTACK, back past rest, settling', () => {
  assert.equal(swing(0), 0);
  assert.ok(swing(ATTACK) > 0.9, 'nearly all of it within ATTACK');
  assert.ok(swing(0.02) > 0.8, 'and most of it still there 20 ms after the stroke');
  let back = 0;
  for (let t = 0; t < SWAY_SECONDS; t += 0.001) back = Math.min(back, swing(t));
  assert.ok(back < -0.1 && back > -1, 'it swings back past rest');
  assert.equal(swing(SWAY_SECONDS), 0);
  assert.equal(swayAt(beating, -1), 0);
  assert.ok(swayAt(beating, 10.01) > 0.4, 'a kick throws the trees');
  const kickOnly = envelope(new Array(600).fill(0), [], [], beat);
  assert.equal(swayAt(beating, 10.26), swayAt(kickOnly, 10.26), 'the trees answer only kicks');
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

test('the shaders get the last few strokes, newest first, cymbals lighter', () => {
  const strokes = ringingAt(beating, 10.3);
  assert.ok(strokes.length > 0 && strokes.length <= KICK_SLOTS);
  for (let k = 1; k < strokes.length; k++) assert.ok(strokes[k].age > strokes[k - 1].age);
  for (const k of strokes) assert.ok(k.age >= 0 && k.age < SWAY_SECONDS);
  assert.ok(Math.abs(strokes[0].strength - 0.8 * CYMBAL_WEIGHT) < 1e-6, 'the newest is the cymbal at 10.25');
  assert.equal(strokes[0].kick, false);
  assert.equal(strokes[1].kick, true);
  assert.deepEqual(ringingAt(beating, -1), []);
});

test('the gate comes in and settles over GATE_SECONDS, and scales every value', () => {
  let g = 0;
  for (let i = 0; i < 9; i++) g = stepGate(g, true, GATE_SECONDS / 10);
  assert.ok(g > 0.89 && g < 1);
  g = stepGate(g, true, GATE_SECONDS / 5);
  assert.equal(g, 1);
  const v = valuesAt(envelope(new Array(40).fill(255), [0.5], [[0.5, 1]], [[0.5, 1], [0.95, 0.8]]), 2, 1);
  assert.ok(v.sway !== 0 && v.kicks.length === 2);
  assert.deepEqual(faded(v, 1), v);
  assert.deepEqual(faded(v, 0), SILENT);
  const half = faded(v, 0.5);
  assert.equal(half.index, 2);
  assert.equal(half.energy, 0.5);
  assert.equal(half.quake!.strength, 0.5);
  assert.equal(half.sway, v.sway / 2);
  assert.equal(half.kicks[0].strength, v.kicks[0].strength / 2);
  assert.deepEqual(stilled(v), { ...v, swell: 0, low: 0, air: 0, hit: 0, quake: null, sway: 0, fog: 0, kicks: [], puffs: [] });
});

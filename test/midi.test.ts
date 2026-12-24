import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drumsOf, parseMidi } from '../scripts/midi.mjs';

const vlq = (n: number) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const chunk = (id: string, body: number[]) => [...id].map((c) => c.charCodeAt(0)).concat([body.length >>> 24, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255], body);
const event = (delta: number, ...bytes: number[]) => [...vlq(delta), ...bytes];

// 480 ticks a quarter note; 120 bpm for two beats (1 s), then 240 bpm.
const tempoTrack = [
  ...event(0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20), // 500000 us a beat
  ...event(960, 0xff, 0x51, 3, 0x03, 0xd0, 0x90), // 250000 us a beat
  ...event(0, 0xff, 0x2f, 0),
];
const drumTrack = [
  ...event(0, 0xff, 0x03, 5, ...[...'Drums'].map((c) => c.charCodeAt(0))), // a track name
  ...event(0, 0x99, 36, 127), // kick at 0 s, channel 10
  ...event(480, 51, 64), // ride at 0.5 s, running status
  ...event(10, 51, 0), // its note off (a note on at velocity 0)
  ...event(950, 36, 100), // kick at 1.25 s (1 s, then 480 ticks at 240 bpm)
  ...event(1, 36, 120), // a layered kick one tick later: one hit
  ...event(0, 38, 90), // a snare
  ...event(0, 49, 127), // a crash
  ...event(0, 0xff, 0x2f, 0),
];
const file = Uint8Array.from([...chunk('MThd', [0, 1, 0, 2, 0x01, 0xe0]), ...chunk('MTrk', tempoTrack), ...chunk('MTrk', drumTrack)]);

test('a drums file is read to the millisecond, tempo changes and running status included', () => {
  const notes = parseMidi(file);
  assert.deepEqual(notes.map((n) => n.note), [36, 51, 36, 36, 38, 49]);
  assert.ok(Math.abs(notes[1].t - 0.5) < 1e-9);
  assert.ok(Math.abs(notes[2].t - 1.25) < 1e-9);
  assert.equal(notes[0].channel, 9);
  assert.ok(Math.abs(notes[1].length - 10 / 960) < 1e-9, 'the ride lasts to its note-off: 10 ticks at 120 bpm');
  assert.equal(notes[0].length, 0, 'a note without a note-off has no length');
});

test('its kicks, snares, crashes and rides, strength from velocity, layered notes as one hit', () => {
  const { kicks, snares, crashes, rides, counts } = drumsOf(parseMidi(file));
  assert.deepEqual(kicks, [[0, 1, 0], [1.25, 0.94, 0]]);
  assert.deepEqual(snares.map(([t, v]) => [t, v]), [[1.251, 0.71]]);
  assert.deepEqual(crashes.map(([t, v]) => [t, v]), [[1.251, 1]], 'a crash is not a ride');
  assert.deepEqual(rides, [[0.5, 0.5, 0.0104]].map(([t, v, l]) => [t, v, Math.round(l * 1000) / 1000]));
  assert.equal(counts[38], 1);
});

test('not a MIDI file is an error', () => {
  assert.throws(() => parseMidi(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])), /not a MIDI file/);
});

test('a drum part moved onto the song: its tempo and where its first note falls', async () => {
  const { placeDrums, tempoOf } = await import('../scripts/midi.mjs');
  assert.ok(Math.abs(tempoOf(file) - 120) < 1e-9, 'the first tempo in the file');
  const drums = { kicks: [[2, 1, 0.03], [3, 0.5, 0.03]], snares: [[2.25, 0.7, 0.02]], crashes: [], rides: [[2.5, 0.4, 0.01]], counts: {} };
  const placed = placeDrums(drums, 240, { bpm: 120, firstNote: 10 });
  assert.deepEqual(placed.kicks, [[10, 1, 0.06], [12, 0.5, 0.06]], 'half the tempo: twice as far apart, twice as long');
  assert.deepEqual(placed.rides, [[11, 0.4, 0.02]]);
  assert.deepEqual(placed.snares, [[10.5, 0.7, 0.04]]);
  assert.deepEqual(placeDrums(drums, 240, {}).kicks, drums.kicks, 'nothing to change');
});

test('markers and cue points are skipped: only notes are strikes', () => {
  const name = (text: string) => [...text].map((c) => c.charCodeAt(0));
  const track = [
    ...event(0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20), // 120 bpm
    ...event(480, 0xff, 0x06, 3, ...name('110')), // a marker at 0.5 s
    ...event(0, 0x99, 36, 100), // a kick at 0.5 s
    ...event(480, 0xff, 0x07, 3, ...name('hit')), // a cue point at 1 s
    ...event(0, 0xff, 0x2f, 0),
  ];
  const notes = parseMidi(Uint8Array.from([...chunk('MThd', [0, 0, 0, 1, 0x01, 0xe0]), ...chunk('MTrk', track)]));
  assert.deepEqual(notes.map((n) => [n.t, n.note]), [[0.5, 36]]);
  assert.deepEqual(drumsOf(notes).kicks, [[0.5, 0.79, 0]]);
});

import { decode, FOG_SLOWEST, FRONT, frontEnd, gustTime, surgeEnd, SURGE, SCARE, SWAY, swayEnd, valuesAt, type Envelope, type Front, type MusicValues, type Surge, type Stroke, type Sway } from '../engine/music';

/** What each drum moves, and its key in FL Studio's General MIDI drum map. */
export const DRUMS = {
  kick: { name: 'Kick', moves: 'fog', note: 36 },
  snare: { name: 'Snare', moves: 'trees', note: 38 },
  crash: { name: 'Crash', moves: 'birds', note: 49 },
  ride: { name: 'Ride', moves: 'water', note: 51 },
} as const;
export type Drum = keyof typeof DRUMS;

/** A note on the sandbox's timeline. */
export interface Note {
  id: number;
  drum: Drum;
  /** Seconds into the loop. */
  start: number;
  /** Seconds. */
  length: number;
  /** 1 to 127, as in MIDI. */
  velocity: number;
}

export const SHORTEST = 0.02;

/** The notes as a song's envelope, played `rounds` times in a row, so a note still moving things when the loop starts over does so. */
export function envelopeOf(notes: Note[], loop: number, rounds: number): Envelope {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const of = (drum: Drum) =>
    Array.from({ length: rounds }, (_, r) =>
      sorted.filter((n) => n.drum === drum).map((n): [number, number, number] => [r * loop + n.start, n.velocity / 127, n.length]),
    ).flat();
  const strokes = { kicks: of('kick'), snares: of('snare'), crashes: of('crash'), rides: of('ride') };
  return decode({ version: 0, seconds: rounds * loop, rate: 1, energy: '', swell: '', low: '', air: '', hits: [], quakes: [], ...strokes });
}

/** How many earlier rounds of the loop can still be moving something: the trees, the fog or the birds. */
export const roundsBefore = (notes: Note[], loop: number) =>
  Math.ceil(Math.max(frontEnd(1, FOG_SLOWEST), SCARE.slowest, surgeEnd(), ...notes.map((n) => swayEnd(n.length) + gustTime())) / loop);

/** What the world hears `clock` seconds after the loop first started. */
export function heardAt(notes: Note[], loop: number, clock: number): MusicValues {
  const round = Math.floor(clock / loop);
  const before = Math.min(round, roundsBefore(notes, loop));
  const v = valuesAt(envelopeOf(notes, loop, before + 1), 0, clock - (round - before) * loop);
  // Numbered on from round to round, so a puff in the fog stays where it is when the loop starts over.
  const from = (round - before) * notes.length;
  const on = (strokes: Stroke[]) => strokes.map((k) => ({ ...k, id: k.id + from }));
  return { ...v, throws: on(v.throws), surges: on(v.surges), puffs: on(v.puffs), lifts: on(v.lifts), scares: on(v.scares), blasts: on(v.blasts) };
}

const beat = (at: number, drum: Drum, velocity: number, length = 0.06) => ({ start: at, drum, velocity, length });

/** Notes that differ in one thing only, and all four drums together. */
export const LADDERS = {
  lengths: { loop: 12, notes: [0.03, 0.12, 0.25, 0.5, 1, 1.5].map((length, i): Note => ({ id: i + 1, drum: 'snare', start: 0.25 + i * 2, length, velocity: 100 })) },
  velocities: { loop: 12, notes: [20, 42, 64, 85, 106, 127].map((velocity, i): Note => ({ id: i + 1, drum: 'snare', start: 0.25 + i * 2, length: 0.25, velocity })) },
  drums: {
    loop: 12,
    notes: [
      beat(0.25, 'crash', 120),
      beat(0.25, 'kick', 115, 0.12),
      beat(1.75, 'snare', 105),
      beat(2.5, 'ride', 100),
      beat(3.25, 'kick', 95, 0.12),
      beat(3.25, 'crash', 100),
      beat(4.75, 'snare', 120),
      beat(5.5, 'ride', 80),
      beat(6.25, 'kick', 115, 0.12),
      beat(7.75, 'snare', 105),
      beat(8.5, 'ride', 120, 0.8),
      beat(9.25, 'kick', 95, 0.3),
      beat(10.75, 'snare', 127),
    ].map((n, i): Note => ({ id: i + 1, ...n })),
  },
};

/** The site's own numbers, before the sandbox touches them. */
export const SITE: Sway = { ...SWAY };
export const SITE_WATER: Surge = { ...SURGE };
export const SITE_FOG: Front = { ...FRONT };

/** A few trees of the wood, to draw next to the average one: height and their two random numbers. */
export const SOME = [[8, 0.8, 0.2], [11, 0.3, 0.9], [14, 0.6, 0.1], [18, 0.2, 0.5], [21, 0.5, 0.8]] as const;

export interface Dial<T> {
  key: keyof T;
  name: string;
  help: string;
  min: number;
  max: number;
  step: number;
  show: (v: number) => string;
}

export const FOG_DIALS: Dial<Front>[] = [
  { key: 'wall', name: 'Wall', help: 'How dense the wall of fog is at velocity 126. 127 has no wall: it clears all the fog from above', min: 0, max: 4, step: 0.1, show: (v) => v.toFixed(1) },
  { key: 'fade', name: 'Drowns', help: 'How many metres the wall comes until half of it is lost in the fog. Small: only the strike itself shows. Large: it rolls all the way to us', min: 5, max: 150, step: 1, show: (v) => `half in ${v} m` },
  { key: 'thick', name: 'Thickness', help: 'How thick the wall is: small is a sharp edge, large a soft bank', min: 4, max: 50, step: 1, show: (v) => `${v} m` },
  { key: 'clear', name: 'Clear behind', help: 'How much of the fog is gone behind the wall. How long: ten times the note’s length', min: 0, max: 1, step: 0.05, show: (v) => `${Math.round(v * 100)} %` },
  { key: 'speed', name: 'Speed', help: 'How fast it comes at us', min: 10, max: 200, step: 5, show: (v) => `${v} m/s` },
  { key: 'near', name: 'Nearest', help: 'The nearest to us a kick’s wall starts. Every one starts somewhere else, from here to Furthest', min: 5, max: 250, step: 5, show: (v) => `${v} m` },
  { key: 'from', name: 'Furthest', help: 'The furthest from us it starts. The same as Nearest: always there', min: 5, max: 250, step: 5, show: (v) => `${v} m` },
  { key: 'reach', name: 'Reach', help: 'How far it comes at velocity 126 before nothing is left, and how wide it is; soft kicks a quarter of that. Only shows when Drowns is large', min: 20, max: 350, step: 5, show: (v) => `${v} m` },
];

export const WATER_DIALS: Dial<Surge>[] = [
  { key: 'height', name: 'Height', help: 'How high the wave rises at velocity 127', min: 0, max: 2, step: 0.05, show: (v) => `${v.toFixed(2)} m` },
  { key: 'curve', name: 'Velocity curve', help: '1: even. Higher: soft notes do much less than hard ones', min: 0.3, max: 4, step: 0.05, show: (v) => v.toFixed(2) },
  { key: 'speed', name: 'Speed', help: 'How fast it rolls towards us', min: 3, max: 40, step: 0.5, show: (v) => `${v.toFixed(1)} m/s` },
  { key: 'width', name: 'Width', help: 'How broad the wave of a very short note is: small is a sharp ridge, large a slow swell', min: 4, max: 50, step: 1, show: (v) => `${v} m` },
  { key: 'hold', name: 'Note length', help: 'How much broader the wave gets for every second of the note', min: 0, max: 60, step: 1, show: (v) => `+${v} m/s` },
  { key: 'near', name: 'Nearest', help: 'The nearest to us a wave starts. Every one starts somewhere else, from here to Furthest', min: 5, max: 200, step: 5, show: (v) => `${v} m` },
  { key: 'from', name: 'Furthest', help: 'The furthest from us it starts. The same as Nearest: always there', min: 5, max: 200, step: 5, show: (v) => `${v} m` },
];

export const DIALS: Dial<Sway>[] = [
  { key: 'bend', name: 'Throw', help: 'How far the treetop moves at velocity 127, in percent of the tree’s height', min: 0, max: 0.3, step: 0.005, show: (v) => `${(v * 100).toFixed(1)} %` },
  { key: 'curve', name: 'Velocity curve', help: '1: even. Higher: soft notes do much less than hard ones. Lower: soft notes do nearly as much', min: 0.3, max: 4, step: 0.05, show: (v) => v.toFixed(2) },
  { key: 'attack', name: 'Attack', help: 'How long the tree takes to reach its full throw', min: 0.01, max: 0.4, step: 0.01, show: (v) => `${Math.round(v * 1000)} ms` },
  { key: 'hz', name: 'Swing speed', help: 'How many times a second it swings back and forth', min: 0.2, max: 4, step: 0.05, show: (v) => `${v.toFixed(2)} / s` },
  { key: 'damping', name: 'Settling', help: 'Low: keeps swinging for long. High: comes to rest at once', min: 0.05, max: 0.95, step: 0.01, show: (v) => v.toFixed(2) },
  { key: 'hold', name: 'Hold', help: 'How much of the note’s length the tree stays leaning. 0 %: length does nothing', min: 0, max: 1.5, step: 0.05, show: (v) => `${Math.round(v * 100)} %` },
  { key: 'lean', name: 'Lean while held', help: 'How far it stays leaning during the note, in percent of the throw', min: 0, max: 1, step: 0.05, show: (v) => `${Math.round(v * 100)} %` },
  { key: 'speed', name: 'Gust speed', help: 'How fast the gust comes at us through the trees. Trees beyond where it starts are hit on the beat, nearer ones when it gets there', min: 20, max: 600, step: 10, show: (v) => `${v} m/s` },
  { key: 'near', name: 'Nearest', help: 'The nearest to us a gust starts. Every one starts somewhere else, from here to Furthest', min: 5, max: 250, step: 5, show: (v) => `${v} m` },
  { key: 'from', name: 'Furthest', help: 'The furthest from us it starts. The same as Nearest: always there', min: 5, max: 250, step: 5, show: (v) => `${v} m` },
  { key: 'chaos', name: 'Chaos', help: 'How much every tree goes its own way after the hit: its own speed, settling and direction. 0 %: all together', min: 0, max: 1, step: 0.05, show: (v) => `${Math.round(v * 100)} %` },
];

/** Everything on screen as text, to paste into a message. */
export function describe(notes: Note[], loop: number, sway: Sway, surge: Surge, front: Front): string {
  const fog = FOG_DIALS.map((d) => `${d.name} ${d.show(front[d.key])}`).join(', ');
  const trees = DIALS.map((d) => `${d.name} ${d.show(sway[d.key])}`).join(', ');
  const water = WATER_DIALS.map((d) => `${d.name} ${d.show(surge[d.key])}`).join(', ');
  const list = [...notes].sort((a, b) => a.start - b.start).map((n, i) => `${i + 1}: ${n.drum} at ${n.start.toFixed(2)} s, velocity ${n.velocity}, ${Math.round(n.length * 1000)} ms`);
  return [`Sandbox, loop ${loop} s`, `Trees: ${trees}`, JSON.stringify(sway), `Water: ${water}`, JSON.stringify(surge), `Fog: ${fog}`, JSON.stringify(front), ...list].join('\n');
}

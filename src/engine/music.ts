/**
 * How a world answers the song being heard, read from the song's envelope (made offline by
 * `npm run music`). Pure maths, no DOM, no fetching: `musicFiles.ts` loads the envelopes, `sound.ts`
 * reads them at the song's position every frame (at what comes out of the speakers).
 *
 * The world answers the rhythm only, and at once. The strokes come from the song's drum part, exported
 * from the DAW as `<NN-slug>.drums.mid` (scripts/midi.mjs): every kick punches holes in the fog, throws
 * the trees outwards and rings the water, within ATTACK of being heard; every cymbal rings the water
 * more lightly. Each then dies away on its own.
 */

/** An envelope as stored in `<NN-slug>.music.json`. */
export interface MusicFile {
  version: number;
  seconds: number;
  rate: number;
  energy: string;
  swell: string;
  low: string;
  air: string;
  hits: number[];
  quakes: [number, number][];
  /** Every stroke of the kick drum: [seconds, strength 0-1 (velocity), length of its MIDI note in seconds]. */
  kicks: ([number, number] | [number, number, number])[];
  /** Every stroke of a cymbal or hi-hat: [seconds, strength 0-1]. */
  cymbals?: [number, number][];
}

export interface Envelope {
  seconds: number;
  rate: number;
  /** The song's loudness, smoothed over 4 s: its long shape. 0 to 1, one byte a value. */
  energy: Uint8Array;
  /** The same over 0.8 s: phrases, not beats. */
  swell: Uint8Array;
  /** 20-150 Hz over 0.6 s: weight. */
  low: Uint8Array;
  /** 4-10 kHz over 0.6 s: shimmer. */
  air: Uint8Array;
  /** The strongest onsets, seconds. */
  hits: number[];
  /** Sudden strong sub-bass: [seconds, strength 0-1]. */
  quakes: [number, number][];
  /** Every stroke, kicks and cymbals together, in time order. */
  strokeTimes: Float64Array;
  /** Its strength, 0 to 1. */
  strokeStrengths: Float32Array;
  /** 1 for a kick, 0 for a cymbal. */
  strokeKick: Uint8Array;
  /** How long the world takes to settle after it, in seconds: its MIDI note's length times FOG_LENGTH. */
  strokeSettle: Float32Array;
}

export type Curve = 'energy' | 'swell' | 'low' | 'air';

/** A stroke still moving something. */
export interface Stroke {
  /** Seconds since it was heard. */
  age: number;
  /** As hard as it moves things: a kick its strength, a cymbal CYMBAL_WEIGHT of it. */
  strength: number;
  /** Its number in the song, so each rings in other places. */
  id: number;
  /** A kick (the trees answer only kicks), or a cymbal. */
  kick: boolean;
  /** Seconds the fog takes to flow back after it (its MIDI note's length times FOG_LENGTH). */
  settle: number;
}

/** What the world hears this frame. All 0 (and nothing moving) when no song of world `index` is heard. */
export interface MusicValues {
  /** The world the song belongs to; -1 for none. */
  index: number;
  energy: number;
  swell: number;
  low: number;
  air: number;
  /** A hit's rise and fall, 0 to 1. */
  hit: number;
  quake: Quake | null;
  /** How far the strokes throw the trees at the camera right now (it swings back past rest). */
  sway: number;
  /** How much of the fog the kicks have cleared right now, 0 to 1: how large and how clear its holes are. */
  fog: number;
  /** Where the holes are (0: they stay in place, growing and shrinking). */
  fogSeed: number;
  /** The latest strokes, newest first, for the trees and the water. */
  kicks: Stroke[];
  /** The latest kicks whose push on the fog has not settled yet, newest first: each a puff in the fog. */
  puffs: Stroke[];
}

export interface Quake {
  /** Seconds since the quake. */
  age: number;
  strength: number;
}

export const SILENT: MusicValues = {
  index: -1,
  energy: 0,
  swell: 0,
  low: 0,
  air: 0,
  hit: 0,
  quake: null,
  sway: 0,
  fog: 0,
  fogSeed: 0,
  kicks: [],
  puffs: [],
};

/** Seconds each curve is read ahead of what is heard: none, the world answers what it hears. */
export const LEADS: Record<Curve, number> = { energy: 0, swell: 0, low: 0, air: 0 };

/** Seconds a hit takes to rise to 1, from the moment it is heard, eased so it starts without a jump. */
export const HIT_ATTACK = 1;
/** Seconds it then takes to fall back to 0. */
export const HIT_DECAY = 3;
/** Seconds a quake lasts, for whatever makes something of it. */
export const QUAKE_SECONDS = 1.5;
/** Seconds the reaction takes to come in when a song starts being heard, and to settle when it stops. */
export const GATE_SECONDS = 0.5;

/** Seconds from a stroke being heard to its full effect: at once (a frame is 16 ms). */
export const ATTACK = 0.01;
/** How hard a cymbal rings the water, against a kick of the same strength. */
export const CYMBAL_WEIGHT = 0.4;

/**
 * A tree hit by a stroke is thrown out at once and springs back past rest, smaller each time: its own
 * frequency (Hz) and damping (0 none, 1 no swing back). Quick enough to settle before the next kick.
 */
export const SWAY_HZ = 2.2;
export const SWAY_DAMPING = 0.45;
/** Seconds after which a stroke no longer moves the trees. */
export const SWAY_SECONDS = 1.5;

/**
 * The fog comes back after a kick over its MIDI note's length times this: drawn longer in the DAW, the
 * fog returns more slowly. Drum notes are usually 30 ms: 0.3 s back; a quarter note at 247 bpm (0.24 s)
 * 2.4 s; a bar of 6/8 there (0.73 s) about 7 s.
 */
export const FOG_LENGTH = 10;
/** The quickest the fog comes back, seconds (a note too short to see otherwise). */
export const FOG_QUICKEST = 0.1;
/** Seconds it comes back over when the note's length is not known. */
export const FOG_SETTLE = 2.5;
/** The slowest, seconds, so one held note cannot keep the valley clear for the rest of the song. */
export const FOG_SLOWEST = 12;

/** How long the fog takes to come back after a kick whose MIDI note lasts `length` seconds. */
export const settleOf = (length: number | undefined) =>
  length === undefined || !(length > 0) ? FOG_SETTLE : Math.min(FOG_SLOWEST, Math.max(FOG_QUICKEST, length * FOG_LENGTH));

/** How many puffs in the fog at once (the shader takes three). */
export const PUFFS = 3;

/** Seconds a stroke's rings spread on the water. */
export const RING_SECONDS = 1.5;
/** How many of the latest strokes reach the shaders (the water rings the newest four). */
export const KICK_SLOTS = 12;

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function decode(file: MusicFile): Envelope {
  const strokes = [
    ...(file.kicks ?? []).map(([t, s, length]) => [t, s, 1, settleOf(length)] as const),
    ...(file.cymbals ?? []).map(([t, s]) => [t, s, 0, FOG_SETTLE] as const),
  ].sort((a, b) => a[0] - b[0]);
  return {
    seconds: file.seconds,
    rate: file.rate,
    energy: bytes(file.energy),
    swell: bytes(file.swell),
    low: bytes(file.low),
    air: bytes(file.air),
    hits: file.hits,
    quakes: file.quakes,
    strokeTimes: Float64Array.from(strokes, (k) => k[0]),
    strokeStrengths: Float32Array.from(strokes, (k) => k[1]),
    strokeKick: Uint8Array.from(strokes, (k) => k[2]),
    strokeSettle: Float32Array.from(strokes, (k) => k[3]),
  };
}

/** A curve at `seconds` into the song, read `lead` seconds ahead, between samples linearly, held at both ends. */
export function sample(e: Envelope, curve: Curve, seconds: number, lead = 0): number {
  const values = e[curve];
  if (!values.length) return 0;
  const x = Math.min(Math.max((seconds + lead) * e.rate, 0), values.length - 1);
  const i = Math.floor(x);
  const j = Math.min(i + 1, values.length - 1);
  return (values[i] + (values[j] - values[i]) * (x - i)) / 255;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** The latest hit's rise (over HIT_ATTACK from the hit) and fall (over HIT_DECAY), 0 to 1, continuous. */
export function hitAt(e: Envelope, seconds: number): number {
  let level = 0;
  for (const t of e.hits) {
    const age = seconds - t;
    if (age < 0 || age > HIT_ATTACK + HIT_DECAY) continue;
    level = Math.max(level, age < HIT_ATTACK ? smoothstep(age / HIT_ATTACK) : smoothstep(1 - (age - HIT_ATTACK) / HIT_DECAY));
  }
  return level;
}

/** The latest quake within QUAKE_SECONDS before `seconds`, or null. */
export function quakeAt(e: Envelope, seconds: number): Quake | null {
  let found: Quake | null = null;
  for (const [t, strength] of e.quakes) {
    const age = seconds - t;
    if (age >= 0 && age < QUAKE_SECONDS && (!found || age < found.age)) found = { age, strength };
  }
  return found;
}

/** Index of the last stroke at or before `seconds`, or -1. */
function lastStroke(e: Envelope, seconds: number): number {
  let lo = 0;
  let hi = e.strokeTimes.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (e.strokeTimes[mid] <= seconds) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** How far a stroke has struck `age` seconds after it is heard: 0 before, all of it from ATTACK on. */
export const struck = (age: number) => (age <= 0 ? 0 : Math.min(1, age / ATTACK));

const swayW = 2 * Math.PI * SWAY_HZ;
const swayWd = swayW * Math.sqrt(1 - SWAY_DAMPING * SWAY_DAMPING);

/**
 * One stroke's throw on a tree `age` seconds after it is heard: out to 1 within ATTACK, back past rest,
 * settling. The same curve as kickSwayGLSL in atmosphere.ts.
 */
export const swing = (age: number) =>
  age <= 0 || age >= SWAY_SECONDS ? 0 : struck(age) * Math.exp(-SWAY_DAMPING * swayW * age) * Math.cos(swayWd * age);

const weight = (e: Envelope, i: number) => e.strokeStrengths[i] * (e.strokeKick[i] ? 1 : CYMBAL_WEIGHT);

/** How far the kicks throw the trees at `seconds`: every kick of the last SWAY_SECONDS. */
export function swayAt(e: Envelope, seconds: number): number {
  let sway = 0;
  for (let i = lastStroke(e, seconds); i >= 0 && seconds - e.strokeTimes[i] < SWAY_SECONDS; i--) {
    if (e.strokeKick[i]) sway += e.strokeStrengths[i] * swing(seconds - e.strokeTimes[i]);
  }
  return sway;
}

/**
 * What is left of one kick's clearing `age` seconds after it: all of it at once (within ATTACK), then
 * the fog comes back over `settle` seconds, slowly at first, heavy, then settling.
 */
export const cleared = (age: number, settle: number) =>
  age <= 0 || age >= settle ? 0 : struck(age) * (1 - smoothstep(age / settle));

/**
 * How much of the fog the kicks have cleared at `seconds`. Each kick clears as much as its velocity, at
 * once, on top of what the kicks before it left clear (so every kick shows, and the fog never clears
 * past all of it); then the fog comes back over the kick's own settling time (its note's length).
 */
export function fogAt(e: Envelope, seconds: number): { open: number; seed: number } {
  let fog = 1;
  for (let i = lastStroke(e, seconds); i >= 0; i--) {
    const age = seconds - e.strokeTimes[i];
    if (age > FOG_SLOWEST) break;
    if (e.strokeKick[i]) fog *= 1 - e.strokeStrengths[i] * cleared(age, e.strokeSettle[i]);
  }
  return { open: 1 - fog, seed: 0 };
}

/** The last KICK_SLOTS strokes still moving something (younger than SWAY_SECONDS), newest first. */
export function ringingAt(e: Envelope, seconds: number): Stroke[] {
  const out: Stroke[] = [];
  for (let i = lastStroke(e, seconds); i >= 0 && out.length < KICK_SLOTS; i--) {
    const age = seconds - e.strokeTimes[i];
    if (age >= SWAY_SECONDS) break;
    out.push({ age, strength: weight(e, i), id: i, kick: e.strokeKick[i] === 1, settle: e.strokeSettle[i] });
  }
  return out;
}

/** The latest PUFFS kicks still pushing the fog (younger than their settling time), newest first. */
export function puffsAt(e: Envelope, seconds: number): Stroke[] {
  const out: Stroke[] = [];
  for (let i = lastStroke(e, seconds); i >= 0 && out.length < PUFFS; i--) {
    const age = seconds - e.strokeTimes[i];
    if (age > FOG_SLOWEST) break;
    if (!e.strokeKick[i] || age >= e.strokeSettle[i]) continue;
    out.push({ age, strength: e.strokeStrengths[i], id: i, kick: true, settle: e.strokeSettle[i] });
  }
  return out;
}

/** Everything at one moment of a song, before the gate. */
export function valuesAt(e: Envelope, index: number, seconds: number): MusicValues {
  const fog = fogAt(e, seconds);
  return {
    index,
    energy: sample(e, 'energy', seconds, LEADS.energy),
    swell: sample(e, 'swell', seconds, LEADS.swell),
    low: sample(e, 'low', seconds, LEADS.low),
    air: sample(e, 'air', seconds, LEADS.air),
    hit: hitAt(e, seconds),
    quake: quakeAt(e, seconds),
    sway: swayAt(e, seconds),
    fog: fog.open,
    fogSeed: fog.seed,
    kicks: ringingAt(e, seconds),
    puffs: puffsAt(e, seconds),
  };
}

/**
 * The gate moves `gate` (0 to 1) towards 1 while the song is heard and towards 0 when it is not, over
 * GATE_SECONDS; `faded` is the eased level the values are multiplied by. Sound off, pause, leaving the
 * stop and a song that fails to load all let the world settle instead of snapping.
 */
export function stepGate(gate: number, heard: boolean, dt: number): number {
  const goal = heard ? 1 : 0;
  return gate + Math.sign(goal - gate) * Math.min(Math.abs(goal - gate), dt / GATE_SECONDS);
}

export function faded(v: MusicValues, gate: number): MusicValues {
  if (gate >= 1) return v;
  if (gate <= 0) return SILENT;
  const g = smoothstep(gate);
  return {
    index: v.index,
    energy: v.energy * g,
    swell: v.swell * g,
    low: v.low * g,
    air: v.air * g,
    hit: v.hit * g,
    quake: v.quake && { age: v.quake.age, strength: v.quake.strength * g },
    sway: v.sway * g,
    fog: v.fog * g,
    fogSeed: v.fogSeed,
    kicks: v.kicks.map((k) => ({ ...k, strength: k.strength * g })),
    puffs: v.puffs.map((k) => ({ ...k, strength: k.strength * g })),
  };
}

/** With reduced motion (the visitor's own setting) nothing moves: no fog holes, no trees, no rings. */
export const stilled = (v: MusicValues): MusicValues => ({
  ...v,
  swell: 0,
  low: 0,
  air: 0,
  hit: 0,
  quake: null,
  sway: 0,
  fog: 0,
  kicks: [],
  puffs: [],
});

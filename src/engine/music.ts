/**
 * How far a world answers the song being heard, read from the song's envelope (made offline by
 * `npm run music`, see scripts/music-analysis.mjs). Pure maths, no DOM, no fetching: `musicFiles.ts`
 * loads the envelopes, `sound.ts` reads them at the song's position every frame.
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
}

export type Curve = 'energy' | 'swell' | 'low' | 'air';

/** What the world hears this frame. All 0 (and no quake) when no song of world `index` is heard. */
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
}

export interface Quake {
  /** Seconds since the quake. */
  age: number;
  strength: number;
}

export const SILENT: MusicValues = { index: -1, energy: 0, swell: 0, low: 0, air: 0, hit: 0, quake: null };

/**
 * Seconds each curve is read ahead of what is heard. All 0: power smoothing already makes a curve
 * rise early (`energy` is half way to a loud part about 2 s before it), and a lead would move the
 * settling after it earlier too. Hits have none: the crows answer a hit, they do not see it coming.
 */
export const LEADS: Record<Curve, number> = { energy: 0, swell: 0, low: 0, air: 0 };

/** Seconds a hit takes to rise to 1, from the moment it is heard, eased so it starts without a jump. */
export const HIT_ATTACK = 1;
/** Seconds it then takes to fall back to 0. */
export const HIT_DECAY = 3;
/** Seconds a quake lasts, for whatever makes something of it. */
export const QUAKE_SECONDS = 1.5;
/**
 * Seconds the reaction takes to come in when a song starts being heard, and to settle when it stops.
 * Not faster: sound switched on at a loud moment would brighten the picture by more than the flash
 * bar allows (3% within a third of a second, test/react.test.ts); at 1.5 s it did.
 */
export const GATE_SECONDS = 3;

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function decode(file: MusicFile): Envelope {
  return {
    seconds: file.seconds,
    rate: file.rate,
    energy: bytes(file.energy),
    swell: bytes(file.swell),
    low: bytes(file.low),
    air: bytes(file.air),
    hits: file.hits,
    quakes: file.quakes,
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

/** Everything at one moment of a song, before the gate. */
export function valuesAt(e: Envelope, index: number, seconds: number): MusicValues {
  return {
    index,
    energy: sample(e, 'energy', seconds, LEADS.energy),
    swell: sample(e, 'swell', seconds, LEADS.swell),
    low: sample(e, 'low', seconds, LEADS.low),
    air: sample(e, 'air', seconds, LEADS.air),
    hit: hitAt(e, seconds),
    quake: quakeAt(e, seconds),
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

/**
 * How fast `energy` as the world sees it may move, in its 0-1 range per second. Light and fog follow
 * it over much of the picture, and the flash bar allows 3% of brightness within a third of a second:
 * this speed limit keeps that true whatever happens, a song's end falling to silence, a seek, sound
 * switched on in a loud part. A whole swing from 0 to 1 takes about 8 s.
 */
export const ENERGY_SLEW = 0.12;

/** One step of `energy` towards where the song is, at most ENERGY_SLEW per second. */
export function slew(from: number, to: number, dt: number): number {
  return from + Math.sign(to - from) * Math.min(Math.abs(to - from), ENERGY_SLEW * dt);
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
  };
}

/** With reduced motion only `energy` reacts (through light and fog density): nothing moves. */
export const stilled = (v: MusicValues): MusicValues => ({ ...v, swell: 0, low: 0, air: 0, hit: 0, quake: null });

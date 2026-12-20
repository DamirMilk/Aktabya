/**
 * How a world answers the song being heard, read from the song's envelope (made offline by
 * `npm run music`, see scripts/music-analysis.mjs). Pure maths, no DOM, no fetching: `musicFiles.ts`
 * loads the envelopes, `sound.ts` reads them at the song's position every frame.
 *
 * The world answers the kicks: every kick strikes the trees and rings the water, as hard as it is
 * loud, and the song's accents (its strongest kicks, a few seconds apart) open holes in the fog that
 * fill in again.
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
  /** Every kick: [seconds, strength 0-1]. */
  kicks: [number, number][];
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
  /** Every kick, in time order. */
  kickTimes: Float64Array;
  kickStrengths: Float32Array;
  /** The accents: indexes of the kicks that open the fog, in time order (`accentsOf`). */
  accents: number[];
}

export type Curve = 'energy' | 'swell' | 'low' | 'air';

/** A kick still ringing on the water. */
export interface Kick {
  /** Seconds since it was heard. */
  age: number;
  strength: number;
  /** Its number in the song, so each kick rings in other places. */
  id: number;
}

/** What the world hears this frame. All 0 (and nothing ringing) when no song of world `index` is heard. */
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
  /** How far the kicks push the trees right now, about -1 to 1 (it swings back past rest). */
  sway: number;
  /** How open the fog's holes are, 0 to 1. */
  fog: number;
  /** Which accent opened them, so each accent opens them elsewhere. */
  fogSeed: number;
  /** The last few kicks, newest first, for the rings on the water. */
  kicks: Kick[];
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
};

/**
 * Seconds each curve is read ahead of what is heard. All 0: power smoothing already makes a curve
 * rise early. Kicks have none: the world answers a kick, it does not see it coming.
 */
export const LEADS: Record<Curve, number> = { energy: 0, swell: 0, low: 0, air: 0 };

/** Seconds a hit takes to rise to 1, from the moment it is heard, eased so it starts without a jump. */
export const HIT_ATTACK = 1;
/** Seconds it then takes to fall back to 0. */
export const HIT_DECAY = 3;
/** Seconds a quake lasts, for whatever makes something of it. */
export const QUAKE_SECONDS = 1.5;
/** Seconds the reaction takes to come in when a song starts being heard, and to settle when it stops. */
export const GATE_SECONDS = 1.5;

/**
 * A tree struck by a kick swings like a spring: out, back past rest, out again, smaller each time.
 * Its own frequency (Hz) and damping (0 none, 1 no swing back). Quick enough that each kick reads at
 * four kicks a second, instead of the kicks blurring into a lean.
 */
export const SWAY_HZ = 1.6;
export const SWAY_DAMPING = 0.35;
/** Seconds after which a kick no longer moves the trees. */
export const SWAY_SECONDS = 2.5;

/** The accents: the song's loudest kicks (this top share of them)... */
export const ACCENT_SHARE = 0.15;
/** Seconds the fog's holes take to open on an accent: like a gust clearing it, not a flash (the flash bar limits how fast the picture's brightness may change). */
export const FOG_OPEN = 0.8;
/** Seconds they then take to fill in again. */
export const FOG_FILL = 2;
/** ...at least this many seconds apart, so each hole has filled in before the next opens. */
export const ACCENT_GAP = 3;

/** Seconds a kick's rings spread on the water. */
export const RING_SECONDS = 1.8;
/**
 * How many of the latest kicks reach the shaders (the water rings the newest four; the trees feel all
 * of them, as the wave of each kick takes a while to roll out to the far trees).
 */
export const KICK_SLOTS = 12;

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function decode(file: MusicFile): Envelope {
  const kicks = file.kicks ?? [];
  const kickTimes = Float64Array.from(kicks, (k) => k[0]);
  const kickStrengths = Float32Array.from(kicks, (k) => k[1]);
  return {
    seconds: file.seconds,
    rate: file.rate,
    energy: bytes(file.energy),
    swell: bytes(file.swell),
    low: bytes(file.low),
    air: bytes(file.air),
    hits: file.hits,
    quakes: file.quakes,
    kickTimes,
    kickStrengths,
    accents: accentsOf(kickTimes, kickStrengths),
  };
}

/**
 * The song's accents: its loudest kicks (the top ACCENT_SHARE), strongest first and at equal strength
 * earliest first, each at least ACCENT_GAP from every one already taken. Chosen within the song, so a
 * quiet song has accents too; how far they open the fog still follows their own strength.
 */
export function accentsOf(times: ArrayLike<number>, strengths: ArrayLike<number>): number[] {
  const order = Array.from({ length: times.length }, (_, i) => i).sort((a, b) => strengths[b] - strengths[a] || times[a] - times[b]);
  const top = order.slice(0, Math.ceil(order.length * ACCENT_SHARE));
  const taken: number[] = [];
  for (const i of top) if (taken.every((j) => Math.abs(times[i] - times[j]) >= ACCENT_GAP)) taken.push(i);
  return taken.sort((a, b) => a - b);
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

/** Index of the last kick at or before `seconds`, or -1. */
function lastKick(e: Envelope, seconds: number): number {
  let lo = 0;
  let hi = e.kickTimes.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (e.kickTimes[mid] <= seconds) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

const swayW = 2 * Math.PI * SWAY_HZ;
const swayWd = swayW * Math.sqrt(1 - SWAY_DAMPING * SWAY_DAMPING);
const swayRaw = (age: number) => Math.exp(-SWAY_DAMPING * swayW * age) * Math.sin(swayWd * age);
/** The first swing's peak, so one kick of strength 1 pushes a tree to 1. */
const SWAY_PEAK = swayRaw(Math.atan(Math.sqrt(1 - SWAY_DAMPING * SWAY_DAMPING) / SWAY_DAMPING) / swayWd);

export { SWAY_PEAK };

/** One kick's push on a tree `age` seconds later: 0 at the kick, out to 1, back past rest, settling. */
export const swing = (age: number) => (age <= 0 || age >= SWAY_SECONDS ? 0 : swayRaw(age) / SWAY_PEAK);

/** How far the kicks push the trees at `seconds`: every kick of the last SWAY_SECONDS, by its strength. */
export function swayAt(e: Envelope, seconds: number): number {
  let sway = 0;
  for (let i = lastKick(e, seconds); i >= 0 && seconds - e.kickTimes[i] < SWAY_SECONDS; i--) {
    sway += e.kickStrengths[i] * swing(seconds - e.kickTimes[i]);
  }
  return sway;
}

/** How open one accent's holes are `age` seconds after it: open over FOG_OPEN, filled in over FOG_FILL. */
export const opening = (age: number) =>
  age <= 0 ? 0 : age < FOG_OPEN ? smoothstep(age / FOG_OPEN) : 1 - smoothstep(Math.min(1, (age - FOG_OPEN) / FOG_FILL));

/** The fog's holes at `seconds`: how open (by the accent's strength) and which accent opened them. */
export function fogAt(e: Envelope, seconds: number): { open: number; seed: number } {
  for (let k = e.accents.length - 1; k >= 0; k--) {
    const i = e.accents[k];
    const age = seconds - e.kickTimes[i];
    if (age < 0) continue;
    // Accents are further apart than a hole lasts, so only the latest can be open.
    return age < FOG_OPEN + FOG_FILL ? { open: e.kickStrengths[i] * opening(age), seed: i } : { open: 0, seed: i };
  }
  return { open: 0, seed: 0 };
}

/** The last KICK_SLOTS kicks still moving something (younger than SWAY_SECONDS), newest first. */
export function ringingAt(e: Envelope, seconds: number): Kick[] {
  const out: Kick[] = [];
  for (let i = lastKick(e, seconds); i >= 0 && out.length < KICK_SLOTS; i--) {
    const age = seconds - e.kickTimes[i];
    if (age >= SWAY_SECONDS) break;
    out.push({ age, strength: e.kickStrengths[i], id: i });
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
  };
}

/** With reduced motion nothing moves: no sway, no rings, no holes opening in the fog. */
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
});

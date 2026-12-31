/**
 * How a world answers the song being heard, read from the song's envelope (made offline by
 * `npm run music`). Pure maths, no DOM, no fetching: `musicFiles.ts` loads the envelopes, `sound.ts`
 * reads them at the song's position every frame (at what comes out of the speakers).
 *
 * The world answers the rhythm only, and at once. The strokes come from the song's drum part, exported
 * from the DAW as `<NN-slug>.drums.mid` (scripts/midi.mjs), and each drum has its own part of the world:
 * the kick drives a wall of fog at us, the snare a gust through the trees, the crash scares the
 * birds, the ride surges the water. All within ATTACK of being heard, each then dying away
 * on its own. One drum, one thing: a song without snares leaves
 * the trees alone, one without a ride the water, so one with only kicks moves only the fog.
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
  kicks: Hit[];
  /** The same for the snare... */
  snares?: Hit[];
  /** ...the crash... */
  crashes?: Hit[];
  /** ...and the ride's. */
  rides?: Hit[];
}
type Hit = [number, number] | [number, number, number];

/** What was struck. */
export const RIDE = 0;
export const KICK = 1;
export const SNARE = 2;
export const CRASH = 3;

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
  /** Every stroke of every drum together, in time order. */
  strokeTimes: Float64Array;
  /** Its strength, 0 to 1. */
  strokeStrengths: Float32Array;
  /** RIDE, KICK, SNARE or CRASH. */
  strokeKind: Uint8Array;
  /** 1 for those that scare the birds: the crashes, but not while the birds are still fleeing the last one. */
  strokeScares: Uint8Array;
  /** Seconds until the fog is back after it (a kick), or the birds are (a crash). */
  strokeSettle: Float32Array;
  /** Its MIDI note's length, seconds (0 when not known). */
  strokeLength: Float32Array;
}

export type Curve = 'energy' | 'swell' | 'low' | 'air';

/** A stroke still moving something. */
export interface Stroke {
  /** Seconds since it was heard. */
  age: number;
  /** As hard as it moves things. */
  strength: number;
  /** Its number in the song, so each surges in other places. */
  id: number;
  /** Seconds the fog takes to flow back after it, or the birds to come back. */
  settle: number;
  /** Its MIDI note's length, seconds: how long it can hold the trees (`SWAY.hold`). */
  length: number;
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
  /** The latest strokes that still throw the trees, newest first. */
  throws: Stroke[];
  /** The latest whose waves are still on the water. */
  surges: Stroke[];
  /** The latest crashes the birds are not back from yet. */
  scares: Stroke[];
  /** The latest crashes, every one, whose blow still knocks the birds about. */
  blasts: Stroke[];
  /** The latest kicks whose push on the fog has not settled yet, newest first: each a puff in the fog. */
  puffs: Stroke[];
  /** The latest kicks at full velocity, which clear all of the fog from above, until it is back. */
  lifts: Stroke[];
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
  throws: [],
  surges: [],
  scares: [],
  blasts: [],
  puffs: [],
  lifts: [],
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

/**
 * Where a strike's force starts: every one somewhere else in front of the camera, metres (Damir, 2026-12-25:
 * all of them from the furthest away was too far, and always the same).
 */
export interface Reach {
  /** The nearest... */
  near: number;
  /** ...and the furthest. */
  from: number;
}
/** How far apart two strikes of one drum in a row start at least, as a share of the way from near to far. */
const APART = 0.25;
/** Where stroke `id` starts between near (0) and far (1): by chance, but the same each time, and never about where the `last` one did. */
export function placeOf(id: number, last?: number): number {
  const place = Math.abs(Math.sin((id + 1) * 12.9898) * 43758.5453) % 1;
  return last !== undefined && Math.abs(place - last) < APART ? (place + 0.5) % 1 : place;
}
/** ...in metres. Each time as much further as before, not as many metres: so to the eye near, middle and far come up as often. */
export const startAt = (place: number, { near, from }: Reach) => near * (from / near) ** place;

/** How the trees answer a stroke. */
export interface Sway extends Reach {
  /** How far the top of a tree is thrown at strength 1, as a share of its height. */
  bend: number;
  /** What a stroke's strength is raised to: 1 even, above 1 soft notes do less. */
  curve: number;
  /** Seconds to its full throw. */
  attack: number;
  /** The tree's own swings per second. */
  hz: number;
  /** How fast they die away: 0 never, 1 no swing back. */
  damping: number;
  /** How long the stroke holds the tree leaning, as a share of its MIDI note's length. 0: it only strikes. */
  hold: number;
  /** How far it leans while held, as a share of the throw. */
  lean: number;
  /**
   * How much every tree goes its own way after the strike, 0 (all alike) to 1: tall ones swing slower,
   * each at its own speed, settling sooner or later, and drifting sideways. The strike itself stays together.
   */
  chaos: number;
  /** The gust that bends them comes towards us this fast, metres a second. What stands further than its start is hit at once. */
  speed: number;
}

/**
 * A stroke is a gust from somewhere in front of the camera (`near` to `from`): it bends each tree towards us as it comes by, and the
 * tree swings back past rest, smaller each time. All but `near` and `from` set by Damir in the sandbox, 2026-12-24: small, quick
 * and long, a shiver rather than the one heavy swing of the day before. Try other numbers in the tree sandbox (/sandbox.html in
 * `npm run dev`), which changes this object while it runs.
 */
export const SWAY: Sway = { bend: 0.05, curve: 3.4, attack: 0.26, hz: 1.85, damping: 0.05, hold: 1, lean: 1, chaos: 0.95, near: 25, from: 90, speed: 320 };
/** Metres behind the camera the gust still counts, for trees seen after turning around. */
const GUST_PAST = 60;
/** Seconds the gust is under way, at the longest. */
export const gustTime = (s: Sway = SWAY) => (Math.max(s.near, s.from) + GUST_PAST) / s.speed;
/** Seconds after which a stroke no longer moves the trees, unless it holds them or they swing on. */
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

/**
 * How the fog answers a kick: a wall of it stands up somewhere in front of the camera, on the beat, and rolls at us,
 * drowning in the fog as it comes; behind it the air is swept clear, less the nearer, until the fog flows back
 * over the kick's settling time (`settleOf`).
 */
export interface Front extends Reach {
  /** Metres a second it comes. */
  speed: number;
  /** How far a strike of strength 1 comes before nothing of it is left, metres (`fade` has taken nearly all of it long before), and how wide it is. */
  reach: number;
  /** How dense the wall is at strength 1 from the furthest away: 0 nothing, 1 hides most of what is behind it, 3 all. Nearer ones are thinner (`frontShape`). */
  wall: number;
  /** Metres it comes until half of it has drowned in the fog around it (then half of that, and so on), from the furthest away. Nearer ones drown sooner (`frontShape`). */
  fade: number;
  /** How thick it is where it starts, metres; it spreads as it drowns. */
  thick: number;
  /** How much of the fog is gone behind it at strength 1, 0 to 1. */
  clear: number;
}

/**
 * Tried in the sandbox, like SWAY. `fade` is what keeps the fog on the rhythm: the nearer a wall is, the more
 * of the picture it covers, so one that kept its strength outshone the strikes after it (Damir, 2026-12-25).
 */
export const FRONT: Front = { near: 35, from: 80, speed: 45, reach: 170, wall: 1.2, fade: 9, thick: 14, clear: 0.8 };
/** How far the softest strike comes, as a share of the hardest. */
const FRONT_SOFT = 0.25;
/** What a stroke's strength is raised to: soft kicks stay small. */
const FRONT_STEEP = 3;

/**
 * One strike's wall by its strength (velocity, 0 to 1): how far it comes, how dense it is, how clear behind it,
 * and how soon it drowns. One that starts nearer (`start`, metres) covers more of the picture, so it is thinner
 * by as much and drowns sooner. Without that, at one velocity, a kick from 30 m changed nine times as much of
 * the picture as one from 110 m, and what was left of it a beat later still outshone that one.
 */
export function frontShape(strength: number, start?: number, f: Front = FRONT): { reach: number; wall: number; clear: number; fade: number } {
  const k = Math.min(1, Math.max(0, strength)) ** FRONT_STEEP;
  const thin = start === undefined ? 1 : Math.min(1, start / f.from);
  return { reach: f.reach * (FRONT_SOFT + (1 - FRONT_SOFT) * k), wall: thin * f.wall * (0.3 + 0.7 * k), clear: thin * f.clear * (0.6 + 0.4 * k), fade: f.fade * Math.sqrt(thin) };
}
/** Seconds until nothing of it is left: it has come as far as it will, and the fog is back there too. */
export const frontEnd = (strength: number, settle: number, f: Front = FRONT) => frontShape(strength, undefined, f).reach / f.speed + settle;

/** How many walls of fog at once. */
export const PUFFS = 6;

/**
 * A kick at full velocity (127, nothing less) is the big one: no wall from far away, but the fog cleared
 * from above, everywhere at once (Damir, 2026-12-25; the last kick of Hungry Soil). The clear air comes down
 * like a blow, the mountain tops first and the ground last, and the fog is back over the kick's settling
 * time (`settleOf`), as after any other. `from`: how high above the camera it starts, in heights of the
 * world's fog (`fog.height`), low enough that there is fog above it to clear at once; `fall`: seconds until
 * it is down to us; `clear`: how much of the fog it takes, 0 to 1. All of it leaves the valley nearly black.
 */
export const LIFT = { from: 1.2, fall: 0.18, clear: 0.96 };
/** How many of them reach the shader. */
export const LIFTS = 4;
/** Strengths are kept to two decimals: 126 is 0.99. */
const isLift = (strength: number) => strength > 0.995;

/**
 * `age` seconds after such a kick: up to where the air is still foggy, in heights of the fog above the camera
 * (below us soon after, and on down, for ground that lies lower), and how much of what was above that is gone.
 * From the camera, not from the fog's base: that rises on the way to the next song, and the blow came late.
 */
export const liftAt = (age: number, settle: number) => ({
  ceiling: LIFT.from * (1 - age / LIFT.fall),
  open: LIFT.clear * cleared(age, settle),
});

/**
 * How the water answers a stroke: one long wave that starts somewhere in front of the camera and rolls towards
 * it and past it, with a small one behind (`surgeGLSL` in atmosphere.ts). Never rings: those looked like
 * pebbles in a puddle, not like a force moving a lake.
 */
export interface Surge extends Reach {
  /** Metres its crest rises at strength 1. */
  height: number;
  /** What a stroke's strength is raised to, as in Sway. */
  curve: number;
  /** Metres a second it travels. */
  speed: number;
  /** Metres from its crest to the small one behind it, for the shortest note... */
  width: number;
  /** ...and how many more for every second of the MIDI note: a long note is a broad, heavy swell. */
  hold: number;
}

/** Tried in the sandbox, like SWAY. */
export const SURGE: Surge = { height: 0.6, curve: 1.5, speed: 14, width: 13, hold: 14, near: 20, from: 55 };
/** Metres it travels past where the camera was, sinking away. */
export const SURGE_PAST = 45;
/** Seconds until a wave is gone, one from the furthest away. */
export const surgeEnd = (s: Surge = SURGE) => (Math.max(s.near, s.from) + SURGE_PAST) / s.speed;
/** Its width in metres for a note of `length` seconds. */
export const surgeWidth = (length = 0, s: Surge = SURGE) => s.width + length * s.hold;
/** Its height `age` seconds after a stroke of `strength`, started `start` metres away: there at once, sinking away once past. */
export const surgeHeight = (age: number, strength: number, start: number, s: Surge = SURGE) =>
  age <= 0 ? 0 : s.height * strength ** s.curve * (1 - Math.exp(-age / 0.08)) * (1 - smoothstep(Math.min(1, Math.max(0, (age * s.speed - start) / SURGE_PAST))));

/** How many of the latest strokes reach the shaders: on the trees... */
export const THROW_SLOTS = 12;
/** ...on the water... */
export const SURGE_SLOTS = 12;
/** ...and on the birds. */
export const SCARE_SLOTS = 8;

/**
 * The birds after a crash: back in `back` seconds, plus `perLength` for every second of its MIDI note, at
 * most `slowest`; a crash within `again` seconds of the one that scared them adds nothing, they are
 * already fleeing (so SCARE_SLOTS of them are always enough, even with the crash on every beat).
 * How far each flies off at strength 1: `reach` metres, more or less.
 */
export const SCARE = { back: 7, perLength: 10, slowest: 20, again: 2.5, reach: 30 };
/**
 * The blow of a crash itself, which knocks every bird off its course and tumbles it, for `seconds`; also
 * those already in the air, and also the crashes that scare nobody any more (`again`). `reach` is how far
 * it shoves a bird at strength 1, metres, more or less, less far away.
 */
export const BLAST = { seconds: 2.6, reach: 4 };
/** How many blows reach the shader. */
export const BLAST_SLOTS = 6;
/** Seconds until the birds are back after a crash whose MIDI note lasts `length` seconds. */
export const scareEnd = (length = 0) => Math.min(SCARE.slowest, SCARE.back + length * SCARE.perLength);

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function decode(file: MusicFile): Envelope {
  const strokes = [
    ...(file.kicks ?? []).map(([t, s, length]) => [t, s, KICK, settleOf(length), length ?? 0] as const),
    ...(file.snares ?? []).map(([t, s, length]) => [t, s, SNARE, 0, length ?? 0] as const),
    ...(file.crashes ?? []).map(([t, s, length]) => [t, s, CRASH, scareEnd(length), length ?? 0] as const),
    ...(file.rides ?? []).map(([t, s, length]) => [t, s, RIDE, 0, length ?? 0] as const),
  ].sort((a, b) => a[0] - b[0]);
  let scared = -Infinity;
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
    strokeKind: Uint8Array.from(strokes, (k) => k[2]),
    strokeScares: Uint8Array.from(strokes, ([t, , kind]) => {
      if (kind !== CRASH || t - scared < SCARE.again) return 0;
      scared = t;
      return 1;
    }),
    strokeSettle: Float32Array.from(strokes, (k) => k[3]),
    strokeLength: Float32Array.from(strokes, (k) => k[4]),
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

/** How fast a tree's swings die away (per second) and how fast it swings (radians per second). */
export const swingRates = (s: Sway) => {
  const w = 2 * Math.PI * s.hz;
  return { decay: s.damping * w, turn: w * Math.sqrt(Math.max(0, 1 - s.damping * s.damping)) };
};

/** One tree's own swing against the average: how fast it swings, how fast that dies away, and how much it wobbles on top. */
export interface Tree {
  speed: number;
  calm: number;
  wobble: number;
}
const AVERAGE: Tree = { speed: 1, calm: 1, wobble: 0 };
/** The wobble is this many times quicker than the swing. */
export const WOBBLE = 2.7;

/** A tree of `height` metres, with two random numbers of its own (0 to 1). The same as treeOwn in atmosphere.ts. */
export const treeOf = (height: number, a: number, b: number, chaos = SWAY.chaos): Tree => ({
  speed: 1 + ((12 / Math.min(24, Math.max(6, height))) ** 0.5 * (0.5 + a) - 1) * chaos,
  calm: 1 + (b - 0.5) * 1.2 * chaos,
  wobble: (((a * 7.31 + b * 3.17) % 1) - 0.5) * 0.7 * chaos,
});

/** Seconds until a stroke whose note lasts `length` seconds has let go of the trees and they are still. */
export const swayEnd = (length = 0, s: Sway = SWAY) =>
  length * s.hold + Math.max(SWAY_SECONDS, Math.min(20, 7 / Math.max(swingRates(s).decay * (1 - 0.6 * s.chaos), 1e-3)));

/**
 * One stroke's throw on a tree `age` seconds after it is heard: out to 1 within the attack, back past
 * rest, settling. A held one (`hold`) settles around its lean instead, and swings back from there when
 * its note ends. The same curve as treeSwayGLSL in atmosphere.ts.
 */
export function swing(age: number, length = 0, s: Sway = SWAY, tree: Tree = AVERAGE): number {
  if (age <= 0 || age >= swayEnd(length, s)) return 0;
  const { decay, turn } = swingRates(s);
  const ring = (t: number) => Math.exp(-decay * tree.calm * t) * Math.cos(turn * tree.speed * t);
  const held = length * s.hold;
  const free = Math.max(0, age - held);
  const wobble = tree.wobble * Math.exp(-decay * tree.calm * free) * Math.sin(turn * tree.speed * WOBBLE * free);
  return Math.min(1, age / s.attack) * ((1 - s.lean) * ring(age) + s.lean * ring(free)) + wobble;
}

/** The longest any stroke of the song can move the trees. */
const longestSway = (e: Envelope) => swayEnd(e.strokeLength.reduce((a, b, i) => (e.strokeKind[i] === SNARE ? Math.max(a, b) : a), 0));

/** How far the song throws a tree at `seconds` (the average one, or `tree`): every stroke that still moves it. */
export function swayAt(e: Envelope, seconds: number, tree?: Tree): number {
  const longest = longestSway(e);
  let sway = 0;
  for (let i = lastStroke(e, seconds); i >= 0 && seconds - e.strokeTimes[i] < longest; i--) {
    if (e.strokeKind[i] === SNARE) sway += e.strokeStrengths[i] ** SWAY.curve * swing(seconds - e.strokeTimes[i], e.strokeLength[i], SWAY, tree);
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
    if (e.strokeKind[i] === KICK) fog *= 1 - e.strokeStrengths[i] * cleared(age, e.strokeSettle[i]);
  }
  return { open: 1 - fog, seed: 0 };
}

/** The latest strokes for which `end` (seconds it lasts, 0 for not at all) is not over, newest first, at most `slots`. */
function latest(e: Envelope, seconds: number, slots: number, longest: number, end: (i: number) => number): Stroke[] {
  const out: Stroke[] = [];
  for (let i = lastStroke(e, seconds); i >= 0 && out.length < slots; i--) {
    const age = seconds - e.strokeTimes[i];
    if (age >= longest) break;
    if (age < end(i)) out.push({ age, strength: e.strokeStrengths[i], id: i, settle: e.strokeSettle[i], length: e.strokeLength[i] });
  }
  return out;
}

/** The strokes still throwing the trees (`swayEnd`). */
export const throwsAt = (e: Envelope, seconds: number): Stroke[] =>
  latest(e, seconds, THROW_SLOTS, longestSway(e) + gustTime(), (i) => (e.strokeKind[i] === SNARE ? swayEnd(e.strokeLength[i]) + gustTime() : 0));

/** The strokes whose waves are still on the water. */
export const surgesAt = (e: Envelope, seconds: number): Stroke[] => {
  const settle = surgeEnd();
  return latest(e, seconds, SURGE_SLOTS, settle, (i) => (e.strokeKind[i] === RIDE ? settle : 0)).map((k) => ({ ...k, settle }));
};

/** The crashes the birds are not back from yet. */
export const scaresAt = (e: Envelope, seconds: number): Stroke[] =>
  latest(e, seconds, SCARE_SLOTS, SCARE.slowest, (i) => (e.strokeScares[i] ? e.strokeSettle[i] : 0));

/** The crashes whose blow is not over. */
export const blastsAt = (e: Envelope, seconds: number): Stroke[] =>
  latest(e, seconds, BLAST_SLOTS, BLAST.seconds, (i) => (e.strokeKind[i] === CRASH ? BLAST.seconds : 0)).map((k) => ({ ...k, settle: BLAST.seconds }));

/**
 * The birds in the air a frame (`dt` seconds) later: a crash sends them up once, when it is struck, and
 * they finish that flight whatever the music does then; the waves on the water likewise. So a pause, a seek or the end of the song never
 * puts them back with a jump. `heard` are the scares (or blasts, or surges) at the song's moment now (none while
 * nothing is heard), `slots` how many of them the shader takes.
 */
export function fly(flying: Stroke[], heard: Stroke[], dt: number, slots = SCARE_SLOTS): Stroke[] {
  const on = flying.map((k) => ({ ...k, age: k.age + dt })).filter((k) => k.age < k.settle);
  const fresh = heard.filter((h) => h.age < 0.25 && !on.some((k) => k.id === h.id && Math.abs(k.age - h.age) < 0.5));
  return [...fresh, ...on.slice(0, slots - fresh.length)];
}

/** The kicks whose wall of fog, or the clear air behind it, is still there. */
export const puffsAt = (e: Envelope, seconds: number): Stroke[] =>
  latest(e, seconds, PUFFS, frontEnd(1, FOG_SLOWEST), (i) => (e.strokeKind[i] === KICK && !isLift(e.strokeStrengths[i]) ? frontEnd(e.strokeStrengths[i], e.strokeSettle[i]) : 0));

/** The kicks at full velocity whose fog is not back yet. */
export const liftsAt = (e: Envelope, seconds: number): Stroke[] =>
  latest(e, seconds, LIFTS, FOG_SLOWEST, (i) => (e.strokeKind[i] === KICK && isLift(e.strokeStrengths[i]) ? e.strokeSettle[i] : 0));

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
    throws: throwsAt(e, seconds),
    surges: surgesAt(e, seconds),
    scares: scaresAt(e, seconds),
    blasts: blastsAt(e, seconds),
    puffs: puffsAt(e, seconds),
    lifts: liftsAt(e, seconds),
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
  if (gate <= 0) {
    const { index, surges, scares, blasts } = v;
    return surges.length || scares.length || blasts.length ? { ...SILENT, index, surges, scares, blasts } : SILENT;
  }
  const g = smoothstep(gate);
  const fade = (strokes: Stroke[]) => strokes.map((k) => ({ ...k, strength: k.strength * g }));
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
    throws: fade(v.throws),
    // Not faded: the birds finish their flight, and the waves run out (`fly`).
    surges: v.surges,
    scares: v.scares,
    blasts: v.blasts,
    puffs: fade(v.puffs),
    lifts: fade(v.lifts),
  };
}

/** With reduced motion (the visitor's own setting) nothing moves: no fog holes, no trees, no surges, no birds scared. */
export const stilled = (v: MusicValues): MusicValues => ({
  ...v,
  swell: 0,
  low: 0,
  air: 0,
  hit: 0,
  quake: null,
  sway: 0,
  fog: 0,
  throws: [],
  surges: [],
  scares: [],
  blasts: [],
  puffs: [],
  lifts: [],
});

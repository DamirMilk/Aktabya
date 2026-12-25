/**
 * What a crow does while it sits: nothing, most of the time, and never what its neighbour does. Pure maths; `Crows` draws it.
 *
 * Taken from film of wild crows, frame by frame (what and when: ai/knowledge/content-model.md, "Crows"): the head
 * jumps to a new place in a tenth of a second and is then held dead still, whatever the body does; a call
 * is a bow of the whole body every 0.71 s; nearly everything ends with the wings being shuffled back in place.
 *
 * Three layers. How it sits changes every half minute or so; where it looks every second or so; and now
 * and then it does something (`ACTS`), which starts and ends in what the other two make of it.
 */
import { noise, random } from './noise';

/**
 * A crow at one moment. Angles in radians, lengths in crows (bill to tail). The head is held against the
 * horizon, not against the body: it stays where it looks while the body moves under it, as birds do.
 */
export interface CrowPose {
  /** The body: chest up from level, turned on its perch, leaning over, hips above where they usually are. */
  pitch: number;
  yaw: number;
  lean: number;
  rise: number;
  /** The head: turned from where the perch faces, up from level, tilted to a side; the bill, 0 shut to 1 wide open. */
  turn: number;
  nod: number;
  tilt: number;
  bill: number;
  /** The head's place against the shoulders: ahead, above, to a side. */
  reach: number;
  lift: number;
  aside: number;
  /** Feathers: 0 sleek to 1 fluffed up. */
  puff: number;
  /** Each wing, 0 folded to 1 spread: raised, or below 0 hanging. */
  left: number;
  right: number;
  /** The tail: up from the body's line, and 0 shut to 1 fanned. */
  tail: number;
  fan: number;
}

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** Up over the first `rise` seconds, down over the last `fall`: 0 at both ends, so an act never starts or ends with a jump. */
const during = (t: number, seconds: number, rise: number, fall: number) => Math.min(smooth(t / rise), smooth((seconds - t) / fall));

/** Its hips above its feet, its rump and the length of its tail, in crows: also what the shader stands on. */
export const HIPS = 0.21;
export const RUMP: [number, number] = [0.035, -0.2];
export const TAIL = 0.34;

type Rand = () => number;
type Partial_ = Partial<CrowPose>;

/** Pulls a pose towards another one by `on`, 0 to 1; what `to` leaves out stays. */
function towards(p: CrowPose, to: Partial_, on: number) {
  for (const k in to) {
    const key = k as keyof CrowPose;
    p[key] = mix(p[key], to[key]!, on);
  }
}

interface Act {
  seconds: number;
  /** It needs its head for this: no looking about meanwhile. */
  head: boolean;
  /** Changes the pose `t` seconds into it. */
  pose(p: CrowPose, t: number): void;
  /** Where its body faces afterwards, if that changed. */
  yaw?: number;
}

const between = (rand: Rand, low: number, high: number) => low + (high - low) * rand();
const either = (rand: Rand) => (rand() < 0.5 ? -1 : 1);
/** Side `s` (1 or -1) of a pair of wings. */
const wing = (s: number, open: number): Partial_ => (s > 0 ? { left: open } : { right: open });

/** Seconds from one caw to the next, and how much of that the bow down takes (measured: 0.71 s, 0.4 of it down). */
export const CAW = { beat: 0.71, down: 0.56 };

/** Cawing: up, then a bow of the whole body with every caw, neck stretched, tail fanned on the way up; the last bow is held. */
function call(rand: Rand): Act {
  const times = 2 + Math.floor(rand() * 3.5);
  const beat = CAW.beat * between(rand, 0.92, 1.1);
  const start = 0.35;
  const deep = between(rand, 0.75, 1);
  const seconds = start + times * beat + 0.45;
  return {
    seconds,
    head: true,
    pose(p, t) {
      const on = during(t, seconds, start, 0.25);
      const n = clamp(Math.floor((t - start) / beat), 0, times - 1);
      const f = (t - start) / beat - n;
      const bow = deep * (f < CAW.down ? smooth(f / CAW.down) : n === times - 1 ? 1 : 1 - smooth((f - CAW.down) / (1 - CAW.down)));
      const caw = smooth((f - 0.1) / 0.14) * (1 - smooth((f - 0.42) / 0.16));
      towards(p, { pitch: mix(40, 4, bow) * DEG, nod: mix(12, -20, bow) * DEG, turn: p.turn * 0.35 + p.yaw * 0.65, tilt: 0 }, on);
      towards(p, { reach: mix(0.075, 0.125, bow), lift: mix(0.095, 0.02, bow), aside: 0, puff: 0.4 }, on);
      towards(p, { tail: mix(0, -26, bow) * DEG, fan: mix(0.85, 0.3, bow), left: 0.05, right: 0.05, bill: caw }, on);
    },
  };
}

/** The wings lifted half open and shuffled back in place, once to three times, the tail flicked with them. */
function shuffle(rand: Rand): Act {
  const flicks = Array.from({ length: 1 + Math.floor(rand() * 2.6) }, (_, i) => between(rand, 0.3, 0.46) * 0.62 ** i);
  const one = between(rand, 0.27, 0.36);
  const uneven = between(rand, 0.75, 1.25);
  return {
    seconds: flicks.length * one,
    head: false,
    pose(p, t) {
      const n = Math.min(flicks.length - 1, Math.floor(t / one));
      const f = t / one - n;
      const up = flicks[n] * smooth(f / 0.3) * (1 - smooth((f - 0.3) / 0.7));
      p.left += up * uneven;
      p.right += up / uneven;
      p.tail -= up * 0.45;
      p.fan += up * 0.8;
      p.pitch -= up * 0.12;
    },
  };
}

/** Every feather on end, a hard shake from head to tail, and sleek again. */
function rouse(rand: Rand): Act {
  const swell = between(rand, 0.6, 1);
  const shake = between(rand, 0.55, 0.9);
  const seconds = swell + shake + 0.9;
  const turns = between(rand, 7.5, 9.5);
  return {
    seconds,
    head: true,
    pose(p, t) {
      towards(p, { puff: 1, lift: 0.055, reach: 0.06, nod: -10 * DEG, fan: 0.45 }, during(t, seconds, swell, 0.8));
      const hard = during(t - swell * 0.85, shake, 0.12, 0.25);
      const wave = Math.sin(TAU * turns * t);
      p.lean += 10 * DEG * hard * wave;
      p.tilt += 20 * DEG * hard * Math.sin(TAU * turns * t - 1.1);
      p.left += hard * (0.1 + 0.05 * wave);
      p.right += hard * (0.1 - 0.05 * wave);
    },
  };
}

/** Where it preens, on the side it turns to: the breast, the shoulder and back behind it, under a wing. */
const PREENED = [
  { turn: 24, nod: -98, reach: 0.075, lift: 0.055, aside: 0.015, open: 0 },
  { turn: 142, nod: -42, reach: -0.005, lift: 0.075, aside: 0.045, open: -0.1 },
  { turn: 84, nod: -68, reach: 0.025, lift: 0.06, aside: 0.07, open: 0.2 },
];

/** Preening, on the side `s` it is turned to: the bill deep in the feathers, nibbling, and on to the next feather every second or so. */
function preen(rand: Rand, _flat: boolean, _yaw: number, s: number): Act {
  const place = PREENED[Math.floor(rand() * PREENED.length)];
  const spots: { from: number; turn: number; nod: number; tilt: number }[] = [];
  let seconds = 0.35;
  for (let i = 3 + Math.floor(rand() * 4); i > 0; i--) {
    spots.push({ from: seconds, turn: between(rand, -14, 14), nod: between(rand, -9, 9), tilt: between(rand, -16, 16) });
    seconds += between(rand, 0.6, 1.6);
  }
  seconds += 0.35;
  const nibbles = between(rand, 5, 7);
  return {
    seconds,
    head: true,
    pose(p, t) {
      const on = during(t, seconds, 0.32, 0.28);
      let [turn, nod, tilt, since, left] = [0, 0, 0, t, seconds];
      for (const spot of spots) {
        const there = smooth((t - spot.from) / 0.16);
        [turn, nod, tilt] = [mix(turn, spot.turn, there), mix(nod, spot.nod, there), mix(tilt, spot.tilt, there)];
        if (t > spot.from) since = t - spot.from;
        else left = Math.min(left, spot.from - t);
      }
      // Nibbling after it has found the feather, then a moment's pull.
      const busy = on * smooth((since - 0.15) / 0.1) * smooth(left / 0.1) * (1 - 0.8 * smooth((since - 0.7) / 0.1));
      const nibble = Math.sin(TAU * nibbles * t);
      towards(p, { turn: p.yaw + s * (place.turn + turn) * DEG, nod: (place.nod + nod) * DEG, tilt: tilt * DEG, puff: 0.6 }, on);
      towards(p, { reach: place.reach, lift: place.lift, aside: s * place.aside, pitch: 40 * DEG, ...wing(s, place.open) }, on);
      p.nod += 4 * DEG * busy * nibble;
      p.bill = Math.max(p.bill, 0.3 * busy * (0.5 + 0.5 * nibble));
      p.lean -= s * 4 * DEG * on;
    },
  };
}

/** Wiping its bill on the perch, one side and the other. On a post it reaches down past its feet, on a wall ahead of them. */
function wipe(rand: Rand, flat: boolean): Act {
  const strokes = 3 + Math.floor(rand() * 4);
  const one = between(rand, 0.22, 0.32);
  const seconds = 0.4 + strokes * one + 0.35;
  const down: Partial_ = flat
    ? { pitch: 2 * DEG, rise: -0.05, reach: 0.09, lift: -0.045, nod: -38 * DEG }
    : { pitch: -26 * DEG, rise: -0.02, reach: 0.035, lift: -0.02, nod: -104 * DEG };
  return {
    seconds,
    head: true,
    pose(p, t) {
      const on = during(t, seconds, 0.38, 0.33);
      const side = Math.cos((Math.PI * clamp(t - 0.4, 0, strokes * one)) / one);
      towards(p, { ...down, turn: p.yaw - side * 14 * DEG, tilt: side * 38 * DEG, aside: side * 0.055, tail: (flat ? 0 : -18) * DEG }, on);
      p.lean += side * 3 * DEG * on;
    },
  };
}

/** Something down there: it leans out, holds one eye on it, then the other. */
function peer(rand: Rand): Act {
  const s = either(rand);
  const first = between(rand, 0.8, 2);
  const seconds = 0.3 + first + between(rand, 0.7, 1.8) + 0.3;
  const [turn, nod, tilt] = [between(rand, 22, 48), between(rand, -44, -26), between(rand, 18, 36)];
  return {
    seconds,
    head: true,
    pose(p, t) {
      const other = mix(s, -s, smooth((t - 0.3 - first) / 0.13));
      towards(p, { turn: p.yaw + other * turn * DEG, nod: nod * DEG, tilt: other * tilt * DEG }, during(t, seconds, 0.2, 0.2));
      towards(p, { pitch: 14 * DEG, reach: 0.11, lift: 0.045, aside: 0, rise: -0.015, puff: 0, tail: -4 * DEG }, during(t, seconds, 0.4, 0.4));
    },
  };
}

/** A stretch: one wing down past its side with the tail fanned over it (not on a wall: it would go through), or both lifted over its back. */
function stretch(rand: Rand, flat: boolean): Act {
  const s = either(rand);
  const both = flat || rand() < 0.4;
  const seconds = both ? between(rand, 1.6, 2.2) : between(rand, 2.8, 4);
  const pulled: Partial_ = both
    ? { left: 0.42, right: 0.42, pitch: 8 * DEG, reach: 0.115, lift: 0.03, nod: -6 * DEG, tail: -10 * DEG }
    : { ...wing(s, -0.6), pitch: 22 * DEG, reach: 0.09, lift: 0.06, lean: -s * 9 * DEG, fan: 0.9, tail: -6 * DEG };
  return { seconds, head: both, pose: (p, t) => towards(p, pulled, during(t, seconds, seconds * 0.3, seconds * 0.22)) };
}

/** The deep bow with its bill at its breast, nape on end and tail fanned; often twice. */
function bow(rand: Rand): Act {
  const times = rand() < 0.45 ? 2 : 1;
  const one = between(rand, 1.4, 2.6);
  const seconds = times * one;
  return {
    seconds,
    head: true,
    pose(p, t) {
      const on = during(t % one, one, 0.35, 0.3);
      towards(p, { pitch: 30 * DEG, nod: -96 * DEG, turn: p.yaw, tilt: 0, reach: 0.08, lift: 0.06, aside: 0 }, on);
      towards(p, { puff: 0.85, fan: 0.9, tail: -8 * DEG }, on);
    },
  };
}

/** Up on its toes with a long neck: what was that? */
function tall(rand: Rand): Act {
  const seconds = between(rand, 1.6, 4.5);
  return {
    seconds,
    head: false,
    pose: (p, t) => towards(p, { pitch: 56 * DEG, lift: 0.14, reach: 0.045, rise: 0.02, puff: -0.15, fan: 0 }, during(t, seconds, 0.25, 0.5)),
  };
}

/** To look far round it brings its head to that side, over its shoulder. */
const overShoulder = (p: CrowPose) => 0.02 * Math.sin(p.turn - p.yaw);

/** How far a crow turns from the way its perch faces: it stays side on. */
const TURNED = 38 * DEG;

/** Turning on the spot, in one to three small hops, its eyes on what they were on. */
function hop(rand: Rand, _flat: boolean, yaw: number): Act {
  const to = clamp(yaw + either(rand) * between(rand, 20, 60) * DEG, -TURNED, TURNED);
  const hops = 1 + Math.floor(Math.abs(to - yaw) / (24 * DEG));
  const one = between(rand, 0.24, 0.32);
  const seconds = 0.12 + hops * one + 0.2;
  return {
    seconds,
    head: false,
    yaw: to,
    pose(p, t) {
      const n = clamp((t - 0.12) / one, 0, hops);
      const f = n - Math.min(hops - 1, Math.floor(n));
      const up = Math.sin(Math.PI * clamp(f, 0, 1));
      p.yaw = mix(yaw, to, clamp((Math.min(hops - 1, Math.floor(n)) + smooth(f)) / hops, 0, 1));
      p.aside = overShoulder(p);
      p.rise += up * 0.085 - 0.025 * during(t, seconds, 0.1, 0.18) * (1 - up);
      p.left += up * 0.14;
      p.right += up * 0.14;
      p.tail -= up * 10 * DEG;
      p.fan += up * 0.3;
    },
  };
}

/** Everything a crow does, and how often against the rest; every crow has its own taste on top. */
const ACTS = {
  preen: { make: preen, often: 1.6 },
  shuffle: { make: shuffle, often: 1.1 },
  peer: { make: peer, often: 1 },
  tall: { make: tall, often: 0.9 },
  call: { make: call, often: 0.9 },
  hop: { make: hop, often: 0.8 },
  rouse: { make: rouse, often: 0.7 },
  wipe: { make: wipe, often: 0.6 },
  stretch: { make: stretch, often: 0.6 },
  bow: { make: bow, often: 0.5 },
} satisfies Record<string, { make: (rand: Rand, flat: boolean, yaw: number, side: number) => Act; often: number }>;

export type ActName = keyof typeof ACTS;
export const ACT_NAMES = Object.keys(ACTS) as ActName[];
/** What a resting crow bothers to do, and one that has just been frightened. */
const DROWSY: ActName[] = ['preen', 'shuffle', 'rouse', 'stretch', 'bow'];
const ALARMED: ActName[] = ['shuffle', 'tall', 'hop'];
/** After these it usually puts its wings in order. */
const RUFFLED: ActName[] = ['call', 'preen', 'rouse', 'stretch', 'bow'];

type Gaze = [turn: number, nod: number, tilt: number];
type Seat = [pitch: number, reach: number, lift: number, puff: number];

/** Something on its way from one place to another. */
interface Move<T> {
  from: T;
  to: T;
  start: number;
  seconds: number;
}
const reached = <T extends number[]>(m: Move<T>, time: number) => m.to.map((to, i) => mix(m.from[i], to, smooth((time - m.start) / m.seconds))) as T;

export interface Crow {
  pose: CrowPose;
  /** What it is doing, null while it only sits and looks about. */
  doing: ActName | null;
  time: number;
  rand: Rand;
  /** Sits on something wide, that its tail must not go through. */
  flat: boolean;
  /** The crows it sits with, itself among them. */
  flock: Crow[];
  /** Its own ways: how often it does each thing, how long it waits between (1 is usual), how much it rests (0 to 1), its breaths a second. */
  taste: Record<ActName, number>;
  pace: number;
  sleepy: number;
  breath: number;
  offset: number;
  yaw: number;
  resting: boolean;
  seat: Move<Seat> & { until: number };
  gaze: Move<Gaze> & { until: number };
  act: Act | null;
  /** What it did last, or is doing, and since when. */
  last: ActName | null;
  since: number;
  next: number;
  /** When it was frightened out of what it was doing, and until when it stays on its guard. */
  cut: number;
  alarmed: number;
}

/** A wait that is mostly short and sometimes long, as between the moves of any animal. */
const wait = (rand: Rand, least: number, usual: number, most: number) => Math.min(most, least - Math.log(1 - rand()) * usual);

function sitDown(c: Crow): Seat {
  const { rand } = c;
  c.resting = c.time >= c.alarmed && rand() < c.sleepy;
  return c.resting
    ? [between(rand, 36, 48) * DEG, 0.045, between(rand, 0.02, 0.045), between(rand, 0.6, 0.9)]
    : [between(rand, 32, 52) * DEG, between(rand, 0.05, 0.07), between(rand, 0.07, 0.1), between(rand, 0, 0.25)];
}

function look(c: Crow, now: Gaze): Gaze {
  const { rand } = c;
  // Mostly a little further, or somewhere else altogether; now and then with its head tilted, one eye on it.
  const turn = rand() < 0.5 ? now[0] + between(rand, -28, 28) * DEG : c.yaw + (rand() + rand() - 1) * 125 * DEG;
  const nod = (c.resting ? between(rand, -16, 2) : between(rand, -20, 12)) * DEG;
  const tilt = (rand() < 0.2 ? either(rand) * between(rand, 15, 34) : between(rand, -4, 4)) * DEG;
  // Never right round from one side to the other in one go.
  return [clamp(clamp(turn, now[0] - 150 * DEG, now[0] + 150 * DEG), c.yaw - 125 * DEG, c.yaw + 125 * DEG), nod, tilt];
}

/** A crow with ways of its own, which come from `seed`. `flat`: it sits on a wall or a roof, not on a post. */
export function crow(seed: number, flat = false): Crow {
  const rand = random(seed * 7919 + 101);
  // The first few of these come out alike for seeds that lie close together.
  for (let i = 0; i < 8; i++) rand();
  const taste = Object.fromEntries(ACT_NAMES.map((name) => [name, ACTS[name].often * between(rand, 0.2, 1.8)])) as Crow['taste'];
  const c: Crow = {
    pose: {} as CrowPose,
    doing: null,
    time: 0,
    rand,
    flat,
    flock: [],
    taste,
    pace: between(rand, 0.65, 1.5),
    sleepy: rand() ** 2 * 0.8,
    breath: between(rand, 0.33, 0.5),
    offset: rand() * 1000,
    yaw: between(rand, -0.7, 0.7) * TURNED,
    resting: false,
    seat: { from: [0, 0, 0, 0], to: [0, 0, 0, 0], start: 0, seconds: 1, until: 0 },
    gaze: { from: [0, 0, 0], to: [0, 0, 0], start: 0, seconds: 1, until: 0 },
    act: null,
    last: null,
    since: -Infinity,
    next: rand() * 9,
    cut: Infinity,
    alarmed: 0,
  };
  const seat = sitDown(c);
  c.seat = { from: seat, to: seat, start: 0, seconds: 1, until: between(rand, 5, 40) };
  const gaze = look(c, [c.yaw, 0, 0]);
  c.gaze = { from: gaze, to: gaze, start: 0, seconds: 1, until: rand() * 2.5 };
  live(c, 0);
  return c;
}

/** Crows that sit together, one for each of `flat`. Let them live by the same clock. */
export function flock(seed: number, flat: boolean[]): Crow[] {
  const crows = flat.map((f, i) => crow(seed * 100 + i, f));
  for (const c of crows) c.flock = crows;
  return crows;
}

/** Seconds in which no other crow begins what one has just begun. By chance alone two of 14 would do so every ten seconds. */
const APART = 1.2;
const taken = (c: Crow, name: ActName) => c.flock.some((o) => o !== c && o.last === name && c.time - o.since < APART);

function begin(c: Crow, name: ActName) {
  c.act = ACTS[name].make(c.rand, c.flat, c.yaw, c.pose.turn < c.yaw ? -1 : 1);
  c.doing = c.last = name;
  c.since = c.time;
}

/** What it does next, or null when the others are at everything it might do. */
function choose(c: Crow): ActName | null {
  const can = (c.time < c.alarmed ? ALARMED : c.resting ? DROWSY : ACT_NAMES).filter((name) => !taken(c, name));
  if (can.length === 0) return null;
  let left = c.rand() * can.reduce((sum, name) => sum + c.taste[name], 0);
  return can.find((name) => (left -= c.taste[name]) <= 0) ?? can[0];
}

/** A crash sends it up for `seconds`: it drops what it was doing, and stays on its guard for a while after it is back. */
export function startle(c: Crow, seconds: number) {
  c.cut = Math.min(c.cut, c.time);
  c.alarmed = c.time + seconds + between(c.rand, 5, 16);
  c.next = c.time + seconds * between(c.rand, 0.85, 1.1);
  c.seat.until = c.time + 0.3;
}

/** Lets a crow live `dt` seconds more, and answers how it sits then (`c.pose`, the same object every time). */
export function live(c: Crow, dt: number): CrowPose {
  c.time += dt;
  const { time, rand } = c;

  if (c.act && (time - c.since >= c.act.seconds || time - c.cut >= CUT)) {
    if (c.act.yaw !== undefined) c.yaw = c.pose.yaw;
    const ruffled = time < c.cut && RUFFLED.includes(c.doing!) && rand() < 0.65 && !taken(c, 'shuffle');
    c.act = c.doing = null;
    if (ruffled) begin(c, 'shuffle');
    else c.next = Math.max(c.next, time + wait(rand, 1.5, 5.5, 22) * c.pace);
  }
  if (!c.act) c.cut = Infinity;
  if (dt > 0 && !c.act && time >= c.next) {
    const name = choose(c);
    if (name) begin(c, name);
    else c.next = time + between(rand, 0.3, 1);
  }

  if (time >= c.seat.until) {
    const from = reached(c.seat, time);
    c.seat = { from, to: sitDown(c), start: time, seconds: between(rand, 1.2, 2.6), until: time + between(rand, 14, 50) };
  }
  if (time >= c.gaze.until && !c.act?.head) {
    const from = reached(c.gaze, time);
    const to = look(c, from);
    const far = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), Math.abs(to[2] - from[2]));
    // Film and papers agree: 0.07 s for a small jump, 0.2 s for a big one.
    const seconds = 0.06 + 0.14 * (far / (120 * DEG));
    const alarm = time < c.alarmed ? 0.45 : 1;
    const hold = rand() < 0.22 ? between(rand, 0.12, 0.35) : wait(rand, 0.45, c.resting ? 3.2 : 1.5, 8) * alarm;
    c.gaze = { from, to, start: time, seconds, until: time + seconds + hold };
  }

  const p = c.pose;
  [p.pitch, p.reach, p.lift, p.puff] = reached(c.seat, time);
  [p.turn, p.nod, p.tilt] = reached(c.gaze, time);
  p.yaw = c.yaw;
  p.lean = p.rise = p.bill = p.left = p.right = p.fan = 0;
  p.tail = 3 * DEG;
  p.aside = overShoulder(p);

  if (c.act) {
    const kept = 1 - smooth((time - c.cut) / CUT);
    if (kept === 1) c.act.pose(p, time - c.since);
    else {
      const done = { ...p };
      c.act.pose(done, time - c.since);
      towards(p, done, kept);
    }
  }

  // Never quite still: it breathes, and keeps its balance in the wind.
  const breath = Math.sin(TAU * (c.breath * time + c.offset));
  p.puff += 0.07 * breath;
  p.pitch += 0.5 * DEG * breath + 1.6 * DEG * noise(time * 0.45, c.offset);
  p.lean += 1.8 * DEG * noise(time * 0.6, c.offset + 40);
  p.tail += 5 * DEG * noise(time * 0.7, c.offset + 80);
  p.fan = Math.max(0, p.fan + 0.16 * noise(time * 0.3, c.offset + 120));

  if (c.flat) {
    // On a wall it stands more level, and its tail lies along the top instead of going into the stones.
    p.pitch = Math.min(p.pitch, 40 * DEG);
    const rump = HIPS + p.rise + RUMP[0] * Math.cos(p.pitch) + RUMP[1] * Math.sin(p.pitch);
    p.tail = Math.max(p.tail, p.pitch - Math.asin(clamp((rump - 0.015) / TAIL, -1, 1)));
  }
  return p;
}

/** Seconds in which a frightened crow is out of what it was doing. */
const CUT = 0.15;

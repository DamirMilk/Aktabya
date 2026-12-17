import type { Shot, Vec3 } from './types.ts';

export interface CameraSample {
  position: Vec3;
  target: Vec3;
  fov: number;
  roll: number;
}

/** Anything placed along the camera's way: 0 arriving in a world, 1 leaving it. */
interface Placed {
  at: number;
}

/**
 * Smooth curve through all shots (cubic Hermite, non-uniform spacing), so the camera
 * never stops dead on a keyframe. Tangents are clamped so it does not overshoot either.
 */
function curve<T extends Placed>(shots: T[], i: number, t: number, key: (s: T) => number): number {
  const a = shots[i];
  const b = shots[i + 1];
  const slope = (k: number): number => {
    if (k <= 0 || k >= shots.length - 1) return 0;
    const before = (key(shots[k]) - key(shots[k - 1])) / (shots[k].at - shots[k - 1].at);
    const after = (key(shots[k + 1]) - key(shots[k])) / (shots[k + 1].at - shots[k].at);
    if (before * after <= 0) return 0;
    return (2 * before * after) / (before + after);
  };
  const h = b.at - a.at;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * key(a) +
    (t3 - 2 * t2 + t) * h * slope(i) +
    (-2 * t3 + 3 * t2) * key(b) +
    (t3 - t2) * h * slope(i + 1)
  );
}

/** Reads any number off the keyframes at one point of the way. Outside them the first or last one holds. */
export function sampler<T extends Placed>(shots: T[], at: number): (key: (s: T) => number) => number {
  const last = shots.length - 1;
  let i = 0;
  while (i < last - 1 && at >= shots[i + 1].at) i++;

  return (key) => {
    if (last === 0 || at <= shots[0].at) return key(shots[0]);
    if (at >= shots[last].at) return key(shots[last]);
    return curve(shots, i, (at - shots[i].at) / (shots[i + 1].at - shots[i].at), key);
  };
}

export function sampleCamera(shots: Shot[], at: number): CameraSample {
  const pick = sampler(shots, at);
  const vec = (key: (s: Shot) => Vec3): Vec3 => [
    pick((s) => key(s)[0]),
    pick((s) => key(s)[1]),
    pick((s) => key(s)[2]),
  ];
  return {
    position: vec((s) => s.position),
    target: vec((s) => s.target),
    fov: pick((s) => s.fov ?? 55),
    roll: pick((s) => s.roll ?? 0),
  };
}

/** Turning the camera by one radian counts as much as moving it this many metres. */
const TURN = 40;

/**
 * The way from one `at` to another at an even pace: give it how much of the time has passed (0 to 1)
 * and it says where the camera should be. Turning counts as moving, so it never whips round either.
 */
export function steady(shots: Shot[], from: number, to: number, steps = 200): (t: number) => number {
  const total = [0];
  let before: { position: Vec3; ahead: Vec3 } | null = null;
  for (let i = 0; i <= steps; i++) {
    const { position, target } = sampleCamera(shots, from + ((to - from) * i) / steps);
    const way = target.map((v, k) => v - position[k]);
    const length = Math.hypot(...way) || 1;
    const ahead = way.map((v) => v / length) as Vec3;
    if (before) {
      const moved = Math.hypot(...position.map((v, k) => v - before!.position[k]));
      const turned = Math.hypot(...ahead.map((v, k) => v - before!.ahead[k]));
      total.push(total[i - 1] + moved + turned * TURN);
    }
    before = { position, ahead };
  }
  return (t) => {
    const goal = Math.min(1, Math.max(0, t)) * total[steps];
    let i = 1;
    while (i < steps && total[i] < goal) i++;
    const part = total[i] > total[i - 1] ? (goal - total[i - 1]) / (total[i] - total[i - 1]) : 1;
    return from + ((to - from) * (i - 1 + part)) / steps;
  };
}

/** Mistakes that would otherwise show up as a black screen. */
export function checkShots(slug: string, shots: Shot[]): void {
  if (shots.length === 0) throw new Error(`Release "${slug}" has no camera shots.`);
  shots.forEach((s, i) => {
    if (i > 0 && s.at <= shots[i - 1].at) {
      throw new Error(`Release "${slug}": camera shot ${i + 1} has at=${s.at}, it must be higher than the shot before it.`);
    }
  });
}

/** How long the camera takes, at the end of a song, to turn and travel to the next song's stop, by default. */
export const TRAVEL_SECONDS = 18;

/** Metres a second on the way to the next stop: a calm drone's pace. */
export const TRAVEL_SPEED = 12;

/** Seconds for a way of `metres`, at TRAVEL_SPEED, between 8 and 30. */
export const travelSeconds = (metres: number) => Math.min(30, Math.max(8, metres / TRAVEL_SPEED));

/** Metres the camera moves between two `at`s. */
export function wayLength(shots: Shot[], from: number, to: number, steps = 120): number {
  let length = 0;
  let before = sampleCamera(shots, from).position;
  for (let i = 1; i <= steps; i++) {
    const p = sampleCamera(shots, from + ((to - from) * i) / steps).position;
    length += Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]);
    before = p;
  }
  return length;
}

/**
 * While a song plays the camera stays on its subject, and only near the end sets off for the next
 * stop, arriving as the song ends. After `elapsed` of `duration` seconds: `stay` is how far through
 * the stay it is (0 to 1, the stop's slow creep), `go` how far along the way to the next stop (0 to
 * 1, eased in and out). The way takes the last `travel` seconds, at most a third of the song.
 */
export function stayThenGo(elapsed: number, duration: number, travel = TRAVEL_SECONDS): { stay: number; go: number } {
  if (duration <= 0) return { stay: 1, go: 1 };
  const way = Math.min(travel, duration / 3);
  const stay = duration - way;
  if (elapsed < stay) return { stay: Math.max(elapsed, 0) / stay, go: 0 };
  return { stay: 1, go: eased(elapsed - stay, way, Math.min(4, way / 3)) };
}

/**
 * How far along its glide a song is, 0 to 1, after `elapsed` of `duration` seconds: speeding up over
 * the first `ease` seconds and slowing down over the last, steady in between. So the camera sets off
 * and arrives gently instead of starting and stopping dead. At most a quarter of the song each way.
 */
export function eased(elapsed: number, duration: number, ease = 4): number {
  if (duration <= 0) return 1;
  const a = Math.min(ease, duration / 4);
  const t = Math.min(Math.max(elapsed, 0), duration);
  const area = duration - a; // A trapezoid of speed: ramps of `a` at both ends.
  if (t < a) return (t * t) / (2 * a) / area;
  if (t > duration - a) return 1 - ((duration - t) * (duration - t)) / (2 * a) / area;
  return (t - a / 2) / area;
}

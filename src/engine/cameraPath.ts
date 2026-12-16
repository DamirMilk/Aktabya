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

/** Mistakes that would otherwise show up as a black screen. */
export function checkShots(slug: string, shots: Shot[]): void {
  if (shots.length === 0) throw new Error(`Release "${slug}" has no camera shots.`);
  shots.forEach((s, i) => {
    if (i > 0 && s.at <= shots[i - 1].at) {
      throw new Error(`Release "${slug}": camera shot ${i + 1} has at=${s.at}, it must be higher than the shot before it.`);
    }
  });
}

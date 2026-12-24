import { noise, random, smoothstep } from './noise';

/**
 * How the water of a lake or river runs, worked out once when it is built. No Three.js, so it can be tested.
 * The current bends round everything that stands in it and leaves an eddy behind it; foam is whipped up where
 * it hits something or runs over shallows, drifts off with the current, and gathers where the water turns.
 */

/** Something standing in the water: a rock, a pier, a stretch of a log. */
export interface Obstacle {
  x: number;
  z: number;
  /** How wide it is at the surface, from its middle. */
  r: number;
  /** Foam made all over it, 0 to 1, without holding the water up: the foot of a fall, a weir. */
  churn?: number;
  /** Less foam than a rock in a current makes, 0 to 1. */
  foam?: number;
  /** Its true outline at the surface, as loose lines [x, z, x, z]; without one it is round. */
  outline?: number[][];
}

/** Metres from an obstacle's edge, below 0 inside it. */
export function edgeOf({ x, z, r, outline }: Obstacle, px: number, pz: number): number {
  if (!outline) return Math.hypot(px - x, pz - z) - r;
  let near = Infinity;
  let inside = false;
  for (const [ax, az, bx, bz] of outline) {
    const [ux, uz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((px - ax) * ux + (pz - az) * uz) / (ux * ux + uz * uz + 1e-9)));
    near = Math.min(near, Math.hypot(px - ax - ux * t, pz - az - uz * t));
    if (az > pz !== bz > pz && px < ax + ((pz - az) / uz) * ux) inside = !inside;
  }
  return inside ? -near : near;
}

/** Which way the water runs at a point, metres per second. */
export type Flow = (x: number, z: number) => [x: number, z: number];

export interface CurrentInput {
  /** The corner with the lowest x and z, and how far it goes. */
  from: [x: number, z: number];
  size: [width: number, depth: number];
  /** Metres between two points of the result. */
  step: number;
  depth: (x: number, z: number) => number;
  flow?: Flow;
  obstacles?: Obstacle[];
}

export interface Current {
  /** For every point: the current's x and z, foam 0 to 1, and how deep the water is (at most 8 m; less close to what stands in it, as at a shore). */
  data: Float32Array;
  width: number;
  height: number;
}

/** How long foam lasts, and how far back it is followed, seconds. */
const LASTS = 6;
const TICK = 0.4;
const TICKS = 36;
const WAYS = 3;

export function* current({ from, size, step, depth, flow, obstacles = [] }: CurrentInput): Generator<void, Current> {
  const width = Math.round(size[0] / step);
  const height = Math.round(size[1] / step);
  const data = new Float32Array(width * height * 4);
  const source = new Float32Array(width * height);
  const at = (i: number, k: number): [number, number] => [from[0] + (i + 0.5) * step, from[1] + (k + 0.5) * step];

  for (let k = 0; k < height; k++) {
    for (let i = 0; i < width; i++) data[(k * width + i) * 4 + 3] = Math.min(8, depth(...at(i, k)));
    if (k % 8 === 0) yield;
  }

  for (let k = 0; flow && k < height; k++) {
    for (let i = 0; i < width; i++) {
      const n = k * width + i;
      const deep = data[n * 4 + 3];
      if (deep < -0.3) continue;
      const [x, z] = at(i, k);
      const [u, w] = flow(x, z);
      const speed = Math.hypot(u, w);
      if (speed < 1e-3) continue;
      // Slower over the shallows, still at the very edge, and never quite straight.
      const slow = 0.12 + 0.88 * smoothstep(0, 0.9, deep);
      const swing = noise(x * 0.23, z * 0.23) * 0.22 + noise(x * 0.07 + 9, z * 0.07) * 0.18;
      data[n * 4] = (u - w * swing) * slow;
      data[n * 4 + 1] = (w + u * swing) * slow;
      if (deep < 0) continue;
      // The water a metre upstream: where it was deeper, the bed rises and the water breaks over it.
      const reach = 1.2 / step / speed;
      const ui = Math.min(width - 1, Math.max(0, Math.round(i - u * reach)));
      const uk = Math.min(height - 1, Math.max(0, Math.round(k - w * reach)));
      const rise = Math.max(0, data[(uk * width + ui) * 4 + 3] - deep);
      // A bank in the current's way: the ground rises towards where the water is going. Looked for a little wider than a point.
      const wet = (di: number, dk: number) => data[(Math.min(height - 1, Math.max(0, k + dk)) * width + Math.min(width - 1, Math.max(0, i + di))) * 4 + 3];
      const [gx, gz] = [wet(-2, 0) - wet(2, 0), wet(0, -2) - wet(0, 2)];
      const facing = (gx * u + gz * w) / (Math.hypot(gx, gz) * speed + 1e-6);
      const blocked = smoothstep(0.08, 0.5, facing) * smoothstep(0.85, 0.2, deep);
      const patch = smoothstep(-0.25, 0.5, noise(x * 0.16 + 3, z * 0.16));
      source[n] = speed * (1.15 * blocked + 0.15 * smoothstep(0.1, 0.7, rise) * smoothstep(1.1, 0.25, deep) + 0.1 * patch * smoothstep(0.4, 0.05, deep));
    }
    if (k % 8 === 0) yield;
  }

  for (const obstacle of obstacles) {
    const { x, z, r, churn, foam: much = 1 } = obstacle;
    const [fu, fw] = flow?.(x, z) ?? [0, 0];
    const speed = Math.hypot(fu, fw);
    const [du, dw] = speed > 1e-3 ? [fu / speed, fw / speed] : [0, 1];
    const reach = churn ? r + 1 : r * 9 + 1;
    const [i0, i1] = [x - reach, x + reach].map((v) => Math.min(width, Math.max(0, Math.round((v - from[0]) / step))));
    const [k0, k1] = [z - reach, z + reach].map((v) => Math.min(height, Math.max(0, Math.round((v - from[1]) / step))));
    for (let k = k0; k < k1; k++) {
      for (let i = i0; i < i1; i++) {
        const n = k * width + i;
        if (data[n * 4 + 3] < -0.3) continue;
        const [px, pz] = at(i, k);
        const [ox, oz] = [px - x, pz - z];
        const d = Math.hypot(ox, oz);
        if (churn) {
          source[n] = Math.max(source[n], churn * smoothstep(r + 0.5, r * 0.5, d));
          continue;
        }
        // Along the current and across it, in widths of the obstacle.
        const a = (ox * du + oz * dw) / r;
        const b = (oz * du - ox * dw) / r;
        const far = d / r;
        const edge = edgeOf(obstacle, px, pz);
        if (edge < -0.1) {
          data[n * 4] = data[n * 4 + 1] = 0;
          continue;
        }
        let along = data[n * 4] * du + data[n * 4 + 1] * dw;
        let across = data[n * 4 + 1] * du - data[n * 4] * dw;
        // Parting before it and faster past its sides, as an ideal current round a cylinder.
        const f4 = Math.max(1, far) ** 4;
        const here = Math.max(0.15 * speed, along);
        along -= (here * (a * a - b * b)) / f4;
        across -= (2 * here * a * b) / f4;
        if (a > 0) {
          // Behind it the water stands, or runs back a little, and is drawn in from both sides: an eddy.
          const shadow = Math.exp(-b * b * 0.9) * Math.exp(-a / 4.5);
          along *= 1 - 1.75 * shadow;
          across -= here * 0.55 * b * Math.exp(-b * b * 0.7) * Math.exp(-((a - 2.6) ** 2) / 2);
        }
        data[n * 4] = along * du - across * dw;
        data[n * 4 + 1] = along * dw + across * du;
        // Whipped up against its front, and torn off at its sides.
        const rim = much * Math.exp(-((edge / 0.45) ** 2));
        source[n] = Math.max(source[n], speed * rim * (0.35 + 0.65 * smoothstep(0.5, -0.4, a / far)) * Math.min(1, 0.4 + r * 0.7));
        // What the eddy has caught turns round there and leaves it bit by bit.
        if (a > 0) source[n] = Math.max(source[n], speed * 0.42 * much * Math.min(1, r) * Math.exp(-(((Math.abs(b) - 0.55) / 0.55) ** 2)) * smoothstep(0.6, 1.2, a) * Math.exp(-a / 2.6));
      }
    }
    yield;
  }

  // Close to something solid the water is as good as shallow: waves run up to it and break, as on a shore.
  for (const obstacle of obstacles) {
    if (obstacle.churn) continue;
    const reach = obstacle.r * 1.6 + 2.5;
    const [i0, i1] = [obstacle.x - reach, obstacle.x + reach].map((v) => Math.min(width, Math.max(0, Math.round((v - from[0]) / step))));
    const [k0, k1] = [obstacle.z - reach, obstacle.z + reach].map((v) => Math.min(height, Math.max(0, Math.round((v - from[1]) / step))));
    for (let k = k0; k < k1; k++) {
      for (let i = i0; i < i1; i++) {
        const n = (k * width + i) * 4 + 3;
        data[n] = Math.min(data[n], Math.max(-0.6, (edgeOf(obstacle, ...at(i, k)) * 0.7) / (obstacle.foam ?? 1)));
      }
    }
    yield;
  }

  // Foam at a point is what was made along the way the water took to get there, less the older it is. The water
  // tosses about on its way, so a few ways are tried and what they brought is averaged.
  const rand = random(9);
  const foam = new Float32Array(width * height);
  let work = 0;
  for (let n = 0; n < foam.length; n++) {
    if (data[n * 4 + 3] < -0.1) continue;
    let sum = 0;
    for (let way = 0; way < WAYS; way++) {
      let i = n % width;
      let k = Math.floor(n / width);
      for (let t = 0; t < TICKS; t++) {
        const m = Math.round(k) * width + Math.round(i);
        sum += source[m] * Math.exp((-t * TICK) / LASTS) * TICK;
        const [u, w] = [data[m * 4], data[m * 4 + 1]];
        const speed = Math.abs(u) + Math.abs(w);
        // Still water, with nothing behind it.
        if (speed < 0.01) {
          sum += source[m] * 1.5;
          break;
        }
        const toss = (rand() - 0.5) * 0.9;
        i -= ((u - w * toss) * TICK) / step;
        k -= ((w + u * toss) * TICK) / step;
        if (i < 0 || k < 0 || i > width - 1 || k > height - 1) break;
      }
    }
    foam[n] = 1 - Math.exp((-sum / WAYS) * 2.6);
    if (++work % 150 === 0) yield;
  }
  // Smoothed over its neighbours, for the few ways that were tried.
  for (let k = 1; k < height - 1; k++) {
    for (let i = 1; i < width - 1; i++) {
      const n = k * width + i;
      data[n * 4 + 2] = foam[n] * 0.4 + (foam[n - 1] + foam[n + 1] + foam[n - width] + foam[n + width]) * 0.15;
    }
    if (k % 100 === 0) yield;
  }
  // On land and in rocks the foam goes on for two points: the picture is read between its points, and would thin out at the edge.
  for (let pass = 0; pass < 2; pass++) {
    const last = Float32Array.from({ length: foam.length }, (_, n) => data[n * 4 + 2]);
    for (let k = 1; k < height - 1; k++) {
      for (let i = 1; i < width - 1; i++) {
        const n = k * width + i;
        if (data[n * 4 + 3] < 0.05) data[n * 4 + 2] = Math.max(last[n], last[n - 1], last[n + 1], last[n - width], last[n + width]);
      }
      if (k % 100 === 0) yield;
    }
  }
  return { data, width, height };
}

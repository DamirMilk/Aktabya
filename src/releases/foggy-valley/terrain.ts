// The ground of the whole album, as one height function. No Three.js and no DOM, so the camera test can use it.
import { fbm, noise, ridge, smoothstep } from '../../kit/noise';
import { PADS } from './places';

/**
 * The river runs north (towards -z) from the first stop to the sheep meadow at z -900. There the
 * trail leaves it, climbs a side valley to the east (+x), passes a ledge, goes up beside a waterfall
 * to a mountain lake, and follows a ridge to the last peak, above the fog. Metres everywhere.
 */

/** Middle of the river. North of the meadow it bends away to the west, into the fog. */
export const river = (z: number) =>
  Math.sin(z * 0.018) * 13 + Math.sin(z * 0.041 + 1) * 4 - 0.0009 * Math.pow(Math.max(0, -880 - z), 2);

export const RIVER_LEVEL = -0.5;

/** Where the weir at the mill holds the river back. */
export const WEIR = -600;

/** The river's surface: higher above the weir. */
export const riverLevel = (z: number) => (z < WEIR ? RIVER_LEVEL + 0.7 : RIVER_LEVEL);

/** The mountain lake. */
export const TARN = { x: 1085, z: -1665, level: 258, radius: 78 };

/** The island in it, with its one tree. */
export const ISLAND = { x: 1052, z: -1668, radius: 10, top: 2.2 };

/** Where the river valley hands over to the mountain. */
const HANDOVER = [-760, -960] as const;

/** How high the waterfall is. Its cliff crosses the trail where `above` goes from 0 to 1. */
const FALL = 76;

interface Place {
  x: number;
  z: number;
  /** Height of the trail, without the waterfall's step. */
  floor: number;
  /** Half the width of the level ground. */
  wide: number;
  /** The slope on each side, seen walking up: 1 is the river valley's wall, 2 a cliff, below 0 drops away. */
  left: number;
  right: number;
  above?: 1;
}

const TRAIL: Place[] = [
  { x: 0, z: -700, floor: 1.5, wide: 34, left: 1, right: 1 },
  { x: 0, z: -800, floor: 2.2, wide: 58, left: 1, right: 1 },
  { x: 5, z: -900, floor: 3, wide: 66, left: 1, right: 0.9 }, // The sheep meadow.
  { x: 60, z: -990, floor: 10, wide: 44, left: 0.9, right: 0.9 },
  { x: 150, z: -1042, floor: 30, wide: 26, left: 0.8, right: 0.8 },
  { x: 250, z: -1085, floor: 56, wide: 18, left: 0.7, right: 0.6 }, // Into the woods.
  { x: 370, z: -1160, floor: 90, wide: 18, left: 0.7, right: 0.5 },
  { x: 480, z: -1232, floor: 116, wide: 36, left: 0.7, right: 0.35 }, // The woodcutter's clearing.
  { x: 600, z: -1268, floor: 140, wide: 14, left: 1.1, right: -0.5 },
  { x: 710, z: -1268, floor: 156, wide: 13, left: 1.7, right: -1.6 }, // The chapel's ledge.
  { x: 805, z: -1312, floor: 163, wide: 11, left: 1.8, right: -0.6 },
  { x: 880, z: -1400, floor: 165, wide: 10, left: 2.4, right: 2.2 },
  { x: 925, z: -1480, floor: 166, wide: 13, left: 3, right: 3 }, // The pool under the waterfall.
  { x: 958, z: -1540, floor: 171, wide: 11, left: 2, right: 2, above: 1 },
  { x: 1010, z: -1600, floor: 180, wide: 24, left: 1, right: 1, above: 1 },
  { x: TARN.x, z: TARN.z, floor: 183, wide: 74, left: 0.9, right: 0.9, above: 1 }, // The tarn.
  { x: 1175, z: -1748, floor: 189, wide: 34, left: 0.5, right: 0.2, above: 1 },
  { x: 1262, z: -1812, floor: 226, wide: 9, left: -0.4, right: -0.7, above: 1 },
  { x: 1355, z: -1862, floor: 258, wide: 5, left: -1.2, right: -1.2, above: 1 }, // The ridge of cairns.
  { x: 1460, z: -1915, floor: 276, wide: 5, left: -1.3, right: -1.3, above: 1 },
  { x: 1570, z: -1965, floor: 300, wide: 4, left: -1.4, right: -1.4, above: 1 },
  { x: 1650, z: -2005, floor: 322, wide: 5, left: -1.5, right: -1.5, above: 1 }, // The last peak.
  { x: 1740, z: -2050, floor: 262, wide: 5, left: -1.2, right: -1.2, above: 1 },
  { x: 1880, z: -2120, floor: 170, wide: 8, left: -0.8, right: -0.8, above: 1 },
  { x: 2100, z: -2230, floor: 120, wide: 10, left: -0.5, right: -0.5, above: 1 },
];

/** The main valley, going on north without us. */
const BEYOND: Place[] = [
  { x: -60, z: -1060, floor: 1, wide: 46, left: 1, right: 1 },
  { x: -160, z: -1300, floor: 1, wide: 40, left: 1, right: 1 },
  { x: -420, z: -1640, floor: 1, wide: 40, left: 1, right: 1 },
];

/** Dark peaks that stick out of the clouds around the last stop. */
const PEAKS = [
  { x: 2010, z: -2560, top: 520, steep: 1.15 },
  { x: 2330, z: -2290, top: 455, steep: 1 },
  { x: 1560, z: -2530, top: 560, steep: 1.2 },
  { x: 2240, z: -1900, top: 500, steep: 1.1 },
  { x: 2560, z: -2620, top: 610, steep: 1.1 },
];

/** Points every few metres along a trail, with the direction it goes in. */
function walk(places: Place[]) {
  const out: (Required<Omit<Place, 'above'>> & { above: number; dx: number; dz: number })[] = [];
  const at = (i: number) => places[Math.min(places.length - 1, Math.max(0, i))];
  for (let i = 0; i < places.length - 1; i++) {
    const [p, a, b, n] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 14);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const curve = (k: 'x' | 'z') => {
        const m = (b[k] - p[k]) / 2;
        const q = (n[k] - a[k]) / 2;
        const t2 = t * t;
        const t3 = t2 * t;
        return [
          (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * q,
          (6 * t2 - 6 * t) * a[k] + (3 * t2 - 4 * t + 1) * m + (6 * t - 6 * t2) * b[k] + (3 * t2 - 2 * t) * q,
        ];
      };
      const mix = (k: 'floor' | 'wide' | 'left' | 'right') => a[k] + (b[k] - a[k]) * t;
      const [x, vx] = curve('x');
      const [z, vz] = curve('z');
      const length = Math.hypot(vx, vz);
      const above = (a.above ?? 0) + ((b.above ?? 0) - (a.above ?? 0)) * t;
      out.push({ x, z, dx: vx / length, dz: vz / length, floor: mix('floor'), wide: mix('wide'), left: mix('left'), right: mix('right'), above });
    }
  }
  return out;
}

const STEPS = [...walk(TRAIL), ...walk(BEYOND)];
const distance = new Float64Array(STEPS.length);

/** How much higher (or lower) the ground is `e` metres beyond the level part. */
function slope(e: number, gain: number): number {
  if (e <= 0) return 0;
  if (gain < 0) return gain * 170 * (1 - Math.exp(-(e * e) / (e + 8) / 150));
  const up = Math.pow(e / 62, 1.45) * 44 * gain;
  return up < 120 ? up : 120 + 160 * (1 - Math.exp(-(up - 120) / 160)); // Mountains, not walls to the sky.
}

/** Every point of the trail pulls the ground towards its own cross-section, the nearest ones hardest. */
function mountain(x: number, z: number): number {
  let nearest = Infinity;
  for (let i = 0; i < STEPS.length; i++) {
    const ox = x - STEPS[i].x;
    const oz = z - STEPS[i].z;
    nearest = Math.min(nearest, (distance[i] = ox * ox + oz * oz + 700));
  }
  // Points much further away than the nearest one hardly count. Leaving them out saves most of the
  // work; their weight reaches zero right where they drop out, so the ground has no step there.
  const limit = nearest * 4.5;
  const least = 1 / (limit * limit * limit);

  let sum = 0;
  let high = 0;
  let above = 0;
  let off = 0;
  for (let i = 0; i < STEPS.length; i++) {
    const d = distance[i];
    if (d >= limit) continue;
    const p = STEPS[i];
    const ox = x - p.x;
    const oz = z - p.z;
    const w = 1 / (d * d * d) - least;
    const side = ox * -p.dz + oz * p.dx; // Positive on the right, walking up.
    const e = Math.abs(side) - p.wide;
    sum += w;
    high += w * (p.floor + slope(e, side > 0 ? p.right : p.left));
    above += w * p.above;
    off += w * Math.max(0, e);
  }
  off /= sum;
  // The waterfall's cliff is a clean step, a little ragged along its edge.
  const edge = above / sum + noise(x * 0.06, z * 0.06) * 0.05 * Math.exp(-off / 30);
  const step = FALL * smoothstep(0.43, 0.56, edge);
  const bumps = fbm(x * 0.022, z * 0.022) * Math.min(30, off * 0.4) + fbm(x * 0.11, z * 0.11, 3) * (0.9 + Math.min(1.6, off * 0.05));
  // Bare rock along the ridge. Only ever cut away, so it cannot grow into the camera's way.
  const bare = smoothstep(1215, 1300, x) * (1 - smoothstep(60, 160, off));
  const crags = bare > 0 ? bare * (ridge(x * 0.045, z * 0.045, 4) * 17 + ridge(x * 0.16, z * 0.16, 3) * 3.5) * smoothstep(-6, 10, off + noise(x * 0.09, z * 0.09) * 6) : 0;
  return high / sum + step + bumps - crags;
}

function riverValley(x: number, z: number): number {
  const away = Math.abs(x - river(z));
  const wide = 13 + 53 * smoothstep(-640, -860, z);
  const wall = slope(away - wide, 1);
  const bumps = fbm(x * 0.022, z * 0.022) * Math.min(26, Math.max(0, away - (wide - 13)) * 0.32) + fbm(x * 0.11, z * 0.11, 3) * 1.1;
  return 1 + 1.2 * smoothstep(-640, -800, z) + wall + bumps;
}

/**
 * How much of the river's depth is cut away at this distance from its middle, 1 to 0. A bank the water has
 * eaten into: a shelf just under the surface, then a step of about a metre. Here and there a flat bar of gravel.
 */
function bank(away: number, x: number, z: number): number {
  const ragged = away + noise(x * 0.11, z * 0.11) * 1.1 + noise(x * 0.31 + 7, z * 0.31) * 0.45;
  const side = x > river(z) ? 40 : 0;
  const bar = smoothstep(0.05, 0.4, noise(z * 0.024 + side, 3.5));
  const cut = 1 - 0.38 * smoothstep(5, 9.6, ragged) - 0.54 * smoothstep(10, 12, ragged) - 0.08 * smoothstep(12, 15, ragged);
  const gentle = 1 - smoothstep(6, 15, away);
  return (cut + (gentle - cut) * bar) * (1 - smoothstep(15, 17, away));
}

export function height(x: number, z: number): number {
  const t = smoothstep(HANDOVER[0], HANDOVER[1], z);
  let y = 0;
  if (t < 1) y += (1 - t) * riverValley(x, z);
  if (t > 0) y += t * mountain(x, z);

  // No puddles in the meadow: low ground stays just above the river.
  if (z < -640) y = Math.max(y, 0.4 + y * 0.15);

  // The river's bed, cut into whatever is there.
  const away = Math.abs(x - river(z));
  if (away < 17 && z > -1700) y -= bank(away, x, z) * (t > 0 ? Math.max(3.4, y + 2.4) * t + 3.4 * (1 - t) : 3.4);

  // The lake's basin.
  const shore = Math.hypot(x - TARN.x, (z - TARN.z) * 1.15) / TARN.radius + noise(x * 0.03, z * 0.03) * 0.12;
  if (shore < 1.25) y += (TARN.level + (shore - 1) * 14 - y) * (1 - smoothstep(0.95, 1.25, shore));

  // The island: a low hump of rock and turf.
  const off = Math.hypot(x - ISLAND.x, z - ISLAND.z) / ISLAND.radius + noise(x * 0.2, z * 0.2) * 0.15;
  if (off < 1.6) y = Math.max(y, TARN.level + ISLAND.top - Math.pow(off, 2) * (ISLAND.top + 1.2));

  // Level ground under the buildings.
  for (const { of, half, level, margin } of PADS) {
    const dx = x - of.position[0];
    const dz = z - of.position[2];
    const c = Math.cos(of.turn);
    const s = Math.sin(of.turn);
    const u = Math.abs(dx * c - dz * s) - half[0] * Math.abs(of.scale[0]);
    const v = Math.abs(dx * s + dz * c) - half[1] * Math.abs(of.scale[2]);
    const out = Math.hypot(Math.max(u, 0), Math.max(v, 0));
    if (out < margin) y += (level - y) * (1 - smoothstep(0, margin, out));
  }

  for (const p of PEAKS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < 520) y = Math.max(y, p.top - Math.pow(d, 1.04) * p.steep + fbm(x * 0.016, z * 0.016) * 90 * smoothstep(0, 60, d));
  }
  return y;
}

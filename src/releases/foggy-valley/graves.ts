// Where everything in the graveyard (stop 6) lies: the trodden way, the graves, the mud heaped over them.
// Plain numbers, no Three.js, so the scene and the tests read the same ones.
import { drawnGround } from '../../kit/chunk';
import { fbm, random, smoothstep } from '../../kit/noise';
import { GATE, GRAVEYARD_WALLS } from './herd';
import { height } from './terrain';

type Point = [x: number, z: number];

/** The inside: the ring of walls, closed across the gate. */
const RING = GRAVEYARD_WALLS[0];

/** The graves lie along the way we look over the wall, so their markers face us. Radians around the vertical. */
export const FACING = 0.62;

/** The one grave still open, in the middle of the song's view. */
export const OPEN = { x: 60, z: -966, turn: FACING + 0.05, half: [1.2, 0.6] as const };

/** The old stone just inside the gate, leaning over its kerb. */
export const FIRST = { x: 52.4, z: -950.9, turn: 0.5 };

/** Trodden through the meadow to the gate, past the first stone to the open grave, and on to the far corner. */
const WAY: Point[] = [[30, -917], [35.5, -927], [38.2, -936.5], [41.4, -942.4], GATE, [48.2, -951.8], [53.6, -957.8], [57.2, -962.6], [64, -970.5], [75, -981]];

function toLine([ax, az]: Point, [bx, bz]: Point, x: number, z: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Metres to the middle of the trodden way. */
export function toWay(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < WAY.length - 1; i++) best = Math.min(best, toLine(WAY[i], WAY[i + 1], x, z));
  return best;
}

/** Metres to the graveyard's walls: positive inside, negative outside. */
export function inside(x: number, z: number): number {
  let best = Infinity;
  let within = false;
  for (let i = 0; i < RING.length; i++) {
    const a = RING[i];
    const b = RING[(i + 1) % RING.length];
    best = Math.min(best, toLine(a, b, x, z));
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) within = !within;
  }
  return within ? best : -best;
}

/** Along the grave from its middle (the marker stands at the far end) and across it. */
export function onGrave(g: { x: number; z: number; turn: number }, x: number, z: number): [along: number, across: number] {
  const [dx, dz] = [x - g.x, z - g.z];
  const [c, s] = [Math.cos(g.turn), Math.sin(g.turn)];
  return [dx * c - dz * s, dx * s + dz * c];
}

/** The other way round: a point on the map from one on the grave. */
export function fromGrave(g: { x: number; z: number; turn: number }, along: number, across: number): Point {
  const [c, s] = [Math.cos(g.turn), Math.sin(g.turn)];
  return [g.x + along * c + across * s, g.z - along * s + across * c];
}

export interface Grave {
  x: number;
  z: number;
  turn: number;
  /** Metres the earth is heaped up; below 0 it has sunk in. */
  heap: number;
  /** Dug lately: bare earth, always under a cross. */
  fresh: boolean;
  marker: 'cross' | 'broken cross' | 'round' | 'pointed' | 'broken stone';
  /** Four long stones laid round it. */
  kerb: boolean;
  size: number;
  /** The marker's lean, radians: over its own face, and to the side. */
  lean: [number, number];
}

/** Metres between a grave's middle and the walls' line. */
export const GRAVE_CLEAR = 2;

/** Uneven rows; about a third still fresh. `toCamera`: metres to the camera's way, from corridor.ts. */
export function graves(toCamera: (x: number, z: number) => number): Grave[] {
  const rand = random(66);
  const out: Grave[] = [
    { ...FIRST, heap: 0.1, fresh: false, marker: 'round', kerb: true, size: 1.5, lean: [-0.17, 0.13] },
  ];
  for (let row = -8; row <= 8; row++) {
    for (let place = -13; place <= 13; place++) {
      const [x, z] = fromGrave({ x: 66, z: -966, turn: FACING }, row * 4.1 + (rand() - 0.5) * 0.9, place * 2.35 + (rand() - 0.5) * 0.5);
      // All drawn every time, used or not, so one rule changing does not move every other grave.
      const [here, age, kind, turn, big, tip, side, laid] = [rand(), rand(), rand(), rand(), rand(), rand(), rand(), rand()];
      if (here > 0.6 || inside(x, z) < GRAVE_CLEAR || toWay(x, z) < 1.5 || toCamera(x, z) < 2.5) continue;
      if (Math.hypot(x - OPEN.x, z - OPEN.z) < 3.6 || Math.hypot(x - FIRST.x, z - FIRST.z) < 4) continue;
      const fresh = age < 0.35;
      out.push({
        x,
        z,
        turn: FACING + (turn - 0.5) * 0.22,
        heap: fresh ? 0.36 + big * 0.16 : age > 0.8 ? -0.1 : 0.1 + big * 0.08,
        fresh,
        marker: fresh || kind < 0.42 ? (kind > 0.34 && !fresh ? 'broken cross' : 'cross') : kind < 0.68 ? 'round' : kind < 0.86 ? 'pointed' : 'broken stone',
        kerb: !fresh && kind >= 0.42 && laid < 0.45,
        size: 0.95 + big * 0.4,
        // Old ones have sunk to one side, some far.
        lean: [(tip - 0.5) * (fresh ? 0.12 : 0.34), (side - 0.5) * (fresh ? 0.16 : 0.42)],
      });
    }
  }
  return out;
}

/** The ground under the mud, as it is drawn. */
export const ground = drawnGround(height);

/** The heap dug out of the open grave, on its right. */
export const DUG = { along: 0.1, across: 1.95, long: 1.7, wide: 1.05, high: 0.85 };

/** How bare the ground is, 1 inside the walls and on the way to the gate, 0 out in the grass. */
export function bare(x: number, z: number): number {
  const within = smoothstep(-0.35, 0.15, inside(x, z));
  if (within === 1 || z < -950) return within;
  // Wide in front of the gate, where everybody stands; narrower through the grass, and lost in it further off.
  const wide = 0.9 + 2.2 * smoothstep(9, 1, Math.hypot(x - GATE[0], z - GATE[1])) - 0.5 * smoothstep(-930, -919, z);
  return Math.max(within, 1 - smoothstep(wide * 0.35, wide, toWay(x, z) + fbm(x * 0.7, z * 0.7, 3) * 1.3));
}

/** Metres of mud on the ground at a point, and how freshly dug it is there (0 to 1). */
export function mudAt(x: number, z: number, near: Grave[]): { lift: number; dug: number } {
  const lumps = fbm(x * 1.15, z * 1.15, 3);
  const clods = fbm(x * 3.6 + 9, z * 3.6, 2);
  const way = 1 - smoothstep(0.35, 1.3, toWay(x, z) + lumps * 0.5);
  let lift = 0.1 + lumps * 0.13 + clods * 0.05 * (1 - way) - way * 0.07;
  let dug = 0;
  for (const g of near) {
    const [along, across] = onGrave(g, x, z);
    const r = Math.hypot(along / 1.45, across / 0.88) + lumps * 0.22;
    if (r >= 1) continue;
    const up = smoothstep(1, 0.4, r);
    lift += g.heap * up * (1 + (g.fresh ? clods * 0.9 : 0));
    if (g.fresh) dug = Math.max(dug, smoothstep(1, 0.7, r));
  }
  const [along, across] = onGrave(OPEN, x, z);
  const out = Math.hypot(Math.max(0, Math.abs(along) - OPEN.half[0]), Math.max(0, Math.abs(across) - OPEN.half[1]));
  // Trodden earth all round the pit, and the heap beside it.
  const rim = 1 - smoothstep(0.1, 1.1, out + lumps * 0.4);
  const heap = smoothstep(1, 0.1, Math.hypot((along - DUG.along) / DUG.long, (across - DUG.across) / DUG.wide) + lumps * 0.25);
  lift += rim * 0.14 * (1 + clods) + heap * DUG.high * (1 + clods * 0.5) * smoothstep(0, 0.35, out);
  dug = Math.max(dug, rim * 0.8, smoothstep(0, 0.3, heap));
  // Nothing in the pit itself: OpenGrave.tsx lies over it.
  return { lift: out === 0 ? 0 : Math.max(0.02, lift), dug };
}

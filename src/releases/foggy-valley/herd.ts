// Where the sheep of the meadow (stop 5) stand, and the walls between them. Plain numbers, no
// Three.js, so the scene and the tests read the same ones.
import { random } from '../../kit/noise';
import { HUT, SHEEP_LIFT, SHEEP_SCALE, STILL_LIFT } from './places';
import { height, river } from './terrain';

type Vec3 = [number, number, number];

/** Drystone walls, each a line of points on the map. */
export const WALLS: [number, number][][] = [
  [[24, -846], [40, -852], [58, -850], [78, -858]],
  [[40, -852], [44, -880], [40, -910]],
  [[-30, -870], [-46, -900], [-50, -940]],
];

/** The graveyard's corner towards the meadow, open: the way in. */
export const GATE: [number, number] = [44.6, -945.9];

/**
 * The walls round the graveyard (stop 6, zones/Graveyard.tsx): from one side of the gate all the way round
 * to the other, then the one that goes on from the meadow's wall and keeps the sheep out.
 */
export const GRAVEYARD_WALLS: [number, number][][] = [
  [[45.9, -945.2], [64, -948], [86, -940], [89, -964], [86, -989], [62, -992], [40, -985], [43.7, -947.4]],
  [[40, -910], [44.5, -926], [57, -946.6]],
];

/**
 * Metres a sheep's middle keeps from a wall's line. The largest sheep is 1.56 m long (1.88 model
 * units at 0.72 x 1.15), so half of it, half the wall (0.35 m) and a hand's breadth spare: no
 * sheep stands in a wall, whichever way it faces.
 */
export const WALL_CLEAR = 1.4;

/** Metres between two sheep's middles, so no two stand inside each other. */
export const SHEEP_APART = 1.5;

/**
 * Share of the herd that is the first sheep, head down and still (`sheep-still.glb`, its head
 * nodding in the shader). With only moving sheep, the same few moves showed all over the meadow.
 */
export const STILL_SHARE = 0.35;

/** Metres from a point to the nearest wall's line. */
export function toWall(x: number, z: number): number {
  let best = Infinity;
  for (const path of [...WALLS, ...GRAVEYARD_WALLS]) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  }
  return best;
}

export interface Sheep {
  position: Vec3;
  scale: number;
  rotation: Vec3;
  /** The first sheep, standing still, or the rigged one that moves. */
  still: boolean;
}

/**
 * The herd: a few loose groups, as a herd stands, clear of the walls, the river, the hut, each
 * other, and the camera's way (`toCamera`, metres to it, from corridor.ts).
 */
export function herd(toCamera: (x: number, z: number) => number, tries = 350, seed = 21): Sheep[] {
  const rand = random(seed);
  const out: Sheep[] = [];
  for (let i = 0; i < tries; i++) {
    const group = Math.floor(rand() * 4);
    const [cx, cz, r] = [[30, -858, 12], [46, -882, 15], [36, -908, 13], [64, -900, 16]][group];
    const a = rand() * 6.28;
    const d = Math.sqrt(rand()) * r;
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    // Drawn every try, used or not, so one rule changing does not move every other sheep.
    const size = 0.85 + rand() * 0.3;
    const turn = rand() * 6.28;
    const still = rand() < STILL_SHARE;
    if (Math.abs(x - river(z)) < 17 || toCamera(x, z) < 2) continue;
    if (Math.hypot(x - HUT.position[0], z - HUT.position[2]) < 7) continue;
    if (toWall(x, z) < WALL_CLEAR) continue;
    if (out.some((s) => Math.hypot(s.position[0] - x, s.position[2] - z) < SHEEP_APART)) continue;
    const s = SHEEP_SCALE * size;
    const lift = still ? STILL_LIFT : SHEEP_LIFT;
    out.push({ position: [x, height(x, z) + lift * size - 0.05, z], scale: s, rotation: [0, turn, 0], still });
  }
  return out;
}

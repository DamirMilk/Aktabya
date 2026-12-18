// Where the models of Foggy Valley stand. Plain numbers, no Three.js, so the ground (terrain.ts),
// the scene and the camera test all read the same ones.

type Vec3 = [number, number, number];

export interface Placed {
  url: string;
  position: Vec3;
  /** Radians around the vertical. */
  turn: number;
  /** Metres per model unit. A negative one mirrors the model. */
  scale: Vec3;
}

/** The lowest point of each model, in model units (measured from public/models). */
const BOTTOM = {
  bridge: -0.294,
  mill: -0.831,
  hut: -0.615,
  cabin: -0.777,
  chapel: -0.679,
  sheep: -0.832,
  sheepStill: -0.677,
};

/** A model whose bottom stands at `floor`. */
const standing = (url: string, bottom: number, x: number, floor: number, z: number, turn: number, scale: Vec3): Placed => ({
  url,
  position: [x, floor - bottom * scale[1], z],
  turn,
  scale,
});

export const BRIDGE: Placed = {
  url: '/models/stone-bridge.glb',
  // Square to the river, the arch over its middle; the camera flies under it.
  position: [14.3, 3.4, -262],
  turn: -0.155,
  scale: [18, 18, 12],
};

// Mirrored, so the bare end wall faces the river for the wheel and the door faces downstream,
// towards the camera coming up the valley.
// Its walls go down a little into the ground, so the end wall rises straight out of the river.
export const MILL = standing('/models/mill-house.glb', BOTTOM.mill, 31, 1.6, -586, Math.PI, [6, 6, -6]);

/** The wheel against the mill's end wall, its axle across the river's flow, its bottom in the water. */
export const WHEEL = { url: '/models/mill-wheel.glb', position: [23.4, 2.3, -587.5] as Vec3, scale: 3.3, speed: -0.32 };

export const SHEEP_SCALE = 0.72;
export const SHEEP_LIFT = -BOTTOM.sheep * SHEEP_SCALE;
/** The first sheep, grazing head down, which stands still among the moving ones. */
export const STILL_LIFT = -BOTTOM.sheepStill * SHEEP_SCALE;

export const HUT = standing('/models/shepherds-hut.glb', BOTTOM.hut, 56, 3.2, -918, 2.5, [3.3, 3.3, 3.3]);

export const CABIN = standing('/models/cabin.glb', BOTTOM.cabin, 480, 116, -1234, -0.785, [3.6, 3.6, 3.6]);

// The window in its +x end wall looks out over the drop; the camera of stop 9 stands inside, behind it.
export const CHAPEL = standing('/models/chapel-ruin.glb', BOTTOM.chapel, 712.3, 155.2, -1259.5, -1.066, [12, 12, 12]);

/** A point given in a model's own units, in the world. */
export function toWorld(p: Placed, local: Vec3): Vec3 {
  const [x, y, z] = [local[0] * p.scale[0], local[1] * p.scale[1], local[2] * p.scale[2]];
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  return [p.position[0] + x * c + z * s, p.position[1] + y, p.position[2] - x * s + z * c];
}

/** A point of the world, in a model's own units. */
export function toLocal(p: Placed, world: Vec3): Vec3 {
  const [x, z] = [world[0] - p.position[0], world[2] - p.position[2]];
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  return [(x * c - z * s) / p.scale[0], (world[1] - p.position[1]) / p.scale[1], (x * s + z * c) / p.scale[2]];
}

/** Ground made level under a building: its footprint in model units, plus a margin in metres. */
export interface Pad {
  of: Placed;
  /** Half the footprint, in model units. */
  half: [x: number, z: number];
  level: number;
  margin: number;
}

export const PADS: Pad[] = [
  { of: MILL, half: [0.95, 0.72], level: 2.2, margin: 1.5 },
  { of: HUT, half: [0.95, 0.69], level: 3.2, margin: 3 },
  { of: CABIN, half: [0.96, 0.68], level: 116, margin: 4 },
  { of: CHAPEL, half: [0.96, 0.41], level: 155.2, margin: 3 },
];

// Pure maths for streaming inside one world. No DOM, no Three.js, so it can be tested with plain node.
import type { Vec3 } from './types.ts';

export interface ZoneArea {
  /** Middle of the zone, x and z. */
  center: [x: number, z: number];
  /** Metres from `center` within which a camera wants the zone built. */
  reach: number;
}

/** A built zone stays until the camera is this much further away, so it does not flicker at the edge. */
export const KEEP = 150;

/** Should this zone exist, for these camera positions? Height does not count. */
export function zoneWanted({ center, reach }: ZoneArea, cameras: Vec3[], built: boolean): boolean {
  const limit = built ? reach + KEEP : reach;
  return cameras.some(([x, , z]) => Math.hypot(x - center[0], z - center[1]) <= limit);
}

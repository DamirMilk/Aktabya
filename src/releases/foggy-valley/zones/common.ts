import type { Spot } from '../../../kit';
import { toCamera } from '../corridor';
import type { Placed } from '../places';
import { height } from '../terrain';

export const PINE = '#141d19';
export const STONE = '#3a403c';

/** Detailed trees only where the camera passes close by; they cost 25 times as much. */
export const close = (x: number, z: number) => toCamera(x, z) < 34;

/** A point on the ground, `up` metres above it. */
export const on = (x: number, z: number, up = 0): [number, number, number] => [x, height(x, z) + up, z];

/** The props for <Model> of a placed model. */
export const model = (p: Placed) => ({ url: p.url, position: p.position, rotation: [0, p.turn, 0] as [number, number, number], scale: p.scale });

/** Where the fog has hidden everything, whatever the light: nothing beyond this needs drawing. */
export const SIGHT = 260;

/**
 * Spots in square blocks, one draw each, so that the blocks behind the camera are not drawn, and
 * with <Within> neither are the ones lost in the fog.
 */
export function blocks(spots: Spot[], size = 45): { center: [number, number]; spots: Spot[]; reach: number }[] {
  const out = new Map<string, Spot[]>();
  for (const s of spots) {
    const key = `${Math.floor(s.position[0] / size)} ${Math.floor(s.position[2] / size)}`;
    const list = out.get(key);
    if (list) list.push(s);
    else out.set(key, [s]);
  }
  return [...out.entries()].map(([key, spots]) => {
    const [i, j] = key.split(' ').map(Number);
    return { center: [(i + 0.5) * size, (j + 0.5) * size], spots, reach: SIGHT + size * 0.71 };
  });
}

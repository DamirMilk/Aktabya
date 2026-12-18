import { sampleCamera } from '../../engine/cameraPath';
import { centred, layoutOf, shotsOf } from '../../engine/layout';
import type { Song, View } from '../../engine/types';
import release from './release';

/** Where the camera flies, from the songs' own views, so trees and ground follow when a view is moved. */
const files = import.meta.glob<{ default: Song }>(['./songs/*.ts', '!./songs/_*'], { eager: true });
const songs = Object.keys(files)
  .sort()
  .map((name) => files[name].default as Song & { view: View });
// The same way the journey flies: every subject in the middle of its song.
const path = centred({ ...release, songs });
const shots = shotsOf(path, layoutOf(path), false, false);

const POINTS = Array.from({ length: 900 }, (_, i) => sampleCamera(shots, i / 899).position);

/** Metres from a point on the map to the camera's way. With `half`, from a square that far around the point. */
export function toCamera(x: number, z: number, half = 0): number {
  let nearest = Infinity;
  for (const p of POINTS) {
    const dx = Math.max(0, Math.abs(p[0] - x) - half);
    const dz = Math.max(0, Math.abs(p[2] - z) - half);
    nearest = Math.min(nearest, dx * dx + dz * dz);
  }
  return Math.sqrt(nearest);
}

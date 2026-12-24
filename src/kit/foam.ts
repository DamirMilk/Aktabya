import * as THREE from 'three';
import { random } from './noise';

const SIZE = 256;

/** Points in a grid of `cells` by `cells`, one a cell, repeating: how far the nearest is and the one after, in cells. */
function cellular(cells: number, seed: number): (x: number, y: number) => [number, number] {
  const rand = random(seed);
  const points = Float32Array.from({ length: cells * cells * 2 }, () => 0.1 + rand() * 0.8);
  return (x, y) => {
    const [px, py] = [x * cells, y * cells];
    const [cx, cy] = [Math.floor(px), Math.floor(py)];
    let [near, next] = [9, 9];
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const n = (((j + cells) % cells) * cells + ((i + cells) % cells)) * 2;
        const d = Math.hypot(i + points[n] - px, j + points[n + 1] - py);
        if (d < near) [near, next] = [d, near];
        else if (d < next) next = d;
      }
    }
    return [near, next];
  };
}

let made: THREE.DataTexture | undefined;

/**
 * Foam as it lies on water, repeating without a seam: a web with holes of every size (x: high on its threads, so
 * a lower threshold leaves threads and a higher one closes the holes), and the bubbles it is made of (y).
 */
export function foamTexture(): THREE.DataTexture {
  if (made) return made;
  const layers = [cellular(5, 1), cellular(12, 2), cellular(27, 3)];
  const bubbles = cellular(64, 4);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const turn = (2 * Math.PI) / SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // Pulled about a little, or the threads are straight lines.
      const u = x / SIZE + 0.02 * Math.sin(3 * y * turn) + 0.011 * Math.sin(7 * y * turn + 2 * x * turn);
      const v = y / SIZE + 0.02 * Math.sin(2 * x * turn + 1) + 0.011 * Math.sin(8 * x * turn - 3 * y * turn);
      const wrap = (t: number) => t - Math.floor(t);
      const [a, b, c] = layers.map((layer) => {
        const [near, next] = layer(wrap(u), wrap(v));
        return 1 - Math.min(1, (next - near) * 1.5);
      });
      const n = (y * SIZE + x) * 4;
      data[n] = 255 * Math.min(1, 0.36 * a + 0.36 * b + 0.28 * c);
      data[n + 1] = 255 * Math.max(0, 1 - bubbles(x / SIZE, y / SIZE)[0] * 1.3);
      data[n + 3] = 255;
    }
  }
  made = new THREE.DataTexture(data, SIZE, SIZE);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.magFilter = THREE.LinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 8;
  made.needsUpdate = true;
  return made;
}

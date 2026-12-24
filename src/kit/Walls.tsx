import { useMemo } from 'react';
import { random } from './noise';
import { createBlock } from './Rocks';
import { Scatter, type Spot } from './Scatter';
import type { Height } from './Terrain';
import { useGeometry } from './useShader';

interface Props {
  /** Each wall is a line of points on the map. */
  paths: [x: number, z: number][][];
  height: Height;
  color?: string;
  /** Metres from the ground to the top. */
  tall?: number;
  seed?: number;
}

/** Every stone of the walls, and which of them lie on top (something can sit there). */
export function wallStones({ paths, height, tall = 1.15, seed = 1 }: Pick<Props, 'paths' | 'height' | 'tall' | 'seed'>): { stones: Spot[]; tops: Spot[] } {
  const rand = random(seed * 31 + 7);
  const out: Spot[] = [];
  const tops: Spot[] = [];
  const courses = 4;
  const course = (tall * 0.8) / courses;
  for (const path of paths) {
    for (let p = 0; p < path.length - 1; p++) {
      const [ax, az] = path[p];
      const [bx, bz] = path[p + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const turn = -Math.atan2(bz - az, bx - ax);
      for (let c = 0; c <= courses; c++) {
        const top = c === courses;
        for (let at = -rand() * 0.4; at < length; ) {
          const long = top ? 0.13 + rand() * 0.14 : 0.34 + rand() * 0.42;
          const t = (at + long / 2) / length;
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          at += long;
          // Old walls have lost some of their top.
          if (top && rand() < 0.14) continue;
          const deep = 0.62 - c * 0.06 + rand() * 0.1;
          const high = top ? tall * (0.22 + rand() * 0.12) : course * 1.3;
          const stone: Spot = {
            position: [x, height(x, z) + c * course + high * 0.36 - 0.06, z],
            rotation: [(rand() - 0.5) * 0.14 + (rand() > 0.5 ? Math.PI : 0), turn + (rand() - 0.5) * 0.16, (rand() - 0.5) * (top ? 0.5 : 0.12)],
            scale: [long * 1.22, high, deep],
          };
          out.push(stone);
          if (top) tops.push(stone);
        }
      }
    }
  }
  return { stones: out, tops };
}

/** Drystone walls that follow the ground: stones laid in courses, a row of upright ones on top. */
export function Walls({ paths, height, color = '#474c47', tall = 1.15, seed = 1 }: Props) {
  const geometry = useGeometry(() => createBlock(seed), [seed]);
  const spots = useMemo(() => wallStones({ paths, height, tall, seed }).stones, [paths, height, tall, seed]);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <meshStandardMaterial color={color} roughness={1} flatShading />
    </Scatter>
  );
}

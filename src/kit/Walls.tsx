import { useMemo } from 'react';
import { noise, random, smoothstep } from './noise';
import { createBlock } from './Rocks';
import { Scatter, type Spot } from './Scatter';
import type { Height } from './Terrain';
import { useGeometry } from './useShader';
import { useWeathered } from './useWeathered';

interface Props {
  /** Each wall is a line of points on the map. */
  paths: [x: number, z: number][][];
  height: Height;
  color?: string;
  /** Metres from the ground to the top. */
  tall?: number;
  seed?: number;
  /**
   * 'blocks': a few courses of big stones with upright ones on top, for walls seen from a distance.
   * 'slabs': thin flat ones laid dry, an uneven top, their ends fallen down, lichen on them, for walls close by;
   * about three times as many.
   */
  kind?: 'blocks' | 'slabs';
  /** Slabs for which this is not true are plain boxes, a quarter of the triangles. */
  near?: (x: number, z: number) => boolean;
}

/** Every stone of walls of blocks. */
function blockStones({ paths, height, tall = 1.15, seed = 1 }: Pick<Props, 'paths' | 'height' | 'tall' | 'seed'>): Spot[] {
  const rand = random(seed * 31 + 7);
  const out: Spot[] = [];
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
          out.push({
            position: [x, height(x, z) + c * course + high * 0.36 - 0.06, z],
            rotation: [(rand() - 0.5) * 0.14 + (rand() > 0.5 ? Math.PI : 0), turn + (rand() - 0.5) * 0.16, (rand() - 0.5) * (top ? 0.5 : 0.12)],
            scale: [long * 1.22, high, deep],
          });
        }
      }
    }
  }
  return out;
}

/** Every stone of walls of thin slabs, and which of them lie on top. Each path's two ends have come down. */
export function slabStones({ paths, height, tall = 1.15, seed = 1 }: Pick<Props, 'paths' | 'height' | 'tall' | 'seed'>): { stones: Spot[]; tops: Spot[] } {
  const rand = random(seed * 47 + 3);
  const stones: Spot[] = [];
  const tops: Spot[] = [];
  const either = (size: number) => (rand() - 0.5) * 2 * size;
  for (const path of paths) {
    const lengths = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]));
    const whole = lengths.reduce((a, b) => a + b, 0);
    let before = 0;
    lengths.forEach((length, p) => {
      const [ax, az] = path[p];
      const [ux, uz] = [(path[p + 1][0] - ax) / length, (path[p + 1][1] - az) / length];
      const turn = -Math.atan2(uz, ux);
      /** The top at `at` metres along this stretch: it has sagged here and there, and lost its ends. */
      const top = (at: number) => {
        const end = Math.min(before + at, whole - before - at);
        return tall * (0.88 + 0.2 * noise((before + at) * 0.35, seed) + 0.1 * noise((before + at) * 1.3, seed + 5)) * (0.22 + 0.78 * smoothstep(-0.2, 2.1, end));
      };
      const lay = (at: number, up: number, long: number, thick: number, deep: number, tilt: number, off = 0): Spot => {
        const [x, z] = [ax + ux * at - uz * off, az + uz * at + ux * off];
        const stone: Spot = {
          position: [x, height(x, z) + up, z],
          rotation: [either(tilt), turn + either(0.13) + (rand() > 0.5 ? Math.PI : 0), either(tilt * 0.7)],
          scale: [long * 1.24, thick * 1.7, deep * 1.1],
        };
        stones.push(stone);
        return stone;
      };
      for (let up = -0.08; up < tall * 1.2; ) {
        const thick = 0.075 + rand() * 0.075;
        for (let at = -rand() * 0.3; at < length; ) {
          const long = 0.24 + rand() * rand() * 0.62;
          const middle = at + long / 2;
          at += long;
          if (middle > length + 0.1 || up + thick > top(middle)) continue;
          // Narrower the higher; each stone sticks out a little more or less than the one below.
          lay(middle, up + thick / 2, long, thick * (0.8 + rand() * 0.45), 0.66 - (0.16 * up) / tall + either(0.07), 0.05, either(0.05));
        }
        up += thick;
      }
      // Big flat ones on top, not all of them level any more.
      for (let at = 0; at < length; ) {
        const long = 0.38 + rand() * 0.5;
        const middle = at + long / 2;
        at += long * 0.92;
        if (rand() < 0.1) continue;
        tops.push(lay(middle, top(middle) + 0.02 + rand() * 0.04, long, 0.07 + rand() * 0.06, 0.62 + rand() * 0.2, 0.16, either(0.06)));
      }
      // What has come down: along its foot, most of it at the ends.
      for (let i = 0; i < length * 0.9; i++) {
        const at = rand() * length;
        lay(at, 0.03, 0.2 + rand() * 0.35, 0.06 + rand() * 0.07, 0.2 + rand() * 0.25, 0.3, (rand() > 0.5 ? 1 : -1) * (0.5 + rand() * rand() * 0.9));
      }
      for (const [end, there] of [[0, p === 0], [length, p === lengths.length - 1]] as const) {
        for (let i = 0; there && i < 16; i++) {
          const at = end + (end === 0 ? 1 : -1) * (rand() * 2 - 0.7);
          lay(at, 0.02 + rand() * 0.1, 0.25 + rand() * 0.4, 0.07 + rand() * 0.08, 0.22 + rand() * 0.3, 0.38, either(0.85));
        }
      }
      before += length;
    });
  }
  return { stones, tops };
}

/** Walls of thin slabs. */
function Slabs({ paths, height, color = '#575a54', tall, seed = 1, near = () => true }: Omit<Props, 'kind'>) {
  const shapes = [useGeometry(() => createBlock(seed, 0.36), [seed]), useGeometry(() => createBlock(seed, 0.15, 1), [seed])];
  const spots = useMemo(() => {
    // The top ones first: they hide most of each stone under them, which is then not worked out at all.
    const stones = slabStones({ paths, height, tall, seed }).stones.reverse();
    const isNear = (s: Spot) => near(s.position[0], s.position[2]);
    return [stones.filter(isNear), stones.filter((s) => !isNear(s))];
  }, [paths, height, tall, seed]);
  const material = useWeathered({ color, lichens: 0.4, mosses: 0.35, grain: [6, 11, 6], bump: 0.9, sides: 0.68, soft: 0.5 });
  return spots.map((some, i) => (
    <Scatter key={i} spots={some} geometry={shapes[i]}>
      <primitive object={material} attach="material" />
    </Scatter>
  ));
}

/** Drystone walls that follow the ground, along lines on the map. */
export function Walls({ kind = 'blocks', ...wall }: Props) {
  return kind === 'slabs' ? <Slabs {...wall} /> : <Blocks {...wall} />;
}

/** Stones laid in courses, a row of upright ones on top. */
function Blocks({ paths, height, color = '#474c47', tall = 1.15, seed = 1 }: Omit<Props, 'kind' | 'near'>) {
  const geometry = useGeometry(() => createBlock(seed), [seed]);
  const spots = useMemo(() => blockStones({ paths, height, tall, seed }), [paths, height, tall, seed]);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <meshStandardMaterial color={color} roughness={1} flatShading />
    </Scatter>
  );
}

import { useMemo } from 'react';
import { random } from './noise';
import { createBlock } from './Rocks';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';

interface Props {
  /** Where they stand. `size` is the height in metres. */
  at: { position: [number, number, number]; size: number }[];
  color?: string;
  seed?: number;
}

/** Piles of flat stones that mark a path where there is nothing else to mark it with. */
export function Cairns({ at, color = '#5a5b56', seed = 2 }: Props) {
  const geometry = useGeometry(() => createBlock(seed, 0.8), [seed]);
  const spots = useMemo(() => {
    const rand = random(seed * 53 + 11);
    const out: Spot[] = [];
    for (const { position, size } of at) {
      const [x, y, z] = position;
      const stone = (dx: number, dy: number, dz: number, wide: number, high: number, tilt: number) =>
        out.push({
          position: [x + dx, y + dy, z + dz],
          rotation: [(rand() - 0.5) * tilt, rand() * 6.28, (rand() - 0.5) * tilt],
          scale: [wide * (0.9 + rand() * 0.35), high, wide * (0.75 + rand() * 0.3)],
        });
      for (let i = 0; i < 7; i++) {
        const a = ((i + rand() * 0.6) / 7) * Math.PI * 2;
        stone(Math.cos(a) * size * 0.4, size * 0.04, Math.sin(a) * size * 0.4, size * 0.3, size * 0.17, 0.5);
      }
      let up = -0.04;
      const layers = 9;
      for (let i = 0; i < layers; i++) {
        const k = i / (layers - 1);
        const high = 0.15 - k * 0.05 + rand() * 0.03;
        const wide = 0.72 - k * 0.5;
        const off = 0.06 * (1 - k * 0.5);
        stone((rand() - 0.5) * off * size, (up + high / 2) * size, (rand() - 0.5) * off * size, wide * size, high * 1.15 * size, 0.16);
        // The lower layers are more than one stone across.
        if (wide > 0.42) {
          const a = rand() * 6.28;
          stone(Math.cos(a) * wide * 0.3 * size, (up + high / 2) * size, Math.sin(a) * wide * 0.3 * size, wide * 0.6 * size, high * size, 0.3);
        }
        up += high;
      }
    }
    return out;
  }, [at, seed]);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <meshStandardMaterial color={color} roughness={1} />
    </Scatter>
  );
}

import * as THREE from 'three';
import { random } from './noise';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';
import { softLight, useSway } from './useSway';

/** A clump of blades and a few heavy heads, 1 unit tall. */
function createClump(seed: number, heads: number): THREE.BufferGeometry {
  const rand = random(seed);
  const v: number[] = [];
  for (let i = 0; i < 20; i++) {
    const head = i < heads;
    const around = rand() * Math.PI * 2;
    const out = Math.sqrt(rand()) * 0.2;
    const x = Math.cos(around) * out;
    const z = Math.sin(around) * out;
    const tall = head ? 0.85 + rand() * 0.15 : 0.45 + rand() * 0.5;
    const lean = (head ? 0.05 : 0.12 + rand() * 0.22) * tall;
    const face = rand() * Math.PI;
    const wide = head ? 0.004 : 0.009 + rand() * 0.006;
    const at = (t: number, side: number): [number, number, number] => [
      x + Math.cos(around) * lean * t * t + Math.cos(face) * side,
      tall * (t - (head ? 0 : 0.12 * t * t * t)),
      z + Math.sin(around) * lean * t * t + Math.sin(face) * side,
    ];
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      const [a, b] = [s / steps, (s + 1) / steps];
      const [wa, wb] = [wide * (1 - a * a), wide * (1 - b * b)];
      v.push(...at(a, -wa), ...at(a, wa), ...at(b, wb));
      if (wb > 0) v.push(...at(a, -wa), ...at(b, wb), ...at(b, -wb));
    }
    if (!head) continue;
    const [tx, ty, tz] = at(0.97, 0);
    for (let k = 0; k < 5; k++) {
      const p = (n: number, y: number): number[] => {
        const a = (n / 5) * Math.PI * 2;
        return [tx + Math.cos(a) * 0.014, ty + y, tz + Math.sin(a) * 0.014];
      };
      v.push(...p(k + 1, 0), ...p(k, 0), ...p(k, -0.12), ...p(k + 1, 0), ...p(k, -0.12), ...p(k + 1, -0.12));
      v.push(...p(k, 0), ...p(k + 1, 0), tx, ty + 0.03, tz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return softLight(g);
}

interface Props {
  /** Scale of a spot is the height in metres. */
  spots: Spot[];
  color?: string;
  /** Heavy brown heads in every clump. 0 for plain grass. */
  heads?: number;
}

/** Reeds for the edge of a lake. Put their feet a little under water. */
export function Reeds({ spots, color = '#4a4d3a', heads = 4 }: Props) {
  const geometry = useGeometry(() => createClump(8, heads), [heads]);
  const material = useSway(color, 0.07);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <primitive object={material} attach="material" />
    </Scatter>
  );
}

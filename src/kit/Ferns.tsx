import * as THREE from 'three';
import { random } from './noise';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';
import { softLight, useSway } from './useSway';

type Point = [number, number, number];

/** A rosette of arching fronds, about 1 unit from the middle to the tips. */
function createFern(seed: number): THREE.BufferGeometry {
  const rand = random(seed);
  const v: number[] = [];
  const tri = (...p: Point[]) => v.push(...p.flat());
  const fronds = 10;
  for (let f = 0; f < fronds; f++) {
    const a = ((f + rand() * 0.7) / fronds) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const len = 0.75 + rand() * 0.4;
    const lift = 0.5 + rand() * 0.45; // Young fronds stand up, old ones lie down.
    /** `t` along the stalk, `side` across it, `low` hangs down. */
    const at = (t: number, side: number, low = 0): Point => [
      c * len * t - s * side,
      len * (lift * Math.sin(t * 2.3) - 0.34 * t * t) - low,
      s * len * t + c * side,
    ];
    tri(at(0, -0.008), at(0, 0.008), at(0.98, 0));
    const leaves = 15;
    for (let i = 0; i < leaves; i++) {
      const t = 0.14 + (i / leaves) * 0.84;
      const reach = len * 0.21 * Math.pow(1 - t, 0.8) * Math.min(1, t * 3.4) * (0.85 + rand() * 0.3) + 0.01;
      for (const side of [-1, 1]) tri(at(t - 0.024, 0), at(t + 0.028, 0), at(t + 0.07, reach * side, reach * 0.3));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return softLight(g);
}

interface Props {
  /** Scale of a spot is how far the fronds reach, in metres. */
  spots: Spot[];
  color?: string;
}

/** Ferns for a forest floor. */
export function Ferns({ spots, color = '#3a4a34' }: Props) {
  const geometry = useGeometry(() => createFern(6));
  const material = useSway(color, 0.05);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <primitive object={material} attach="material" />
    </Scatter>
  );
}

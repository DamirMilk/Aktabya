import * as THREE from 'three';
import { fbm, random, smoothstep } from './noise';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';

/** 1 unit long along x, radius 1 at the thick end: scale it to [length, radius, radius]. */
function createLog(kind: 'fallen' | 'cut', bark: string, wood: string, moss: string): THREE.BufferGeometry {
  const rand = random(kind === 'cut' ? 3 : 12);
  const fallen = kind === 'fallen';
  const around = fallen ? 14 : 10;
  const along = fallen ? 22 : 3;
  const v: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const paint = { bark: new THREE.Color(bark), wood: new THREE.Color(wood), moss: new THREE.Color(moss) };
  const c = new THREE.Color();
  const point = (x: number, y: number, z: number, color: THREE.Color) => {
    v.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    return v.length / 3 - 1;
  };

  for (let i = 0; i <= along; i++) {
    const t = i / along;
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const [cy, cz] = [Math.cos(a), Math.sin(a)];
      const lump = fallen ? fbm(t * 9, cy * 1.2, 3, cz * 1.2) * 0.3 : fbm(t * 2 + 5, cy, 2, cz) * 0.14;
      const r = (fallen ? 1 - 0.4 * t + 0.35 * Math.pow(1 - t, 12) : 1) + lump;
      // The broken end is splintered, the thick end was torn out of the ground.
      const torn = fallen && (i === along || i === 0) ? (fbm(cy * 3, cz * 3 + i, 3) - 0.1) * 0.09 : 0;
      c.copy(paint.bark).multiplyScalar(0.8 + 0.4 * ((j * 7 + i * 3) % 5) / 5);
      if (fallen) c.lerp(paint.moss, smoothstep(0.1, 0.8, cy + fbm(t * 14, a, 3) * 1.1) * 0.85);
      point(t - 0.5 + torn, cy * r, cz * r, c);
    }
  }
  const row = around + 1;
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < around; j++) {
      const k = i * row + j;
      index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
  }
  for (const end of [0, along]) {
    const x = end === 0 ? -0.5 : 0.5;
    const ring = Array.from({ length: around }, (_, j) => {
      const k = (end * row + j) * 3;
      return point(v[k], v[k + 1], v[k + 2], paint.wood);
    });
    const middle = point(x + (fallen ? -x * 0.04 : 0), 0, 0, c.copy(paint.wood).multiplyScalar(0.7));
    for (let j = 0; j < around; j++) {
      const [a, b] = [ring[j], ring[(j + 1) % around]];
      index.push(...(end === 0 ? [middle, b, a] : [middle, a, b]));
    }
  }
  for (let i = 0; fallen && i < 9; i++) {
    // Stubs of branches, snapped off.
    const t = 0.25 + rand() * 0.7;
    const a = rand() * Math.PI * 2;
    const long = 0.9 + rand() * 1.9;
    const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
    const side = new THREE.Vector3(0, -dir.z, dir.y);
    const base = [0, 1, 2].map((k) => {
      const b = (k / 3) * Math.PI * 2;
      return point(t - 0.5 + Math.cos(b) * 0.008, dir.y * 0.5 + side.y * Math.sin(b) * 0.13, dir.z * 0.5 + side.z * Math.sin(b) * 0.13, paint.bark);
    });
    const tip = point(t - 0.5 + 0.03, dir.y * long, dir.z * long, paint.bark);
    for (let k = 0; k < 3; k++) index.push(base[k], base[(k + 1) % 3], tip, base[(k + 1) % 3], base[k], tip);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

interface Props {
  /** Scale of a spot is [length, radius, radius] in metres. A log lies along x. */
  spots: Spot[];
  /** 'fallen' has moss, broken branches and torn ends; 'cut' is sawn firewood, or a stump when set upright. */
  kind?: 'fallen' | 'cut';
  color?: string;
  wood?: string;
  moss?: string;
}

/** Dead trees on a forest floor, or stacked wood. */
export function Logs({ spots, kind = 'fallen', color = '#26241f', wood = '#94866a', moss = '#36432f' }: Props) {
  const geometry = useGeometry(() => createLog(kind, color, wood, moss), [kind, color, wood, moss]);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={1} />
    </Scatter>
  );
}

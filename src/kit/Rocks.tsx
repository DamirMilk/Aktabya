import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridge } from './noise';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';

/** A weathered boulder, about 1 unit in radius. */
export function createRock(seed: number, detail = 5, roughness = 0.5): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const big = fbm(p.x * 1.1 + seed, p.y * 1.1 - seed, 3, p.z * 1.1 + seed * 2);
    const fine = fbm(p.x * 4 + seed, p.y * 4, 3, p.z * 4);
    p.multiplyScalar(1 + (big * 1.1 + fine * 0.3) * roughness);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A rough block that fits in a box of 1 unit, for things people stacked. Cheap: 48 triangles, 12 with `cuts` 1. */
export function createBlock(seed: number, round = 0.35, cuts = 2): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1, cuts, cuts, cuts);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.lerp(p.clone().setLength(0.56), round);
    p.multiplyScalar(1 + fbm(p.x * 2.3 + seed, p.y * 2.3, 2, p.z * 2.3 + seed) * 0.32);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A tall rock tower standing on y = 0, 1 unit tall, with worn horizontal layers. */
export function createSpire(seed: number): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.CylinderGeometry(0.1, 0.3, 1, 40, 60);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.5;
    const z = pos.getZ(i);
    const layers = fbm(seed * 3, y * 9, 3) * 0.35;
    const lumps = ridge(x * 5 + seed, z * 5 + y * 2.2, 3) * 0.8 - 0.3;
    const k = 1 + layers + lumps * 0.7;
    const lean = Math.sin(y * 2 + seed) * 0.05;
    pos.setXYZ(i, x * k + lean, y - 0.02, z * k);
  }
  g.computeVertexNormals();
  return g;
}

interface Props {
  spots: Spot[];
  color: string;
  kind?: 'boulder' | 'spire';
  seed?: number;
  /** Triangles in a boulder: 6 is about 1,000, 2 about 180 for cobbles. */
  detail?: number;
}

export function Rocks({ spots, color, kind = 'boulder', seed = 1, detail = 6 }: Props) {
  const geometry = useGeometry(() => (kind === 'spire' ? createSpire(seed) : createRock(seed, detail)), [kind, seed, detail]);
  return (
    <Scatter spots={spots} geometry={geometry}>
      <meshStandardMaterial color={color} roughness={0.95} />
    </Scatter>
  );
}

import { useRef } from 'react';
import * as THREE from 'three';
import { useWorldFrame } from '../engine/World';
import { Lantern } from './Lantern';
import { useGeometry } from './useShader';

/** Open wooden hull, 5 metres long, pointing to -z. */
function createHull(): THREE.BufferGeometry {
  const along = 24;
  const around = 12;
  const v: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    const wide = 0.85 * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.08 + t * 0.9)), 0.6);
    const rise = 0.5 * Math.pow(Math.abs(t - 0.55) * 2, 2.4);
    for (let j = 0; j <= around; j++) {
      const a = Math.PI * (j / around);
      v.push(-Math.cos(a) * wide, 0.45 + rise * 0.8 - Math.pow(Math.sin(a), 0.7) * (0.65 + rise * 0.25), 2.5 - t * 5);
    }
  }
  const row = around + 1;
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < around; j++) {
      const k = i * row + j;
      index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
  }
  // Close both ends: a flat transom at the stern, a narrow board at the bow.
  for (const end of [0, along * row]) {
    for (let j = 1; j < around - 1; j++) index.push(end, end + j, end + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The opening of the hull, from side to side. */
function createLid(): THREE.BufferGeometry {
  const hull = createHull();
  const pos = hull.attributes.position;
  const g = new THREE.BufferGeometry();
  const rows = pos.count / 13;
  const v: number[] = [];
  for (let i = 0; i < rows; i++) for (const j of [0, 12]) v.push(pos.getX(i * 13 + j), pos.getY(i * 13 + j), pos.getZ(i * 13 + j));
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(Array.from({ length: rows - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  hull.dispose();
  return g;
}

/**
 * Keeps the water out of a boat. Its floor lies under the surface, so the water would show in it. This lies over the
 * opening unseen and only tells the water, which is drawn later, that something is in front of it.
 */
export function WaterLid({ geometry }: { geometry: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geometry} renderOrder={-1}>
      <meshBasicMaterial transparent colorWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function createSails(): THREE.BufferGeometry {
  const v: number[] = [];
  const sail = (tack: THREE.Vector3, clew: THREE.Vector3, head: THREE.Vector3, belly: number) => {
    const n = 8;
    const at = (i: number, j: number) => {
      const up = i / n;
      const out = (j / n) * (1 - up);
      const p = tack.clone().multiplyScalar(1 - up - out).addScaledVector(clew, out).addScaledVector(head, up);
      p.x += belly * Math.sin(Math.PI * up) * Math.sin(Math.PI * (j / n));
      return p;
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (const p of [at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]) v.push(...p.toArray());
      }
    }
  };
  sail(new THREE.Vector3(0, 1.2, -0.3), new THREE.Vector3(0.5, 1.25, 2.4), new THREE.Vector3(0, 7.2, -0.3), 0.5);
  sail(new THREE.Vector3(0, 0.9, -2.5), new THREE.Vector3(0.45, 1.1, -0.5), new THREE.Vector3(0, 6.2, -0.4), 0.35);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

interface Props {
  position: [number, number, number];
  heading?: number;
  scale?: number;
  color?: string;
  sail?: string;
  /** Colour of a lamp on the bow. */
  lantern?: string;
}

/** A small boat that bobs on the water. With a sail, a lantern, or neither. */
export function Boat({ position, heading = 0, scale = 1, color = '#2a211b', sail, lantern }: Props) {
  const ref = useRef<THREE.Group>(null!);
  const hull = useGeometry(createHull);
  const lid = useGeometry(createLid);
  const sails = useGeometry(createSails);

  useWorldFrame(({ time }) => {
    ref.current.position.y = Math.sin(time * 0.8) * 0.07 * scale;
    ref.current.rotation.z = Math.sin(time * 0.6) * 0.035;
    ref.current.rotation.x = Math.sin(time * 0.47 + 1) * 0.02;
  });

  return (
    <group position={position} rotation={[0, heading, 0]} scale={scale}>
      <group ref={ref} position={[0, 0, 0]}>
        <mesh geometry={hull}>
          <meshStandardMaterial color={color} roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
        <WaterLid geometry={lid} />
        {[-0.9, 0.7].map((z) => (
          <mesh key={z} position={[0, 0.28, z]}>
            <boxGeometry args={[1.5, 0.06, 0.3]} />
            <meshStandardMaterial color={color} roughness={0.8} />
          </mesh>
        ))}
        {sail && (
          <>
            <mesh position={[0, 3.8, -0.35]}>
              <cylinderGeometry args={[0.04, 0.06, 7.4, 8]} />
              <meshStandardMaterial color="#6b5440" />
            </mesh>
            <mesh geometry={sails}>
              <meshStandardMaterial color={sail} emissive={sail} emissiveIntensity={0.25} side={THREE.DoubleSide} roughness={0.9} />
            </mesh>
          </>
        )}
        {lantern && <Lantern position={[0, 1.5, -2]} color={lantern} pole={1.15} />}
      </group>
    </group>
  );
}

import type { Ref } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useGeometry } from './useShader';

const tube = (points: [number, number, number][], radius: number, along = 12) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), along, radius, 6);

const turned = (outline: [number, number][]) => new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 20);

/** The iron of a storm lantern, its flame at the origin: a tank, a vented cap, four wires round the glass and a ring to hang it by. */
function createIron(): THREE.BufferGeometry {
  const wires = [0, 1, 2, 3].map((i) => {
    const a = (i + 0.5) * (Math.PI / 2);
    const at = (r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
    return tube([at(0.12, -0.15), at(0.155, -0.05), at(0.155, 0.08), at(0.1, 0.2)], 0.007);
  });
  const hoop = new THREE.TorusGeometry(0.152, 0.007, 6, 24).rotateX(Math.PI / 2);
  const ring = new THREE.TorusGeometry(0.055, 0.008, 6, 18).translate(0, 0.37, 0);
  const parts = [
    turned([[0, -0.27], [0.13, -0.27], [0.145, -0.25], [0.145, -0.19], [0.11, -0.155], [0.07, -0.14], [0, -0.14]]),
    turned([[0, 0.17], [0.13, 0.17], [0.135, 0.185], [0.08, 0.225], [0.08, 0.255], [0.095, 0.26], [0.03, 0.315], [0, 0.32]]),
    ...wires,
    hoop,
    ring,
  ];
  const iron = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return iron;
}

const createGlass = () => turned([[0.075, -0.14], [0.115, -0.07], [0.12, 0], [0.105, 0.09], [0.075, 0.17]]);
const createFlame = () => turned([[0, -0.1], [0.045, -0.075], [0.062, -0.025], [0.045, 0.045], [0.018, 0.1], [0, 0.13]]);

/** A crooked pole that leans out at the top, the lantern hanging from its end. Its foot is `height` under the flame. */
const createPole = (height: number) =>
  tube([[0.03, -height, 0.34], [0, -height * 0.55, 0.3], [0.03, -0.05, 0.31], [0.01, 0.36, 0.27], [0, 0.46, 0.13], [0, 0.42, 0]], 0.022, 28);

/** The end of the pole, above the flame. */
const HOOK = 0.42;

interface Props {
  /** Where the flame is. */
  position?: [number, number, number];
  color: string;
  /** Metres from the flame down to the foot of its pole; without it the lantern hangs or stands on its own. */
  pole?: number;
  /** Colour of the pole. */
  wood?: string;
  /** The lantern without its pole, turning round the hook it hangs from: turn it to let it swing. */
  hanging?: Ref<THREE.Group>;
}

/** An old storm lantern that is burning. It is a real light: keep it outside zones (see Zone). */
export function Lantern({ position, color, pole = 0, wood = '#4a463d', hanging }: Props) {
  const iron = useGeometry(createIron);
  const glass = useGeometry(createGlass);
  const flame = useGeometry(createFlame);
  const stick = useGeometry(() => createPole(pole || 1), [pole]);
  return (
    <group position={position}>
      {pole > 0 && (
        <mesh geometry={stick}>
          <meshStandardMaterial color={wood} roughness={0.95} />
        </mesh>
      )}
      <group ref={hanging} position={[0, HOOK, 0]}>
        <group position={[0, -HOOK, 0]}>
          <mesh geometry={iron}>
            <meshStandardMaterial color="#23221f" roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={flame}>
            <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(26)} fog={false} />
          </mesh>
          <mesh geometry={glass}>
            <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(4)} fog={false} transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
          </mesh>
          <pointLight color={color} intensity={5} distance={40} />
        </group>
      </group>
    </group>
  );
}

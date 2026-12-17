import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Birds, random, Scatter, useGeometry, Walls, type Spot } from '../../../kit';
import { toCamera } from '../corridor';
import { height } from '../terrain';

/** The graveyard at the south end of the meadow, inside its walls. Scene keeps the forest off it. */
export const GRAVEYARD = { x0: 48, x1: 82, z0: -986, z1: -950 };

const EARTH = '#2a211b';
const GRASSED = '#323a31';
const WOOD = '#2c2520';
const STONE = '#575c58';
const PIT = '#0b0908';

/** The meadow's walls already close it on the west and north; these close the south and east. */
const WALLS: [number, number][][] = [
  [[40, -985], [62, -992], [86, -989], [89, -964], [86, -940]],
];

/** The one grave still open, in the middle of the view. */
const OPEN = { x: 60, z: -966, turn: 0.05 };

/** A turned-over mound of earth: half an egg, 1 unit long, 1 wide, half a unit high, scaled per grave. */
const mound = () => new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);

/** A plain wooden cross standing on y = 0, the bar across x. */
function cross() {
  const post = new THREE.BoxGeometry(0.09, 1.5, 0.09).translate(0, 0.75, 0);
  const bar = new THREE.BoxGeometry(0.62, 0.08, 0.08).translate(0, 1.12, 0);
  return mergeGeometries([post, bar])!;
}

/** A shovel left standing: a shaft and a blade, standing on y = 0. */
function shovel() {
  const shaft = new THREE.BoxGeometry(0.05, 1.25, 0.05).translate(0, 0.85, 0);
  const blade = new THREE.BoxGeometry(0.24, 0.3, 0.03).translate(0, 0.12, 0);
  return mergeGeometries([shaft, blade])!;
}

/** Graves in uneven rows, head to the west; about a third still fresh earth. */
function graves() {
  const rand = random(66);
  const fresh: Spot[] = [];
  const grassed: Spot[] = [];
  const crosses: Spot[] = [];
  const stones: Spot[] = [];
  for (let x = GRAVEYARD.x0 + 2; x < GRAVEYARD.x1 - 1; x += 3.6) {
    for (let z = GRAVEYARD.z1 - 2; z > GRAVEYARD.z0 + 1; z -= 1.9) {
      if (rand() > 0.62) continue;
      const gx = x + (rand() - 0.5) * 0.6;
      const gz = z + (rand() - 0.5) * 0.3;
      if (Math.hypot(gx - OPEN.x, gz - OPEN.z) < 3.4 || toCamera(gx, gz) < 2.5) continue;
      const turn = (rand() - 0.5) * 0.12;
      const isFresh = rand() < 0.35;
      (isFresh ? fresh : grassed).push({
        position: [gx, height(gx, gz) - 0.06, gz],
        rotation: [0, turn, 0],
        scale: isFresh ? [2.1, 0.75, 0.95] : [1.9, 0.3, 0.85],
      });
      // The marker at its head, the west end, facing along the grave.
      const hx = gx - Math.cos(turn) * 1.15;
      const hz = gz + Math.sin(turn) * 1.15;
      const lean: [number, number, number] = [(rand() - 0.5) * 0.25, turn + Math.PI / 2 + (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.25];
      const size = 0.85 + rand() * 0.35;
      if (isFresh || rand() < 0.5) crosses.push({ position: [hx, height(hx, hz) - 0.1, hz], rotation: lean, scale: size });
      else stones.push({ position: [hx, height(hx, hz) - 0.12 - rand() * 0.2, hz], rotation: lean, scale: [size, size * (0.8 + rand() * 0.4), size] });
    }
  }
  return { fresh, grassed, crosses, stones };
}

/** Stop 6: hungry soil. A village graveyard where the meadow ends: old graves, fresh ones, one still open. */
export default function Graveyard() {
  const { fresh, grassed, crosses, stones } = useMemo(graves, []);
  const moundShape = useGeometry(mound, []);
  const crossShape = useGeometry(cross, []);
  const stoneShape = useGeometry(() => new THREE.BoxGeometry(0.62, 0.85, 0.13).translate(0, 0.42, 0), []);
  const shovelShape = useGeometry(shovel, []);
  const pitShape = useGeometry(() => new THREE.BoxGeometry(2.2, 0.05, 1.05), []);

  const { x, z, turn } = OPEN;
  const y = height(x, z);
  // The dug earth heaped on the north side, the shovel standing in it.
  const heap: [number, number, number] = [x + 0.2, height(x + 0.2, z + 1.5) - 0.1, z + 1.5];

  return (
    <>
      <Scatter spots={fresh} geometry={moundShape}>
        <meshStandardMaterial color={EARTH} roughness={1} />
      </Scatter>
      <Scatter spots={grassed} geometry={moundShape}>
        <meshStandardMaterial color={GRASSED} roughness={1} />
      </Scatter>
      <Scatter spots={crosses} geometry={crossShape}>
        <meshStandardMaterial color={WOOD} roughness={0.95} />
      </Scatter>
      <Scatter spots={stones} geometry={stoneShape}>
        <meshStandardMaterial color={STONE} roughness={0.95} />
      </Scatter>

      <mesh geometry={pitShape} position={[x, y + 0.06, z]} rotation={[0, turn, 0]}>
        <meshStandardMaterial color={PIT} roughness={1} />
      </mesh>
      <mesh geometry={moundShape} position={heap} rotation={[0, turn, 0]} scale={[2.8, 2.0, 1.6]}>
        <meshStandardMaterial color={EARTH} roughness={1} />
      </mesh>
      <mesh geometry={shovelShape} position={[heap[0] + 0.5, heap[1] + 0.45, heap[2] + 0.1]} rotation={[0.1, 0.6, -0.22]}>
        <meshStandardMaterial color={WOOD} roughness={0.9} />
      </mesh>

      <Walls paths={WALLS} height={height} seed={6} />
      <Birds center={[66, height(66, -968) + 26, -968]} radius={26} count={9} color="#101312" size={1.3} speed={0.7} />
    </>
  );
}

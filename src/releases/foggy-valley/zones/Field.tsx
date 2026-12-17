import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Rocks, Scatter, useGeometry, useSpots, Walls } from '../../../kit';
import { toCamera } from '../corridor';
import { height } from '../terrain';
import { STONE } from './common';

/** The ploughed field at the south end of the meadow, inside its walls. Scene keeps the forest off it. */
export const FIELD = { x0: 48, x1: 82, z0: -986, z1: -950 };

const SOIL = '#2b231d';
const RIDGE = '#3a2f26';

/** The meadow's walls already close it on the west and north; these close the south and east. */
const WALLS: [number, number][][] = [
  [[40, -985], [62, -992], [86, -989], [89, -964], [86, -940]],
];

/** Bare earth over the whole field, following the ground a hand's width above it. */
function useSoil(): THREE.BufferGeometry {
  return useMemo(() => {
    const { x0, x1, z0, z1 } = FIELD;
    const g = new THREE.PlaneGeometry(x1 - x0 + 4, z1 - z0 + 4, x1 - x0 + 4, z1 - z0 + 4);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) + 0.08);
    g.computeVertexNormals();
    return g;
  }, []);
}

/** Stop 6: hungry soil. A ploughed field, bare and dark, stones picked out of it along the walls. */
export default function Field() {
  const soil = useSoil();
  useEffect(() => () => soil.dispose(), [soil]);

  // A furrow ridge: a low half-round mound, 1 m long along x, scaled per spot.
  const ridge = useGeometry(() => new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), []);

  // Rows across the slope, 1.1 m apart, in pieces that each sit on the ground and tilt with it.
  const ridges = useMemo(furrows, []);

  const stones = useSpots(60, 62, (rand) => {
    // Along the inside of the walls, where stones picked off a field end up.
    const side = rand();
    const along = rand();
    const x = side < 0.5 ? FIELD.x0 - 2 + rand() * 2 : FIELD.x0 + along * (FIELD.x1 - FIELD.x0);
    const z = side < 0.5 ? FIELD.z0 + along * (FIELD.z1 - FIELD.z0) : FIELD.z0 - 1 + rand() * 2;
    if (toCamera(x, z) < 2) return null;
    const s = 0.25 + rand() * rand() * 0.6;
    return { position: [x, height(x, z) - s * 0.3, z], scale: s, rotation: [rand(), rand() * 6.28, rand()] };
  });

  return (
    <>
      <mesh geometry={soil} receiveShadow>
        <meshStandardMaterial color={SOIL} roughness={1} />
      </mesh>
      <Scatter spots={ridges} geometry={ridge}>
        <meshStandardMaterial color={RIDGE} roughness={1} />
      </Scatter>
      <Rocks spots={stones} color={STONE} seed={9} />
      <Walls paths={WALLS} height={height} seed={6} />
    </>
  );
}

function furrows() {
  const out: { position: [number, number, number]; scale: [number, number, number]; rotation: [number, number, number] }[] = [];
  const { x0, x1, z0, z1 } = FIELD;
  const piece = 2.4;
  for (let z = z1 - 0.6; z > z0; z -= 1.1) {
    for (let x = x0 + piece / 2; x < x1; x += piece) {
      const y = height(x, z);
      const tilt = Math.atan2(height(x + piece / 2, z) - height(x - piece / 2, z), piece);
      out.push({ position: [x, y + 0.02, z], scale: [piece + 0.15, 0.32, 0.8], rotation: [0, 0, tilt] });
    }
  }
  return out;
}

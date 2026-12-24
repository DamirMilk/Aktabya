import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { random } from './noise';

export interface Spot {
  position: [number, number, number];
  scale?: number | [number, number, number];
  rotation?: [number, number, number];
}

/**
 * Places up to `count` copies. `place` gets a random function and returns a spot, or null to
 * leave that one out (too steep, in the water, in front of the camera).
 */
export function useSpots(count: number, seed: number, place: (rand: () => number) => Spot | null): Spot[] {
  // `place` is usually written inline; count and seed decide the result.
  return useMemo(() => placeSpots(count, seed, place), [count, seed]);
}

/** The same outside a component, for spots more than one of them needs. */
export function placeSpots(count: number, seed: number, place: (rand: () => number) => Spot | null): Spot[] {
  const rand = random(seed);
  const spots: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const spot = place(rand);
    if (spot) spots.push(spot);
  }
  return spots;
}

/** Draws one geometry at many spots in a single draw call. Pass a material as child. */
export function Scatter({ spots, geometry, children }: { spots: Spot[]; geometry: THREE.BufferGeometry; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    spots.forEach((s, i) => {
      dummy.position.set(...s.position);
      dummy.rotation.set(...(s.rotation ?? [0, 0, 0]));
      if (Array.isArray(s.scale)) dummy.scale.set(...s.scale);
      else dummy.scale.setScalar(s.scale ?? 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [spots, geometry]);
  return (
    <instancedMesh ref={ref} key={spots.length} args={[geometry, undefined, spots.length]}>
      {children}
    </instancedMesh>
  );
}

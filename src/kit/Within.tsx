import { useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import { useWorldFrame } from '../engine/World';

interface Props {
  /** The middle of what is inside, on the map. */
  center: [x: number, z: number];
  /** Drawn only while the camera is closer than this, in metres. Set it past where the fog hides everything. */
  distance: number;
  children: ReactNode;
}

/** Skips drawing what the fog hides anyway. A Zone builds and removes; this only stops drawing, so it costs nothing to come back. */
export function Within({ center, distance, children }: Props) {
  const ref = useRef<THREE.Group>(null!);
  useWorldFrame(({ camera }) => {
    const { x, z } = camera.position;
    ref.current.visible = Math.hypot(x - center[0], z - center[1]) < distance;
  });
  return <group ref={ref}>{children}</group>;
}

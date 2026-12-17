import { useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import { useWorldFrame } from '../engine/World';

interface Props {
  /** The axis it turns around, in its own space. */
  axis?: 'x' | 'y' | 'z';
  /** Radians per second; negative turns the other way. Keep it slow. */
  speed: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  children: ReactNode;
}

/** Turns what is inside it, steadily: a mill wheel, a weathervane. */
export function Spin({ axis = 'y', speed, position, rotation, children }: Props) {
  const ref = useRef<THREE.Group>(null!);
  useWorldFrame(({ time }) => void (ref.current.rotation[axis] = time * speed));
  return (
    <group position={position} rotation={rotation}>
      <group ref={ref}>{children}</group>
    </group>
  );
}

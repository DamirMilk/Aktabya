import { startTransition, Suspense, useContext, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { freeCamera } from '../engine/freeCamera';
import { journey } from '../engine/journey';
import { warm } from '../engine/warm';
import { WorldContext } from '../engine/worldContext';
import { zoneWanted, type ZoneArea } from '../engine/zones';

interface Props extends Partial<ZoneArea> {
  center: ZoneArea['center'];
  children: ReactNode;
}

/** Whether this world's camera is near enough to an area, or on its way there, to need it. `built`: it is there already. */
export function useWanted({ center, reach }: ZoneArea): (built: boolean) => boolean {
  const { index } = useContext(WorldContext)!;
  return (built) => {
    const eyes = journey.eyes(index);
    const free = freeCamera.active && index === journey.route.active && journey.worlds.get(index);
    if (free) eyes.push(free.camera.position.toArray());
    return zoneWanted({ center, reach }, eyes, built);
  };
}

/**
 * Part of a big world that only exists while the camera is near, or on its way there. What is in it
 * can show up a moment late, so keep `reach` well beyond what the fog lets you see.
 *
 * Keep real lights (a Boat with a lantern) outside zones: when the number of lights in a world
 * changes, Three.js recompiles every lit material and the picture stalls.
 */
export function Zone({ center, reach = 600, children }: Props) {
  const { index } = useContext(WorldContext)!;
  const wanted = useWanted({ center, reach });
  const [built, setBuilt] = useState(() => wanted(false));
  const latest = useRef(built);
  const group = useRef<Group>(null);

  // Not useWorldFrame: a neighbouring world gets ready while it is still out of sight.
  useFrame(({ gl }) => {
    if (group.current) warm(gl, group.current, index);
    const next = wanted(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    startTransition(() => setBuilt(next));
  });

  return (
    built && (
      <Suspense fallback={null}>
        <group ref={group}>{children}</group>
      </Suspense>
    )
  );
}

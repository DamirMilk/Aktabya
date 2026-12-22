import { lazy, Suspense, useContext, useEffect, useMemo, useRef, type ComponentType } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Sky } from '../kit/Sky';
import { journey } from './journey';
import type { Mood } from './mood';
import { WorldContext } from './worldContext';
import type { Stop } from './types';

export interface WorldFrame {
  /** Seconds since the page opened. */
  time: number;
  dt: number;
  /** 0 when the visitor arrives at this release, 1 when they leave it. */
  progress: number;
  /** Where the camera is along the songs, in songs: k at song k's stop, k to k + 1 while song k plays (`placeOf`). */
  place: number;
  camera: THREE.PerspectiveCamera;
}

/** useFrame for release scenes: only runs while the world is on screen. */
export function useWorldFrame(callback: (frame: WorldFrame) => void) {
  const { index } = useContext(WorldContext)!;
  useFrame((_, dt) => {
    const world = journey.worlds.get(index);
    if (!world || journey.weight(index) === 0) return;
    callback({ time: journey.time, dt: Math.min(dt, 0.1), progress: journey.progress(index), place: journey.place(index), camera: world.camera });
  });
}

const scenes = new Map<string, ComponentType>();

function sceneOf(stop: Stop): ComponentType {
  let scene = scenes.get(stop.slug);
  if (!scene) {
    scene = lazy(stop.scene);
    scenes.set(stop.slug, scene);
  }
  return scene;
}

/** Sets a world's lights to a mood. Only needed where songs change the album's atmosphere. */
export function lightWorld({ fill, sun }: { fill: THREE.HemisphereLight; sun: THREE.DirectionalLight }, m: Mood) {
  fill.color.fromArray(m.zenith);
  fill.groundColor.fromArray(m.ground);
  fill.intensity = 1.6 * m.ambient;
  sun.position.fromArray(m.sunDirection);
  sun.color.fromArray(m.sunColor);
  sun.intensity = m.intensity;
}

/** One release: its own scene, camera, sky, light and fog. Nothing leaks into the next one. */
export function World({ stop, index }: { stop: Stop; index: number }) {
  const { atmosphere } = stop;
  const Scene = sceneOf(stop);

  const { scene, camera } = useMemo(() => {
    const s = new THREE.Scene();
    // Only switches fog on in the materials; colour and density come from the atmosphere.
    s.fog = new THREE.FogExp2(0xffffff, 1);
    return { scene: s, camera: new THREE.PerspectiveCamera(55, 1, 0.3, 6000) };
  }, []);

  const fill = useRef<THREE.HemisphereLight>(null!);
  const sun = useRef<THREE.DirectionalLight>(null!);
  useEffect(() => {
    journey.worlds.set(index, { scene, camera, stop, fill: fill.current, sun: sun.current });
    return () => void journey.worlds.delete(index);
  }, [index, scene, camera, stop]);

  const context = useMemo(() => ({ index }), [index]);

  return createPortal(
    <WorldContext.Provider value={context}>
      <Sky />
      <hemisphereLight
        ref={fill}
        args={[atmosphere.sky.zenith, atmosphere.sky.ground ?? atmosphere.sky.horizon, 1.6 * (atmosphere.ambient ?? 1)]}
      />
      <directionalLight
        ref={sun}
        position={atmosphere.sun.direction}
        color={atmosphere.sun.color}
        intensity={atmosphere.sun.intensity ?? 2}
      />
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </WorldContext.Provider>,
    scene,
    { camera },
  );
}

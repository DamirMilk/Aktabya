import { useMemo } from 'react';
import { Glow, Logs, Model, random, Smoke, type Spot } from '../../../kit';
import { CABIN, toWorld } from '../places';
import { model, on } from './common';

/** Stop 8: the woodcutter's clearing. A cabin with smoke and firelight, cut wood, an axe in a stump. */
export default function Clearing() {
  const wood = useMemo(() => {
    const rand = random(71);
    const out: Spot[] = [];
    // A stack against the cabin's side, along the wall.
    const [sx, , sz] = toWorld(CABIN, [0.2, 0, -0.95]);
    const along = -CABIN.turn;
    const base = on(sx, sz)[1];
    for (let row = 0; row < 6; row++) {
      for (let i = 0; i < 16 - row; i++) {
        const t = (i + row / 2) * 0.36 - 2.8;
        out.push({
          position: [sx + Math.cos(along) * t, base + 0.18 + row * 0.32, sz + Math.sin(along) * t],
          rotation: [0, along + Math.PI / 2 + (rand() - 0.5) * 0.1, 0],
          scale: [1.1 + rand() * 0.2, 0.17 + rand() * 0.03, 0.18],
        });
      }
    }
    // The chopping stump, standing.
    const [x, , z] = toWorld(CABIN, [-0.2, 0, 1.25]);
    out.push({ position: on(x, z, 0.35), rotation: [0, 0, Math.PI / 2], scale: [0.7, 0.42, 0.42] });
    return out;
  }, []);
  const [ax, , az] = toWorld(CABIN, [-0.2, 0, 1.25]);
  return (
    <>
      <Model {...model(CABIN)} />
      <Logs kind="cut" spots={wood} />
      {/* The axe: a handle leaning out of the stump, its head buried in it. */}
      <group position={on(ax, az, 0.72)} rotation={[0.5, 0.4, 0.2]}>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.025, 0.03, 0.85, 6]} />
          <meshStandardMaterial color="#4a3d2c" roughness={0.9} />
        </mesh>
        <mesh position={[0.06, 0.02, 0]}>
          <boxGeometry args={[0.2, 0.12, 0.03]} />
          <meshStandardMaterial color="#555b5c" roughness={0.5} metalness={0.6} />
        </mesh>
      </group>
      <Smoke position={toWorld(CABIN, [0.52, 0.82, -0.5])} drift={[5, 18, -2]} />
      <Glow position={toWorld(CABIN, [-0.45, -0.25, 0.69])} pane={[0.8, 0.8]} heading={CABIN.turn} halo={5} strength={1} flicker={1} />
    </>
  );
}

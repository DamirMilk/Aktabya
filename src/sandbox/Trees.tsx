import { useMemo } from 'react';
import * as THREE from 'three';
import { Birds, Crows, fbm, Pines, Rocks, Scatter, Terrain, useGeometry, useSpots, smoothstep, Lake, type Perch, type Spot } from '../kit';

/** A lake beside the wood, for the ride. */
const LAKE = { x: 250, z: -70, level: -0.8 };
const height = (x: number, z: number) => {
  const away = Math.hypot(x - LAKE.x, z - LAKE.z);
  const land = fbm(x * 0.03, z * 0.03) * 2.4;
  const shore = land + (0.3 - land) * (1 - smoothstep(134, 150, away));
  return shore + (-4 - shore) * (1 - smoothstep(112, 132, away));
};
const pine = (x: number, z: number, scale: number, turn: number): Spot => ({ position: [x, height(x, z) - 0.3, z], scale, rotation: [0, turn, 0] });

// Posts with a crow on each, in the open between the front trees.
const posts: Spot[] = [[-4.6, 1], [-2.2, -2.5], [3.2, 0.5], [5.4, -3.5], [-6.5, -4]].map(([x, z]) => ({ position: [x, height(x, z) + 0.6, z] }));
const perches: Perch[] = posts.map(({ position: [x, y, z] }, i) => ({ position: [x, y + 0.78, z], turn: i % 2 ? 1.3 : -1.7 }));

/** The sandbox's trees: a few to look at closely, and a wood behind them, with birds over it and crows on posts in front. The same as in Foggy Valley. */
export default function Trees() {
  const front = useMemo(() => [pine(-9, -6, 13, 0.4), pine(0.5, -15, 17, 2.1), pine(9.5, -7, 11, 4), pine(-17, -17, 19, 1.2), pine(17, -19, 18, 5.3)], []);
  const wood = useSpots(420, 21, (rand) => {
    const x = (rand() - 0.5) * 190;
    const z = -24 - rand() * 130;
    return { position: [x, height(x, z) - 0.4, z], scale: 8 + rand() * rand() * 15, rotation: [(rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08] };
  });
  const shore = useSpots(150, 23, (rand) => {
    const turn = Math.PI * (1.02 + rand() * 0.96);
    const away = 146 + rand() * 32;
    const [x, z] = [LAKE.x + Math.cos(turn) * away, LAKE.z + Math.sin(turn) * away];
    return { position: [x, height(x, z) - 0.4, z], scale: 9 + rand() * rand() * 14, rotation: [0, rand() * 6.28, 0] };
  });
  const stones = useSpots(26, 22, (rand) => {
    const x = (rand() - 0.5) * 50;
    const z = 6 - rand() * 34;
    const s = 0.2 + rand() * 0.7;
    return { position: [x, height(x, z) + s * 0.1, z], scale: [s * 1.3, s * 0.7, s], rotation: [rand(), rand() * 6, rand()] };
  });
  const post = useGeometry(() => new THREE.BoxGeometry(0.1, 1.6, 0.1));
  return (
    <>
      <Terrain height={height} size={[620, 380]} segments={[206, 126]} center={[130, -70]} flat="#2c332c" steep="#1d211f" grain={0.9} />
      <Pines spots={front} color="#141d19" near={() => true} />
      <Pines spots={wood} color="#141d19" near={(_, z) => z > -48} />
      <Pines spots={shore} color="#141d19" near={() => false} />
      <Scatter spots={posts} geometry={post}>
        <meshStandardMaterial color="#2c2520" roughness={1} />
      </Scatter>
      <Crows perches={perches} />
      <Birds center={[4, 21, -46]} radius={24} count={16} color="#101312" size={1.8} />
      <Lake deep="#1c2625" shallow="#39463f" level={LAKE.level} wind={0.8} center={[LAKE.x, LAKE.z]} area={[280, 280]} bed={height} />
      <Rocks spots={stones} color="#3a403c" seed={3} />
    </>
  );
}

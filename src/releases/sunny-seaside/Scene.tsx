import * as THREE from 'three';
import { Birds, Boat, fbm, Pines, ridge, Rocks, smoothstep, Terrain, useSpots, Water } from '../../kit';

/** x of the waterline: a bay, then a headland that sticks out into the sea. */
const coast = (z: number) =>
  4 + Math.sin(z * 0.019 + 0.6) * 12 + fbm(z * 0.03, 3, 3) * 9 + 92 * Math.exp(-Math.pow((z + 205) / 46, 2));

function height(x: number, z: number): number {
  const toShore = coast(z) - x;
  if (toShore < 0) return toShore * 0.075 + fbm(x * 0.05, z * 0.05, 3) * 0.5 * smoothstep(0, 12, -toShore);
  const beach = Math.min(toShore, 26) * 0.075;
  const headland = Math.exp(-Math.pow((z + 205) / 70, 2));
  // Gullies and buttresses, or the cliff would be a flat wall.
  const inland = toShore - ridge(x * 0.03 + 7, z * 0.03, 4) * 17 * smoothstep(0, 8, toShore);
  // The beach narrows to nothing at the headland, where cliffs drop straight into the water.
  const start = 26 * (1 - headland) + 2;
  const cliff = smoothstep(start - 4, start + 16 + 6 * (1 - headland), inland) * (13 + headland * 16 + fbm(x * 0.03, z * 0.03, 3) * 12);
  const hills = smoothstep(start + 8, start + 110, inland) * (26 + fbm(x * 0.012, z * 0.012) * 40);
  const rough = smoothstep(start - 2, start + 12, inland) * (ridge(x * 0.05, z * 0.05, 4) * 7 - 2);
  return beach + cliff + hills + rough;
}

const sand = new THREE.Color('#f2dcae');
const wetSand = new THREE.Color('#a98e63');
const grass = new THREE.Color('#74803f');

function paint(color: THREE.Color, _x: number, y: number, _z: number, slope: number) {
  if (slope < 0.16) color.copy(grass);
  const beach = 1 - smoothstep(1.9, 3.4, y);
  color.lerp(sand, beach);
  color.lerp(wetSand, beach * (1 - smoothstep(0.1, 0.5, y)));
}

const LIGHTHOUSE: [number, number] = [74, -206];

function Lighthouse() {
  const [x, z] = LIGHTHOUSE;
  const white = <meshStandardMaterial color="#f7f2e8" roughness={0.7} />;
  const red = <meshStandardMaterial color="#c2402f" roughness={0.7} />;
  return (
    <group position={[x, height(x, z) - 0.6, z]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0, 2.2 + i * 4.4, 0]}>
          <cylinderGeometry args={[2.5 - (i + 1) * 0.2, 2.5 - i * 0.2, 4.4, 32]} />
          {i % 2 ? red : white}
        </mesh>
      ))}
      <mesh position={[0, 22.3, 0]}>
        <cylinderGeometry args={[2.3, 2.1, 0.5, 32]} />
        {white}
      </mesh>
      <mesh position={[0, 23.9, 0]}>
        <cylinderGeometry args={[1.1, 1.1, 2.8, 16]} />
        <meshStandardMaterial color="#cfe6ee" emissive="#fff2c8" emissiveIntensity={0.5} roughness={0.1} />
      </mesh>
      <mesh position={[0, 26.1, 0]}>
        <coneGeometry args={[1.7, 1.8, 24]} />
        {red}
      </mesh>
      <mesh position={[-6, 2, 3]}>
        <boxGeometry args={[7, 4, 5]} />
        {white}
      </mesh>
      <mesh position={[-6, 4.9, 3]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[2.9, 2.9, 7.4, 3]} />
        {red}
      </mesh>
    </group>
  );
}

export default function SunnySeaside() {
  const shrubs = useSpots(1500, 21, (rand) => {
    const z = 150 - rand() * 480;
    const x = coast(z) - 20 - rand() * 170;
    const y = height(x, z);
    const steep = Math.abs(height(x + 2, z) - y) + Math.abs(height(x, z + 2) - y) > 2.6;
    if (y < 5 || steep || fbm(x * 0.04, z * 0.04) < -0.1 || Math.hypot(x - LIGHTHOUSE[0], z - LIGHTHOUSE[1]) < 13) return null;
    const s = 0.7 + rand() * 1.6;
    return { position: [x, y + s * 0.3, z], scale: [s * 1.3, s * 0.9, s * 1.2], rotation: [0, rand() * 6.28, 0] };
  });
  const pines = useSpots(420, 8, (rand) => {
    const z = 150 - rand() * 460;
    const x = coast(z) - 48 - rand() * 130;
    const y = height(x, z);
    if (y < 14 || fbm(x * 0.03 + 9, z * 0.03) < 0.02) return null;
    return { position: [x, y - 0.3, z], scale: 7 + rand() * 7, rotation: [0, rand() * 6.28, (rand() - 0.5) * 0.12] };
  });
  const stacks = useSpots(46, 33, (rand) => {
    // Most along the foot of the headland, a few in the surf of the bay.
    const z = rand() < 0.7 ? -150 - rand() * 110 : 60 - rand() * 180;
    const s = z < -140 ? 2 + rand() * rand() * 9 : 0.5 + rand() * 1.3;
    const x = coast(z) + s * (0.4 + rand() * 1.6);
    return { position: [x, -0.4, z], scale: [s, s * (0.7 + rand() * 0.7), s], rotation: [rand() * 0.5, rand() * 6.28, rand() * 0.5] };
  });

  return (
    <>
      <Terrain height={height} size={[360, 620]} segments={[260, 420]} center={[-40, -90]} flat="#8d8a5a" steep="#b59f7e" paint={paint} grain={0.7} bump={0.7} />
      <Water deep="#0b5f86" shallow="#63d6c6" waves={0.75} center={[40, 0]} size={5000} bed={height} />
      <Rocks spots={shrubs} color="#4c6130" seed={7} />
      <Rocks spots={stacks} color="#a8947a" seed={2} />
      <Pines spots={pines} color="#2f4a2a" />
      <Lighthouse />
      <Boat position={[84, -0.1, -118]} heading={0.9} scale={1.5} color="#f3ece0" sail="#fffdf6" />
      <Birds center={[52, 17, -62]} radius={26} count={11} color="#f5f2ea" size={1.5} speed={1.3} />
      <Birds center={[70, 46, -190]} radius={44} count={14} color="#f5f2ea" size={1.5} />
    </>
  );
}

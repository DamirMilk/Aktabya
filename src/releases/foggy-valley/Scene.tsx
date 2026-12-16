import { Birds, Boat, fbm, Mist, Pines, Rocks, smoothstep, Terrain, useSpots, Water } from '../../kit';

const river = (z: number) => Math.sin(z * 0.018) * 13 + Math.sin(z * 0.041 + 1) * 4;

function height(x: number, z: number): number {
  const away = Math.abs(x - river(z));
  const bank = -2.4 + smoothstep(6, 15, away) * 3.4;
  const wall = Math.pow(Math.max(0, away - 13) / 62, 1.45) * 44;
  const bumps = fbm(x * 0.022, z * 0.022) * Math.min(26, away * 0.32) + fbm(x * 0.11, z * 0.11, 3) * 1.1;
  return bank + wall + bumps;
}

export default function FoggyValley() {
  const trees = useSpots(2600, 11, (rand) => {
    const x = (rand() - 0.5) * 330;
    const z = 110 - rand() * 470;
    const y = height(x, z);
    const open = fbm(x * 0.03 + 40, z * 0.03) < -0.08; // Clearings, so it does not look planted.
    if (y < 1.4 || open || Math.abs(x - river(z)) < 15) return null;
    // Keep the flight path free.
    if (z > 20 && Math.abs(x - 4) < 16) return null;
    return { position: [x, y - 0.4, z], scale: 7 + rand() * rand() * 15, rotation: [(rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08] };
  });

  const stones = useSpots(90, 5, (rand) => {
    const z = 70 - rand() * 260;
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (7.5 + rand() * 6);
    const s = 0.3 + rand() * rand() * 1.8;
    return { position: [x, height(x, z) + s * 0.15, z], scale: [s * 1.3, s * 0.75, s], rotation: [rand(), rand() * 6, rand()] };
  });

  return (
    <>
      <Terrain height={height} size={[420, 620]} segments={[260, 360]} center={[0, -170]} flat="#2c332c" steep="#1d211f" grain={0.9} />
      <Water deep="#1c2625" shallow="#39463f" level={-0.5} waves={0.06} center={[0, -40]} size={900} bed={height} />
      <Pines spots={trees} color="#141d19" near={(x, z) => Math.abs(x - river(z)) < 62 && z > -130} />
      <Rocks spots={stones} color="#3a403c" seed={3} />
      <Boat position={[river(-58) + 1, -0.5, -58]} heading={0.9} scale={1.15} lantern="#ffb45e" />
      <Birds center={[10, 42, -70]} radius={46} count={16} color="#1a2120" size={1.8} />
      <Mist
        opacity={0.62}
        banks={[
          { position: [-20, 15, 20], size: [130, 30] },
          { position: [26, 9, -12], size: [120, 24] },
          { position: [-18, 7, -46], size: [110, 20] },
          { position: [22, 14, -92], size: [170, 36] },
          { position: [-34, 20, -130], size: [190, 44] },
          { position: [10, 26, -190], size: [260, 60] },
        ]}
      />
    </>
  );
}

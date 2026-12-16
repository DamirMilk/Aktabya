import { Birds, Boat, CHUNK, fbm, Mist, Pines, Rocks, smoothstep, TerrainChunk, useSpots, Water, Zone } from '../../kit';
import { toCamera } from './corridor';
import { height, river, RIVER_LEVEL, TARN } from './terrain';

const GROUND = { height, flat: '#2c332c', steep: '#1d211f', grain: 0.9 };
const WATER = { deep: '#1c2625', shallow: '#39463f', bed: height };
const PINE = '#141d19';

/** Detailed trees only where the camera passes close by; they cost 25 times as much. */
const close = (x: number, z: number) => toCamera(x, z) < 34;

/** The squares of ground worth building: around the camera's way, and out to the peaks at the end. */
const SQUARES = (() => {
  const out: { x: number; z: number; far: boolean; coarse: boolean }[] = [];
  for (let x = -2; x <= 6; x++) {
    for (let z = -7; z <= 0; z++) {
      const distance = toCamera((x + 0.5) * CHUNK, (z + 0.5) * CHUNK, CHUNK / 2);
      const far = x >= 3 && z <= -5;
      if (distance < 260 || far) out.push({ x, z, far, coarse: distance > 40 });
    }
  }
  return out;
})();

/** The river, in lengths that meet end to end, to where it bends away into the fog. */
const REACHES: { center: [number, number]; area: [number, number] }[] = [
  { center: [0, 0], area: [110, 400] },
  { center: [0, -400], area: [110, 400] },
  { center: [0, -800], area: [110, 400] },
  { center: [-70, -1200], area: [260, 400] },
];

/** How thick the forest is, 0 to 1. Looks at the ground itself last, because that takes the longest. */
function forest(x: number, z: number): number {
  const away = Math.abs(x - river(z));
  if (away < 15) return 0;
  if (fbm(x * 0.03 + 40, z * 0.03) < -0.08) return 0; // Clearings, so it does not look planted.
  let thick = 1;
  if (z < -700 && z > -1010) thick *= smoothstep(62, 84, away); // The sheep meadow.
  thick *= smoothstep(34, 46, Math.hypot(x - 484, z + 1236)); // The woodcutter's clearing.
  if (thick === 0) return 0;
  const y = height(x, z);
  if (y < 1.4 || y > 300) return 0;
  if (x > 560) thick *= 0.35 * (1 - smoothstep(250, 300, y)); // Thin, then bare, up on the mountain.
  return thick * (1 - smoothstep(1.1, 1.9, Math.hypot(height(x + 3, z) - y, height(x, z + 3) - y) / 3));
}

function Trees({ x: cx, z: cz }: { x: number; z: number }) {
  const spots = useSpots(650, 1000 + cx * 37 + cz, (rand) => {
    const x = (cx + rand()) * CHUNK;
    const z = (cz + rand()) * CHUNK;
    const size = 7 + rand() * rand() * 15;
    const chance = rand();
    const turn = rand() * 6.28;
    if (z > -360 && Math.abs(x) < 165) return null; // River() has its own.
    if (chance > forest(x, z) || toCamera(x, z) < 6 + size * 0.25) return null;
    return { position: [x, height(x, z) - 0.4, z], scale: size, rotation: [(rand() - 0.5) * 0.08, turn, (rand() - 0.5) * 0.08] };
  });
  return spots.length > 0 && <Pines spots={spots} color={PINE} near={close} />;
}

/** The first two stops. */
function River() {
  const trees = useSpots(2600, 11, (rand) => {
    const x = (rand() - 0.5) * 330;
    const z = 110 - rand() * 470;
    const y = height(x, z);
    const open = fbm(x * 0.03 + 40, z * 0.03) < -0.08;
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
      <Pines spots={trees} color={PINE} near={close} />
      <Rocks spots={stones} color="#3a403c" seed={3} />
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

export default function FoggyValley() {
  return (
    <>
      {SQUARES.map(({ x, z, far, coarse }) => (
        <Zone key={`${x} ${z}`} center={[(x + 0.5) * CHUNK, (z + 0.5) * CHUNK]} reach={far ? 1300 : 600}>
          <TerrainChunk chunk={[x, z]} coarse={coarse} {...GROUND} />
          {!far && <Trees x={x} z={z} />}
        </Zone>
      ))}

      {REACHES.map(({ center, area }) => (
        <Zone key={center[1]} center={center}>
          <Water {...WATER} level={RIVER_LEVEL} waves={0.06} center={center} area={area} />
        </Zone>
      ))}
      <Zone center={[TARN.x, TARN.z]}>
        <Water {...WATER} level={TARN.level} waves={0} center={[TARN.x, TARN.z]} area={[220, 220]} />
      </Zone>

      <Zone center={[0, -100]}>
        <River />
      </Zone>
      {/* Outside the zones: its lantern is a real light (see Zone). */}
      <Boat position={[river(-58) + 1, RIVER_LEVEL, -58]} heading={0.9} scale={1.15} lantern="#ffb45e" />
    </>
  );
}

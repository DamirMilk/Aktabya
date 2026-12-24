import * as THREE from 'three';
import { CHUNK, fbm, Logs, Pines, Reeds, smoothstep, TerrainSquare, useSpots, Lake, Within, Zone } from '../../kit';
import { LanternBoat } from './LanternBoat';
import { toCamera } from './corridor';
import { PADS } from './places';
import { logs, obstaclesIn, riverFlow, tufts, washed } from './inRiver';
import { height, river, riverLevel, TARN } from './terrain';
import { blocks, close, PINE, SIGHT } from './zones/common';
import Bridge from './zones/Bridge';
import Chapel from './zones/Chapel';
import Clearing from './zones/Clearing';
import Clouds from './zones/Clouds';
import Graveyard, { GRAVEYARD } from './zones/Graveyard';
import { FALL } from './zones/Gorge';
import Gorge from './zones/Gorge';
import Meadow from './zones/Meadow';
import Mill from './zones/Mill';
import Ridge from './zones/Ridge';
import River from './zones/River';
import Tarn from './zones/Tarn';
import Upriver from './zones/Upriver';
import Woods from './zones/Woods';

/** The way in, then one zone per stop, in the order of the album. Reach is at least twice what the fog lets you see, no more: a zone stays 150 m longer, and everything in it is drawn. */
const PLACES = [
  { center: [0, 400], reach: 500, Place: Upriver },
  { center: [0, -100], reach: 450, Place: River },
  { center: [14, -262], reach: 400, Place: Bridge },
  { center: [30, -586], reach: 400, Place: Mill },
  { center: [30, -905], reach: 400, Place: Meadow },
  { center: [66, -968], reach: 400, Place: Graveyard },
  { center: [250, -1090], reach: 300, Place: Woods },
  { center: [480, -1236], reach: 350, Place: Clearing },
  { center: [712, -1260], reach: 400, Place: Chapel },
  { center: [FALL.lip[0] - 10, FALL.lip[2] + 20], reach: 450, Place: Gorge },
  { center: [TARN.x, TARN.z], reach: 450, Place: Tarn },
  { center: [1410, -1885], reach: 450, Place: Ridge },
  { center: [1650, -2005], reach: 800, Place: Clouds },
] as const;

const GRAVEL = new THREE.Color('#33342f');
const WET = new THREE.Color('#0f1211');

/** By the river the grass gives way to washed stones, dark where they are wet. */
function shore(color: THREE.Color, x: number, y: number, z: number, slope: number) {
  const near = washed(x, z);
  if (near === 0) return;
  const up = y - riverLevel(z);
  color.lerp(GRAVEL, near * (1 - smoothstep(0.7, 1.2, up)) * (1 - smoothstep(0.15, 0.4, slope)));
  color.lerp(WET, near * (1 - smoothstep(0.1, 0.55, up)) * 0.75);
}

const GROUND = { height, flat: '#2c332c', steep: '#1d211f', paint: shore, grain: 0.9 };
const WATER = { deep: '#1c2625', shallow: '#39463f', bed: height };

/** The squares of ground worth building: around the camera's way, and out to the peaks at the end. */
const SQUARES = (() => {
  const out: { x: number; z: number; far: boolean; coarse: boolean }[] = [];
  for (let x = -2; x <= 6; x++) {
    for (let z = -7; z <= 1; z++) {
      const distance = toCamera((x + 0.5) * CHUNK, (z + 0.5) * CHUNK, CHUNK / 2);
      const far = x >= 3 && z <= -5;
      if (distance < 260 || far) out.push({ x, z, far, coarse: distance > 40 });
    }
  }
  return out;
})();

/** The river, in lengths that meet end to end, to where it bends away into the fog. */
const REACHES = ([
  { center: [0, 800], area: [110, 400] },
  { center: [0, 400], area: [110, 400] },
  { center: [0, 0], area: [110, 400] },
  { center: [0, -400], area: [110, 400] },
  { center: [0, -800], area: [110, 400] },
  { center: [-70, -1200], area: [260, 400] },
] as { center: [number, number]; area: [number, number] }[]).map((r) => ({ ...r, obstacles: obstaclesIn(r.center, r.area) }));

/** The grass at its edge, in pieces, each drawn only from close by. */
const TUFTS = blocks(tufts, 60);

/** How thick the forest is, 0 to 1. Looks at the ground itself last, because that takes the longest. */
function forest(x: number, z: number): number {
  const away = Math.abs(x - river(z));
  if (away < 15) return 0;
  if (fbm(x * 0.03 + 40, z * 0.03) < -0.08) return 0; // Clearings, so it does not look planted.
  let thick = 1;
  if (z < -700 && z > -1010) thick *= smoothstep(62, 84, away); // The sheep meadow.
  thick *= smoothstep(34, 46, Math.hypot(x - 484, z + 1236)); // The woodcutter's clearing.
  if (x > GRAVEYARD.x0 - 10 && x < GRAVEYARD.x1 + 10 && z > GRAVEYARD.z0 - 10 && z < GRAVEYARD.z1 + 10) return 0; // The graveyard.
  for (const { of } of PADS) if (Math.hypot(x - of.position[0], z - of.position[2]) < 22) return 0; // Room around the buildings.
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
    if (z > -360 && Math.abs(x) < 165) return null; // River() and Upriver() have their own.
    if (chance > forest(x, z) || toCamera(x, z) < 6 + size * 0.25) return null;
    return { position: [x, height(x, z) - 0.4, z], scale: size, rotation: [(rand() - 0.5) * 0.08, turn, (rand() - 0.5) * 0.08] };
  });
  return (
    spots.length > 0 && (
      <Within center={[(cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK]} distance={SIGHT + CHUNK * 0.71}>
        <Pines spots={spots} color={PINE} near={close} />
      </Within>
    )
  );
}

export default function FoggyValley() {
  return (
    <>
      {SQUARES.map(({ x, z, far, coarse }) => (
        <TerrainSquare key={`${x} ${z}`} chunk={[x, z]} coarse={coarse} reach={far ? 1300 : 600} {...GROUND}>
          {!far && <Trees x={x} z={z} />}
        </TerrainSquare>
      ))}

      {REACHES.map(({ center, area, obstacles }) => (
        <Zone key={center[1]} center={center}>
          <Lake {...WATER} level={riverLevel(center[1])} wind={0.8} center={center} area={area} flow={riverFlow} obstacles={obstacles} />
        </Zone>
      ))}
      <Within center={[0, 80]} distance={700}>
        <Logs spots={logs} wood="#5d594d" />
      </Within>
      {TUFTS.map(({ center, spots }, i) => (
        <Within key={i} center={center} distance={110}>
          <Reeds spots={spots} color="#3b4033" heads={0} />
        </Within>
      ))}
      <Zone center={[TARN.x, TARN.z]}>
        <Lake {...WATER} level={TARN.level} wind={0.45} center={[TARN.x, TARN.z]} area={[220, 220]} />
      </Zone>

      {PLACES.map(({ center, reach, Place }, i) => (
        <Zone key={i} center={center as [number, number]} reach={reach}>
          <Place />
        </Zone>
      ))}
      {/* Outside the zones: its lantern is a real light (see Zone). */}
      <LanternBoat />
    </>
  );
}

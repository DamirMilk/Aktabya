import { Mist, Pines, Reeds, useSpots } from '../../../kit';
import { toCamera } from '../corridor';
import { height, ISLAND, TARN } from '../terrain';
import { PINE } from './common';

const ONE_TREE = [{ position: [ISLAND.x + 1.5, TARN.level + ISLAND.top - 0.6, ISLAND.z - 1] as [number, number, number], scale: 13, rotation: [0.06, 1.2, -0.1] as [number, number, number] }];

/** Stop 11: the tarn. Still water, fog lying on it, reeds along the shore, an island with one tree. */
export default function Tarn() {
  const reeds = useSpots(9000, 101, (rand) => {
    const x = TARN.x - 110 + rand() * 220;
    const z = TARN.z - 110 + rand() * 220;
    const depth = height(x, z) - TARN.level;
    if (depth > 0.15 || depth < -0.9 || toCamera(x, z) < 2.5) return null;
    if (Math.sin(x * 0.09) + Math.sin(z * 0.11) < -0.2) return null; // In patches, not a ring.
    return { position: [x, TARN.level + Math.min(0, depth), z], scale: 1.4 + rand() * 1.1, rotation: [0, rand() * 6.28, 0] };
  });
  // A fringe all round the island.
  const fringe = useSpots(500, 102, (rand) => {
    const a = rand() * 6.28;
    const d = ISLAND.radius * (0.9 + rand() * 0.55);
    const x = ISLAND.x + Math.cos(a) * d;
    const z = ISLAND.z + Math.sin(a) * d;
    const depth = height(x, z) - TARN.level;
    if (depth > 0.2 || depth < -1) return null;
    return { position: [x, TARN.level + Math.min(0, depth), z], scale: 1.3 + rand() * 1.2, rotation: [0, rand() * 6.28, 0] };
  });
  return (
    <>
      <Reeds spots={reeds} />
      <Reeds spots={fringe} />
      <Pines spots={ONE_TREE} color={PINE} near={() => true} />
      <Mist
        opacity={0.5}
        banks={[
          { position: [1075, TARN.level + 2.5, -1650], size: [140, 6] },
          { position: [1110, TARN.level + 3.5, -1700], size: [160, 8] },
          { position: [1050, TARN.level + 2, -1700], size: [90, 5] },
        ]}
      />
    </>
  );
}

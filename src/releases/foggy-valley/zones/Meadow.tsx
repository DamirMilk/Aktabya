import { Model, ModelScatter, useSpots, Walls, type Graze } from '../../../kit';
import { HUT, SHEEP_LIFT, SHEEP_SCALE } from '../places';
import { height, river } from '../terrain';
import { toCamera } from '../corridor';
import { model } from './common';

const GRAZE: Graze = { neck: [0.3, 0.45], lift: 0.95, from: 38, to: 16 };

const WALLS: [number, number][][] = [
  [[24, -846], [40, -852], [58, -850], [78, -858]],
  [[40, -852], [44, -880], [40, -910], [44, -945], [40, -985]],
  [[44, -945], [64, -948], [86, -940]],
  [[-30, -870], [-46, -900], [-50, -940]],
];

/** Stop 5: the sheep meadow, a herd grazing between drystone walls, a shepherd's hut. */
export default function Meadow() {
  const sheep = useSpots(230, 21, (rand) => {
    // A few loose groups, as a herd stands.
    const group = Math.floor(rand() * 4);
    const [cx, cz, r] = [[30, -858, 12], [46, -882, 15], [36, -908, 13], [64, -900, 16]][group];
    const a = rand() * 6.28;
    const d = Math.sqrt(rand()) * r;
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    if (Math.abs(x - river(z)) < 17 || toCamera(x, z) < 2) return null;
    if (Math.hypot(x - HUT.position[0], z - HUT.position[2]) < 7) return null;
    const s = SHEEP_SCALE * (0.85 + rand() * 0.3);
    return { position: [x, height(x, z) + SHEEP_LIFT * (s / SHEEP_SCALE) - 0.05, z], scale: s, rotation: [0, rand() * 6.28, 0] };
  });
  return (
    <>
      <ModelScatter url="/models/sheep.glb" spots={sheep} graze={GRAZE} />
      <Walls paths={WALLS} height={height} />
      <Model {...model(HUT)} />
    </>
  );
}

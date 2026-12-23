import { useMemo } from 'react';
import { Birds, fbm, Logs, Mist, Pines, Reeds, Rocks, useSpots, Within } from '../../../kit';
import { toCamera } from '../corridor';
import { height, river, RIVER_LEVEL } from '../terrain';
import { blocks, close, PINE, STONE } from './common';

/** From where to where along z: on from River's trees (z 110), to past the album title. */
const [FROM, TO] = [110, 760];
const between = (r: number) => FROM + r * (TO - FROM);

/** The way in: 450 m of river before the lantern, which Arrival flies down. Things close by on both banks, so it shows that we move. */
export default function Upriver() {
  const trees = useSpots(3600, 12, (rand) => {
    const x = (rand() - 0.5) * 330;
    const z = between(rand());
    const size = 7 + rand() * rand() * 15;
    const turn: [number, number, number] = [(rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08];
    if (Math.abs(x - river(z)) < 14 || fbm(x * 0.03 + 40, z * 0.03) < -0.08) return null;
    const y = height(x, z);
    if (y < 1.4 || toCamera(x, z) < 6 + size * 0.25) return null;
    return { position: [x, y - 0.4, z], scale: size, rotation: turn };
  });

  const stones = useSpots(190, 6, (rand) => {
    const z = between(rand());
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (7.5 + rand() * 6);
    const s = 0.3 + rand() * rand() * 1.9;
    return { position: [x, height(x, z) + s * 0.15, z], scale: [s * 1.3, s * 0.75, s], rotation: [rand(), rand() * 6, rand()] };
  });

  // Reeds in clumps along the shallows.
  const reeds = useSpots(2600, 13, (rand) => {
    const z = between(rand());
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (7 + rand() * 6);
    if (fbm(x * 0.05 + side * 30, z * 0.035) < 0.08) return null;
    const depth = height(x, z) - RIVER_LEVEL;
    if (depth > 0.2 || depth < -0.9) return null;
    return { position: [x, RIVER_LEVEL + Math.min(0, depth), z], scale: 1.2 + rand() * 1.1, rotation: [0, rand() * 6.28, 0] };
  });

  // Dead pines that slid down the bank, one end in the water.
  const logs = useSpots(16, 14, (rand) => {
    const z = between(rand() * 0.6);
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (10 + rand() * 3);
    const length = 6 + rand() * 6;
    const thick = 0.2 + rand() * 0.2;
    return { position: [x, height(x, z) + thick, z], scale: [length, thick, thick], rotation: [0, rand() * 6.28, side * 0.14] };
  });

  const forest = useMemo(() => blocks(trees, 80), [trees]);
  return (
    <>
      {forest.map(({ center, spots, reach }, i) => (
        <Within key={i} center={center} distance={reach}>
          <Pines spots={spots} color={PINE} near={close} />
        </Within>
      ))}
      <Rocks spots={stones} color={STONE} seed={4} />
      <Reeds spots={reeds} />
      <Logs spots={logs} />
      <Birds center={[0, 40, 330]} radius={50} count={14} color="#1a2120" size={1.8} />
      <Mist
        opacity={0.6}
        banks={[
          { position: [20, 20, 460], size: [150, 36] },
          { position: [-20, 13, 395], size: [140, 28] },
          { position: [14, 9, 320], size: [120, 24] },
          { position: [-24, 8, 235], size: [120, 22] },
          { position: [22, 8, 165], size: [120, 22] },
          { position: [-8, 10, 95], size: [130, 26] },
        ]}
      />
    </>
  );
}

import { useMemo } from 'react';
import { Birds, fbm, Mist, Pines, Rocks, useSpots, Within } from '../../../kit';
import { toCamera } from '../corridor';
import { height, river } from '../terrain';
import { blocks, close, PINE, STONE } from './common';

/** The end of Arrival and Lantern: the river bend at dawn, the lantern boat. The boat itself is in Scene (see Zone). */
export default function River() {
  const trees = useSpots(2600, 11, (rand) => {
    const x = (rand() - 0.5) * 330;
    const z = 110 - rand() * 470;
    const y = height(x, z);
    const open = fbm(x * 0.03 + 40, z * 0.03) < -0.08;
    if (y < 1.4 || open || Math.abs(x - river(z)) < 15) return null;
    const size = 7 + rand() * rand() * 15;
    if (toCamera(x, z) < 6 + size * 0.25) return null;
    return { position: [x, y - 0.4, z], scale: size, rotation: [(rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08] };
  });

  const stones = useSpots(90, 5, (rand) => {
    const z = 70 - rand() * 260;
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (7.5 + rand() * 6);
    const s = 0.3 + rand() * rand() * 1.8;
    return { position: [x, height(x, z) + s * 0.15, z], scale: [s * 1.3, s * 0.75, s], rotation: [rand(), rand() * 6, rand()] };
  });

  const forest = useMemo(() => blocks(trees, 80), [trees]);
  return (
    <>
      {forest.map(({ center, spots, reach }, i) => (
        <Within key={i} center={center} distance={reach}>
          <Pines spots={spots} color={PINE} near={close} />
        </Within>
      ))}
      <Rocks spots={stones} color={STONE} seed={3} />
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

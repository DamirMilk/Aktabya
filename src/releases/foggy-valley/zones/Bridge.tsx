import { Glow, Mist, Model, Rocks, useSpots } from '../../../kit';
import { BRIDGE, toWorld } from '../places';
import { height, river } from '../terrain';
import { model, STONE } from './common';

/** Stop 3: the stone bridge. The camera flies under its arch and turns to look back at it. */
export default function Bridge() {
  const stones = useSpots(70, 31, (rand) => {
    const z = -230 - rand() * 70;
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (8 + rand() * 5);
    const s = 0.4 + rand() * rand() * 1.6;
    return { position: [x, height(x, z) + s * 0.1, z], scale: [s * 1.3, s * 0.7, s], rotation: [rand(), rand() * 6, rand()] };
  });
  return (
    <>
      <Model {...model(BRIDGE)} />
      {/* A lamp on the parapet, at the end the camera sees from below the arch. */}
      <Glow position={toWorld(BRIDGE, [0.62, 0.2, 0.13])} color="#ffbf73" halo={4.5} strength={0.9} flicker={0.25} />
      <Rocks spots={stones} color={STONE} seed={7} />
      <Mist
        opacity={0.55}
        banks={[
          { position: [14, 2.2, -262], size: [26, 7] },
          { position: [6, 3, -238], size: [60, 10] },
          { position: [20, 4, -292], size: [70, 12] },
        ]}
      />
    </>
  );
}

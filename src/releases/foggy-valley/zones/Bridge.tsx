import { Glow, Mist, Model, Rocks } from '../../../kit';
import { BRIDGE, toWorld } from '../places';
import { bridgeStones } from '../inRiver';
import { model, STONE } from './common';

/** Stop 3: the stone bridge. The camera flies under its arch and turns to look back at it. */
export default function Bridge() {
  return (
    <>
      <Model {...model(BRIDGE)} />
      {/* A lamp on the parapet, at the end the camera sees from below the arch. */}
      <Glow position={toWorld(BRIDGE, [0.62, 0.2, 0.13])} color="#ffbf73" halo={4.5} strength={0.9} flicker={0.25} />
      <Rocks spots={bridgeStones} color={STONE} seed={7} />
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

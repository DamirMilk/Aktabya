import { useMemo } from 'react';
import { Model, ModelScatter, Walls, type Graze } from '../../../kit';
import { HUT } from '../places';
import { height } from '../terrain';
import { toCamera } from '../corridor';
import { herd, WALLS } from '../herd';
import { model } from './common';

/** Mostly grazing, head down; now and then a while standing and looking about. Baked by bake-vat from Meshy's rig. */
const MOVES = { clips: { graze: 3, idle: 1 }, seed: 5 };

/** The first sheep stands still, head down, and only nods (and looks up as the camera passes). */
const GRAZE: Graze = { neck: [0.3, 0.45], lift: 0.95, from: 38, to: 16 };

/** Stop 5: the sheep meadow, a herd grazing between drystone walls, a shepherd's hut. */
export default function Meadow() {
  const [moving, still] = useMemo(() => {
    const all = herd(toCamera);
    return [all.filter((s) => !s.still), all.filter((s) => s.still)];
  }, []);
  return (
    <>
      <ModelScatter url="/models/sheep.glb" spots={moving} animate={MOVES} />
      <ModelScatter url="/models/sheep-still.glb" spots={still} graze={GRAZE} />
      <Walls paths={WALLS} height={height} />
      <Model {...model(HUT)} />
    </>
  );
}

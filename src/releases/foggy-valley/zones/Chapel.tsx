import { useMemo } from 'react';
import { Birds, Model, Rocks, random, type Spot } from '../../../kit';
import { CHAPEL, toWorld } from '../places';
import { model, on } from './common';

/** Stop 9: the roofless chapel on the ledge. Abandoned: no light, only crows. */
export default function Chapel() {
  // A few old grave slabs beside it, leaning.
  const stones = useMemo(() => {
    const rand = random(81);
    const out: Spot[] = [];
    for (let i = 0; i < 7; i++) {
      const [x, , z] = toWorld(CHAPEL, [-0.3 + i * 0.12 + rand() * 0.04, 0, -0.62 - rand() * 0.15]);
      out.push({ position: on(x, z, 0.4), rotation: [(rand() - 0.5) * 0.5, CHAPEL.turn + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4], scale: [0.5, 1.1, 0.14] });
    }
    return out;
  }, []);
  return (
    <>
      {/* 80,000 triangles close by; from the glides it is a silhouette on its ledge. */}
      <Model {...model(CHAPEL)} far={{ url: '/models/chapel-ruin-far.glb', distance: 100 }} />
      <Rocks spots={stones} color="#4a4f4b" kind="boulder" seed={9} />
      <Birds center={[760, 192, -1230]} radius={38} count={11} color="#101312" size={1.4} speed={0.8} />
    </>
  );
}

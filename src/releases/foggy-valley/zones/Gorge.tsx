import { useMemo } from 'react';
import { Rocks, useSpots, Lake, Waterfall, WhiteWater, type Flow } from '../../../kit';
import { toCamera } from '../corridor';
import { height, TARN } from '../terrain';

/** The edge the waterfall leaves from, its height and the pool at its foot. */
export const FALL = { lip: [944.6, 245.2, -1515] as [number, number, number], height: 78, heading: -0.5 };
/** Where it comes down. */
const FOOT = { x: FALL.lip[0] + Math.sin(FALL.heading) * 12.6, z: FALL.lip[2] + Math.cos(FALL.heading) * 12.6 };
/** The water runs away from there to all sides, and calms down. */
const spread: Flow = (x, z) => {
  const [dx, dz] = [x - FOOT.x, z - FOOT.z];
  const d = Math.hypot(dx, dz) + 0.5;
  const speed = 0.8 * Math.exp(-d / 13);
  return [(dx / d) * speed, (dz / d) * speed];
};
const FALLING = [{ x: FOOT.x, z: FOOT.z, r: 4.5, churn: 0.6 }];
const POOL = { x: 930, z: -1490, level: 166.4 };

/** Stop 10: the gorge. A tall fall into a black pool, wet rock, drifting spray. */
export default function Gorge() {
  // The stream from the lake to the edge, laid on the ground.
  const stream = useMemo(() => {
    const out: [number, number, number][] = [];
    const from = [TARN.x - 60, TARN.z + 52];
    const points = [from, [985, -1578], [962, -1546], [FALL.lip[0] + 3, FALL.lip[2] - 5], [FALL.lip[0], FALL.lip[2]]];
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        out.push([x, Math.max(height(x, z), FALL.lip[1]) + 0.25, z]);
      }
    }
    out.push([FALL.lip[0], FALL.lip[1] + 0.2, FALL.lip[2]]);
    // Water does not run uphill: each point at most as high as the one before.
    for (let i = 1; i < out.length; i++) out[i][1] = Math.min(out[i][1], out[i - 1][1]);
    return out;
  }, []);
  const boulders = useSpots(140, 91, (rand) => {
    const a = rand() * 6.28;
    const d = 8 + rand() * 30;
    const x = POOL.x + Math.cos(a) * d;
    const z = POOL.z + Math.sin(a) * d;
    if (toCamera(x, z) < 4) return null;
    const s = 0.6 + rand() * rand() * 3.5;
    return { position: [x, height(x, z) + s * 0.1, z], scale: [s * 1.3, s * 0.8, s], rotation: [rand(), rand() * 6, rand()] };
  });
  return (
    <>
      <Waterfall position={FALL.lip} height={FALL.height} width={8} heading={FALL.heading} reach={14} />
      <WhiteWater path={stream} width={5} speed={1.6} />
      <Lake deep="#0d1413" shallow="#26302d" level={POOL.level} wind={1} center={[POOL.x, POOL.z]} area={[70, 70]} bed={height} flow={spread} obstacles={FALLING} />
      <Rocks spots={boulders} color="#2b302e" seed={12} />
    </>
  );
}

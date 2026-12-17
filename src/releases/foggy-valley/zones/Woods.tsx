import { useMemo } from 'react';
import { Ferns, LightShafts, Logs, Pines, random, useSpots, Within } from '../../../kit';
import { toCamera } from '../corridor';
import { height } from '../terrain';
import { blocks, on, PINE } from './common';

/** In the woods the trees stand close, so only the nearest ones get the detailed model. */
const near = (x: number, z: number) => toCamera(x, z) < 14;

const AREA = { x: [150, 340], z: [-1150, -1020] };

/** Stop 7: into the woods. Tall spruce close around the camera, ferns, fallen trunks, light through the gaps. */
export default function Woods() {
  const trees = useSpots(1400, 61, (rand) => {
    const x = AREA.x[0] + rand() * (AREA.x[1] - AREA.x[0]);
    const z = AREA.z[0] + rand() * (AREA.z[1] - AREA.z[0]);
    const size = 18 + rand() * 14;
    const away = toCamera(x, z);
    if (away < 5 || away > 70) return null;
    return { position: [x, height(x, z) - 0.5, z], scale: size, rotation: [(rand() - 0.5) * 0.06, rand() * 6.28, (rand() - 0.5) * 0.06] };
  });
  const ferns = useSpots(1800, 62, (rand) => {
    const x = AREA.x[0] + rand() * (AREA.x[1] - AREA.x[0]);
    const z = AREA.z[0] + rand() * (AREA.z[1] - AREA.z[0]);
    const away = toCamera(x, z);
    if (away < 2 || away > 30) return null;
    return { position: on(x, z, -0.05), scale: 0.6 + rand() * 0.8, rotation: [0, rand() * 6.28, 0] };
  });
  const logs = useSpots(40, 63, (rand) => {
    const x = AREA.x[0] + rand() * (AREA.x[1] - AREA.x[0]);
    const z = AREA.z[0] + rand() * (AREA.z[1] - AREA.z[0]);
    if (toCamera(x, z) < 6 || toCamera(x, z) > 50) return null;
    const r = 0.25 + rand() * 0.3;
    const turn = rand() * 6.28;
    const long = 8 + rand() * 9;
    const [dx, dz] = [(Math.cos(turn) * long) / 2, (-Math.sin(turn) * long) / 2];
    const [a, b] = [height(x - dx, z - dz), height(x + dx, z + dz)];
    return { position: [x, (a + b) / 2 + r * 0.6, z], rotation: [rand() * 0.5, turn, Math.atan2(b - a, long)], scale: [long, r, r] };
  });
  const beams = useMemo(() => {
    const rand = random(64);
    return Array.from({ length: 18 }, () => {
      const x = 205 + rand() * 110;
      const z = -1125 + rand() * 80;
      return { position: on(x, z), width: 2 + rand() * 3.5 };
    });
  }, []);
  const treeBlocks = useMemo(() => blocks(trees), [trees]);
  const fernBlocks = useMemo(() => blocks(ferns, 30), [ferns]);
  return (
    <>
      {treeBlocks.map(({ center, spots, reach }, i) => (
        <Within key={i} center={center} distance={reach}>
          <Pines spots={spots} color={PINE} near={near} />
        </Within>
      ))}
      {fernBlocks.map(({ center, spots }, i) => (
        <Within key={i} center={center} distance={80}>
          <Ferns spots={spots} />
        </Within>
      ))}
      <Logs spots={logs} />
      <LightShafts beams={beams} length={34} />
    </>
  );
}

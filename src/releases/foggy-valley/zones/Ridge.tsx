import { Cairns, FlowingFog, Pines } from '../../../kit';
import { height } from '../terrain';
import { on, PINE } from './common';

const CAIRNS = (
  [
    [1290, -1826, 1.4], [1342, -1849, 1.9], [1372, -1868, 1.3], [1405, -1886, 2.1], [1440, -1903, 1.5], [1480, -1922, 1.8],
    [1522, -1942, 1.4], [1560, -1962, 2],
  ] as const
).map(([x, z, size]) => ({ position: on(x, z, -0.2), size: size * 1.6 }));

// Few, low and leaning away from the wind.
const BENT = ([[1300, -1822], [1318, -1862], [1388, -1870], [1418, -1912], [1462, -1900], [1500, -1945]] as const).map(([x, z], i) => ({
  position: on(x, z, -0.3),
  scale: 4 + (i % 3) * 1.5,
  rotation: [0.32, 2.2 + i * 0.4, -0.18] as [number, number, number],
}));

/** Stop 11: the ridge of cairns, fog pouring over it like a slow river. */
export default function Ridge() {
  return (
    <>
      <Cairns at={CAIRNS} />
      <Pines spots={BENT} color={PINE} near={() => true} />
      <FlowingFog height={height} center={[1410, -1885]} size={[320, 300]} flow={[1, 2.2]} />
    </>
  );
}

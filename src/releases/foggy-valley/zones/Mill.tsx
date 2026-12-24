import { useMemo } from 'react';
import { Glow, Model, Smoke, Spin, WhiteWater } from '../../../kit';
import { MILL, toWorld, WHEEL } from '../places';
import { river, riverLevel, WEIR } from '../terrain';
import { model } from './common';

/** Stop 4: the water mill. Lived in: smoke from the chimney, one lit window. */
export default function Mill() {
  // Low steps of white water where the weir holds the river back.
  const weir = useMemo(() => {
    const high = riverLevel(WEIR - 1);
    const low = riverLevel(WEIR + 1);
    const steps: [number, number][] = [
      [WEIR - 14, high + 0.1], [WEIR - 3, high + 0.08], [WEIR - 1.8, high - 0.35], [WEIR + 0.6, high - 0.38],
      [WEIR + 1.6, low + 0.16], [WEIR + 13, low + 0.12],
    ];
    return steps.map(([z, y]): [number, number, number] => [river(z), y, z]);
  }, []);
  return (
    <>
      <Model {...model(MILL)} />
      <Spin position={WHEEL.position} rotation={[0, Math.PI / 2, 0]} axis="z" speed={WHEEL.speed}>
        <Model url={WHEEL.url} scale={WHEEL.scale} />
      </Spin>
      <WhiteWater path={weir} width={22} over />
      <Smoke position={toWorld(MILL, [-0.84, 0.86, 0.08])} drift={[4, 16, 3]} />
      <Glow position={toWorld(MILL, [-0.56, 0.22, 0.73])} pane={[0.9, 1.1]} heading={0} halo={5} strength={0.8} />
    </>
  );
}

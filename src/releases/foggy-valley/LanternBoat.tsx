import { useRef } from 'react';
import * as THREE from 'three';
import { surgeAt } from '../../engine/atmosphere';
import { journey } from '../../engine/journey';
import { useWorldFrame } from '../../engine/World';
import { Lantern, Model, WaterLid } from '../../kit';
import { afloat, chop, float, pull, swing } from '../../kit/afloat';
import { useGeometry } from '../../kit/useShader';
import { BOAT } from './inRiver';
import { RIVER_LEVEL } from './terrain';

/** The way the river's ripples run (`Lake`'s own). */
const WIND: [number, number] = [0.35, 1];

/** The model is 1.9 long; this makes the boat 5.5 m. */
const SCALE = 2.9;
/** Its middle above the water: the keel hangs 0.4 m down. */
const AFLOAT = 0.43;

/** The rim, measured in the model: along it from the bow, half its width there, its height. */
const RIM = [
  [-0.92, 0.03, 0.24], [-0.85, 0.12, 0.19], [-0.75, 0.2, 0.15], [-0.65, 0.25, 0.12], [-0.45, 0.31, 0.085], [-0.25, 0.345, 0.075],
  [0.05, 0.352, 0.066], [0.35, 0.328, 0.072], [0.55, 0.285, 0.083], [0.75, 0.19, 0.108], [0.85, 0.11, 0.125], [0.92, 0.03, 0.15],
];

function createLid(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(RIM.flatMap(([x, half, y]) => [x, y, -half, x, y, half]), 3));
  g.setIndex(RIM.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]));
  return g;
}

/** The boat somebody left on the river, its lantern still burning. */
export function LanternBoat() {
  const ref = useRef<THREE.Group>(null!);
  const lid = useGeometry(createLid);
  const lantern = useRef<THREE.Group>(null!);
  const ride = useRef({ boat: afloat(), ahead: swing(), aside: swing() });
  useWorldFrame(({ time, dt }) => {
    const { boat, ahead, aside } = ride.current;
    // With reduced motion it only just moves.
    const calm = journey.reducedMotion ? 0.15 : 1;
    float(boat, dt, { ...BOAT, length: 5.5, beam: 2.1 }, (x, z) => chop(x, z, time, WIND) * calm + surgeAt(x, z));
    const g = ref.current;
    g.position.y = boat.heave.at;
    // It pulls at its rope: a little to and fro, and its bow wanders.
    g.position.z = Math.sin(time * 0.37) * 0.18 * calm;
    g.rotation.set(boat.pitch.at, (Math.sin(time * 0.29) * 0.07 + Math.sin(time * 0.67 + 2) * 0.035) * calm, boat.roll.at);
    // The lantern hangs straight down while the boat tips, late, and swings on.
    lantern.current.rotation.x = pull(ahead, -boat.pitch.at * 1.3, dt, 1.9, 0.18);
    lantern.current.rotation.z = pull(aside, -boat.roll.at * 1.3, dt, 1.9, 0.18);
  });
  return (
    <group position={[BOAT.x, RIVER_LEVEL, BOAT.z]} rotation={[0, BOAT.heading, 0]}>
      <group ref={ref}>
        <group position={[0, AFLOAT, 0]} rotation={[0, -Math.PI / 2, 0]} scale={SCALE}>
          <Model url="/models/lantern-boat.glb" />
          <WaterLid geometry={lid} />
        </group>
        <Lantern position={[0, 1.7, -2]} color="#ffb45e" pole={1.68} hanging={lantern} />
      </group>
    </group>
  );
}

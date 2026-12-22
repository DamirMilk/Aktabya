import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { journey } from '../../engine/journey';
import { atmosphereGLSL, createRock, Planet, random, smoothstep, useGeometry, useShader, useWorldFrame } from '../../kit';
import { WINDOW } from './window';

/**
 * The album's first world, from before the deck, now seen through the window: a ringed planet with its
 * moon, gas clouds behind it and an asteroid belt the ship flies through. Real 3D, not a painting.
 * The planet comes nearer for the whole song and slips past on the left as it ends; the rocks stream
 * past the hull all the time.
 *
 * `ringed.at` is set by Scene.tsx: the place along the songs, 0 at this one's stop, 1 at the next.
 */
export const ringed = {
  at: -1,
  /** How much of it shows, 0 to 1. */
  uShow: { value: 0 },
};

/** Far enough in front of the wall that nothing passes into the hall. */
const NEAREST = 14;
const DEEP = 640;

/** Glowing gas clouds, infinitely far. */
function Clouds() {
  const ref = useRef<THREE.Mesh>(null!);
  const material = useShader(() => ({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: { uShow: ringed.uShow },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uShow;
      ${atmosphereGLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 q = d * 2.1 + vec3(4., 0., 2.);
        float warp = fbm(q * 1.3 + uTime * .006);
        float n = fbm(q + warp * 1.5);
        float lanes = fbm(q * 2.6 + warp * 2.);
        // A band across the sky, broken up by dark dust.
        float band = exp(-pow(dot(d, normalize(vec3(.35, .85, .25))) * 2.1, 2.));
        float gas = smoothstep(.5, .95, n + band * .12) * band;
        vec3 c = mix(vec3(.05, .12, .42), vec3(.62, .16, .38), smoothstep(.4, .65, warp));
        c = mix(c, vec3(1., .62, .38), pow(gas, 2.) * .5);
        c *= gas * 1.15 * smoothstep(.75, .35, lanes);
        gl_FragColor = vec4(c * uShow, 1.);
      }`,
  }));
  useWorldFrame(() => {
    ref.current.visible = ringed.uShow.value > 0;
  });
  return (
    <mesh ref={ref} material={material} frustumCulled={false} renderOrder={-890}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

/** Rocks streaming towards the ship and past it, each tumbling, and back to the far end when past. */
function Belt({ count, seed, color, size, spread }: { count: number; seed: number; color: string; size: (r: number) => number; spread: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const geometry = useGeometry(() => createRock(seed, 6), [seed]);
  const flown = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const rocks = useMemo(() => {
    const rand = random(seed);
    return Array.from({ length: count }, () => {
      const s = size(rand());
      // A flat belt, a little tilted, open along the ship's own way: none may touch the window.
      let x = 0;
      let y = 0;
      do {
        x = (rand() - 0.5) * 2 * spread;
        y = (rand() - 0.5) * 90 + x * 0.12;
      } while (Math.hypot(x, y) < WINDOW.radius + 12 + s * 1.6);
      return { x, y, z: rand() * DEEP, s, flat: 0.6 + rand() * 0.4, turn: [rand() * 6, rand() * 6], spin: (rand() - 0.5) * 0.5 };
    });
  }, [count, seed, spread, size]);

  // They move every frame, so bounds worked out once would be wrong.
  useLayoutEffect(() => {
    ref.current.frustumCulled = false;
  }, []);

  useWorldFrame(({ dt }) => {
    const { at } = ringed;
    const show = ringed.uShow.value;
    ref.current.visible = show > 0;
    if (show <= 0) return;
    const rush = 1 - smoothstep(-0.12, 0.02, at) + smoothstep(0.84, 0.95, at);
    flown.current += dt * (16 + 150 * rush) * (journey.reducedMotion ? 0.08 : 1);
    rocks.forEach((r, i) => {
      const ahead = DEEP - ((r.z + flown.current) % DEEP);
      dummy.position.set(r.x, WINDOW.middle + r.y, -NEAREST - r.s * 1.6 - ahead);
      dummy.rotation.set(r.turn[0] + flown.current * r.spin * 0.05, r.turn[1] + flown.current * r.spin * 0.03, 0);
      // Out of nothing at the far end, never popping up.
      const s = r.s * show * smoothstep(DEEP, DEEP * 0.75, ahead);
      dummy.scale.set(s, s * r.flat, s);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, count]}>
      <meshStandardMaterial color={color} roughness={0.95} />
    </instancedMesh>
  );
}

const boulder = (r: number) => 0.6 + Math.pow(r, 4) * 11;
const pebble = (r: number) => 0.15 + r * 0.5;

export function RingedWorld() {
  const planet = useRef<THREE.Group>(null!);
  useWorldFrame(() => {
    const { at } = ringed;
    planet.current.visible = ringed.uShow.value > 0;
    // Its distance shrinks by the same share every second, so it grows evenly to the eye.
    const come = smoothstep(-0.12, 0, at);
    const through = Math.min(Math.max(at, 0), 1);
    const gone = smoothstep(0.84, 0.95, at);
    const distance = Math.exp(Math.log(9000) * (1 - come) + Math.log(1050) * come - 0.85 * through);
    // Leaving, the ship passes it: out to the left, never through the hall.
    planet.current.position.set(-330 - 1100 * gone, WINDOW.middle + 25, -distance);
  });
  return (
    <>
      <Clouds />
      <group ref={planet}>
        <Planet
          position={[0, 0, 0]}
          radius={150}
          colors={['#5b4632', '#c79a6b', '#f3dfbd']}
          air="#e8b98a"
          ring={{ color: '#d9c3a1', inner: 1.35, outer: 2.35 }}
          tilt={[0.42, 0, -0.32]}
          seed={3}
        />
        <Planet position={[390, 80, 130]} radius={13} colors={['#3d4250', '#7f8798', '#c9cfdb']} surface="rock" seed={8} />
      </group>
      <Belt count={200} seed={12} color="#6d635b" size={boulder} spread={170} />
      <Belt count={600} seed={5} color="#80756b" size={pebble} spread={190} />
    </>
  );
}

import { useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, Particles, Planet, Rocks, useShader, useSpots, useWorldFrame } from '../../kit';

/** Glowing gas clouds around everything. */
function Nebula() {
  const ref = useRef<THREE.Mesh>(null!);
  const material = useShader(() => ({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${atmosphereGLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 q = d * 2.1 + vec3(4., 0., 2.);
        float warp = fbm(q * 1.3);
        float n = fbm(q + warp * 1.5);
        float lanes = fbm(q * 2.6 + warp * 2.);
        // A band across the sky, broken up by dark dust.
        float band = exp(-pow(dot(d, normalize(vec3(.35, .85, .25))) * 2.1, 2.));
        float gas = smoothstep(.5, .95, n + band * .12) * band;
        vec3 c = mix(vec3(.05, .12, .42), vec3(.62, .16, .38), smoothstep(.4, .65, warp));
        c = mix(c, vec3(1., .62, .38), pow(gas, 2.) * .5);
        c *= gas * 1.15 * smoothstep(.75, .35, lanes);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  return (
    <mesh ref={ref} material={material} frustumCulled={false} renderOrder={-900}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

function Asteroids() {
  const ref = useRef<THREE.Group>(null!);
  const near = useSpots(230, 4, (rand) => {
    const z = 20 - rand() * 620;
    const x = (rand() - 0.5) * 260;
    const y = (rand() - 0.5) * 70 + x * 0.12;
    if (Math.hypot(x - 14, y) < 15) return null; // Leave a lane for the camera.
    const s = 0.6 + Math.pow(rand(), 4) * 11;
    return { position: [x, y, z], scale: [s, s * (0.6 + rand() * 0.5), s * (0.7 + rand() * 0.5)], rotation: [rand() * 6, rand() * 6, rand() * 6] };
  });
  const dust = useSpots(900, 14, (rand) => {
    const z = 60 - rand() * 900;
    const x = (rand() - 0.5) * 420;
    return { position: [x, (rand() - 0.5) * 46 + x * 0.12, z], scale: 0.12 + rand() * 0.45, rotation: [rand() * 6, rand() * 6, 0] };
  });
  useWorldFrame(({ time }) => {
    ref.current.rotation.z = Math.sin(time * 0.02) * 0.03;
    ref.current.position.x = Math.sin(time * 0.03) * 3;
  });
  return (
    <group ref={ref}>
      <Rocks spots={near} color="#6d635b" seed={12} />
      <Rocks spots={dust} color="#80756b" seed={5} />
    </group>
  );
}

export default function Departure() {
  return (
    <>
      <Nebula />
      <Planet
        position={[-430, 30, -780]}
        radius={150}
        colors={['#5b4632', '#c79a6b', '#f3dfbd']}
        air="#e8b98a"
        ring={{ color: '#d9c3a1', inner: 1.35, outer: 2.35 }}
        tilt={[0.42, 0, -0.32]}
        seed={3}
      />
      <Planet position={[-60, 74, -640]} radius={13} colors={['#3d4250', '#7f8798', '#c9cfdb']} surface="rock" seed={8} />
      {/* The next stop: the planet of the following release. */}
      <Planet position={[64, -24, -1500]} radius={130} colors={['#2a1440', '#a8452f', '#f0a46a']} surface="rock" air="#ff8f5a" seed={21} />
      <Asteroids />
      <Particles count={500} box={[120, 70, 120]} color="#cfdcff" size={0.07} drift={[0, 0, 1.5]} opacity={0.6} glow />
    </>
  );
}

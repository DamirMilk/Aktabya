import * as THREE from 'three';
import { fbm, Particles, Planet, ridge, Rocks, Scatter, smoothstep, Terrain, useGeometry, useShader, useSpots, Water, atmosphereGLSL } from '../../kit';

/** The route the camera takes, kept low and clear. */
const path = (z: number) => -6 + Math.sin(z * 0.02) * 9;

function height(x: number, z: number): number {
  const away = Math.abs(x - path(z));
  const dunes = ridge(x * 0.013 + 4, z * 0.02, 3) * 13 - 6;
  const ripples = Math.sin(x * 0.5 + fbm(x * 0.04, z * 0.04, 3) * 14 + z * 0.16) * 0.22;
  const basin = -5.5 * (1 - smoothstep(6, 30, away));
  const hills = smoothstep(50, 190, away) * (34 + fbm(x * 0.016, z * 0.016) * 46);
  return dunes * (0.3 + 0.7 * smoothstep(5, 45, away)) + ripples + basin + hills;
}

/** Glowing stalks that sway. Their bulbs light up in slow waves. */
function Glowstalks() {
  const spots = useSpots(1100, 40, (rand) => {
    const z = 60 - rand() * 210;
    const side = rand() > 0.5 ? 1 : -1;
    const x = path(z) + side * (5 + Math.pow(rand(), 1.7) * 42);
    const y = height(x, z);
    if (y < WATER - 0.4 || fbm(x * 0.07, z * 0.07, 3) < -0.02) return null;
    return { position: [x, y - 0.1, z], scale: 0.7 + rand() * rand() * 3, rotation: [(rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3] };
  });
  const geometry = useGeometry(() => {
    const points = [
      [0.05, 0], [0.025, 0.3], [0.018, 0.7], [0.03, 0.82], [0.085, 0.88], [0.1, 0.95], [0.06, 1.03], [0, 1.06],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(points, 8);
  });
  const material = useShader(() => ({
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vRay; varying float vUp, vPulse;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        float phase = dot(instanceMatrix[3].xz, vec2(.11, .07));
        w.x += sin(uTime * .9 + phase * 4.) * position.y * position.y * .12;
        vUp = position.y;
        vPulse = .45 + .55 * sin(uTime * .8 - phase * 3.);
        vRay = w.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vRay; varying float vUp, vPulse;
      ${atmosphereGLSL}
      void main(){
        vec3 c = mix(vec3(.03, .05, .07), vec3(.1, .95, .8) * (.7 + 2.6 * vPulse), smoothstep(.72, .92, vUp));
        gl_FragColor = vec4(haze(c, vRay), 1.);
      }`,
  }));
  return (
    <Scatter spots={spots} geometry={geometry}>
      <primitive object={material} attach="material" />
    </Scatter>
  );
}

const WATER = -5.6;

export default function AnotherPlanet() {
  const spires = (seed: number, count: number) => (rand: () => number) => {
    const i = Math.floor(rand() * count);
    const z = 30 - (i / count) * 330 - rand() * 14;
    const side = rand() > 0.5 ? 1 : -1;
    const x = path(z) + side * (26 + rand() * 95);
    const tall = 14 + rand() * rand() * 62;
    const thick = tall * (0.45 + rand() * 0.3) + 5;
    return { position: [x, height(x, z) - 2, z] as [number, number, number], scale: [thick, tall, thick] as [number, number, number], rotation: [0, rand() * 6 + seed, 0] as [number, number, number] };
  };
  const towersA = useSpots(22, 6, spires(1, 22));
  const towersB = useSpots(20, 17, spires(2, 20));
  const boulders = useSpots(240, 9, (rand) => {
    const z = 90 - rand() * 330;
    const x = path(z) + (rand() > 0.5 ? 1 : -1) * (8 + rand() * 80);
    const s = 0.3 + Math.pow(rand(), 3) * 3.6;
    return { position: [x, height(x, z) + s * 0.1, z], scale: [s * 1.2, s * 0.8, s], rotation: [rand(), rand() * 6, rand()] };
  });

  return (
    <>
      <Terrain height={height} size={[560, 640]} segments={[300, 340]} center={[0, -120]} flat="#9a4a33" steep="#5c2a2e" grain={0.5} bump={0.6} />
      <Water deep="#150c24" shallow="#3f2340" level={WATER} waves={0.04} center={[0, 0]} size={900} bed={height} />
      <Rocks kind="spire" spots={towersA} color="#7a3a30" seed={1} />
      <Rocks kind="spire" spots={towersB} color="#6a3131" seed={4} />
      <Rocks spots={boulders} color="#6d352f" seed={9} />
      <Glowstalks />
      <Planet
        position={[520, 620, -2100]}
        radius={430}
        colors={['#4a3a6a', '#a77f9a', '#f2cdb4']}
        air="#ffd0a8"
        ring={{ color: '#ffdcb8', inner: 1.3, outer: 2.1 }}
        tilt={[0.35, 0, 0.42]}
        veil={0.45}
        seed={6}
      />
      <Planet position={[-760, 560, -1900]} radius={62} colors={['#5a4058', '#b08a92', '#f4dccb']} surface="rock" veil={0.4} seed={2} />
      <Particles count={900} box={[90, 40, 90]} color="#ffc79a" size={0.07} drift={[2.2, 0.15, 0.8]} opacity={0.55} />
      <Particles count={160} box={[60, 16, 60]} color="#5ff5dc" size={0.16} drift={[0.2, 0.25, 0]} opacity={0.9} glow />
    </>
  );
}

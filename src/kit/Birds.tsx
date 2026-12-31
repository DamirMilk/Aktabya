import { useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, scareGLSL } from '../engine/atmosphere';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

interface Props {
  count?: number;
  /** Middle of the circle they fly. */
  center: [number, number, number];
  radius?: number;
  color?: string;
  /** Wingspan in metres. */
  size?: number;
  speed?: number;
}

/**
 * A loose flock going round in wide circles. A crash in the song (`react.motion`, `SCARE` in
 * engine/music.ts) hits it like a gust and scares it: every bird is knocked over, bolts its own way, then they gather again. Moves on the graphics card, so a hundred costs nothing.
 */
export function Birds({ count = 14, center, radius = 60, color = '#101312', size = 1.6, speed = 1 }: Props) {
  const geometry = useGeometry(() => {
    const g = new THREE.InstancedBufferGeometry();
    // Body plus two wings, bent halfway. z is forward.
    const v = [
      [0, 0, 0.35], [0.5, 0, 0.1], [0, 0, -0.2], [0.5, 0, 0.1], [1, 0, -0.25], [0.35, 0, -0.12],
      [0, 0, 0.35], [0, 0, -0.2], [-0.5, 0, 0.1], [-0.5, 0, 0.1], [-0.35, 0, -0.12], [-1, 0, -0.25],
    ].flat();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const rand = random(count * 7 + 3);
    const seeds = new Float32Array(count * 4).map(() => rand());
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    return g;
  }, [count]);

  const middle = useMemo(() => new THREE.Vector3(...center), [center[0], center[1], center[2]]);
  const material = useShader(
    () => ({
      side: THREE.DoubleSide,
      uniforms: {
        uCenter: { value: middle },
        uRadius: { value: radius },
        uSize: { value: size / 2 },
        uSpeed: { value: speed },
        uColor: { value: new THREE.Color(color) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform vec3 uCenter; uniform float uRadius, uSize, uSpeed, uTime;
        varying vec3 vRay;
        ${scareGLSL}
        // Where it is, ahead seconds from now, against the middle of the circle.
        vec3 flight(float ahead, out float panic, out float beats){
          float t = uTime + ahead;
          float r = uRadius * (.55 + .6 * seed.x);
          float a = seed.y * 1.6 + t * uSpeed * 5. / r * (.9 + .2 * seed.z);
          float gust = sin(t * .4 + seed.w * 20.);
          return vec3(cos(a) * r, (seed.w - .5) * uRadius * .35 + gust * 1.5, sin(a) * r) + scared(ahead, seed.xy, panic, beats);
        }
        void main(){
          float panic, beats, unused;
          vec3 at = flight(0., panic, beats);
          vec3 forward = normalize(flight(.05, unused, unused) - at);
          vec3 right = normalize(vec3(forward.z, 0., -forward.x) + 1e-5) + vec3(0., .35, 0.);
          vec3 p = position;
          // Flap for a while, then glide.
          float effort = max(smoothstep(-.3, .5, sin(uTime * .35 + seed.z * 30.)), panic);
          vec3 spin; float jolt;
          vec3 shove = blown(uCenter + at, seed.xy, 0., spin, jolt);
          p.y += abs(p.x) * jolt * .9;
          p.y += abs(p.x) * sin(uTime * (7. + 3. * seed.w) + seed.y * 40. + beats - abs(p.x) * 1.2) * (.6 + .3 * panic) * effort + abs(p.x) * .12;
          p = thrown(p, spin) * uSize;
          vec3 w = uCenter + at + shove + right * p.x + vec3(0., p.y, 0.) + forward * p.z;
          vRay = w - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vRay; uniform vec3 uColor;
        ${atmosphereGLSL}
        void main(){ gl_FragColor = vec4(haze(uColor, vRay), 1.); }`,
    }),
    [middle, radius, size, speed, color],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

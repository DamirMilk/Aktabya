import { useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

interface Props {
  /** Where it comes out. */
  position: [number, number, number];
  color?: string;
  opacity?: number;
  /** Metres it has travelled when it is gone: up, and along with the wind. */
  drift?: [number, number, number];
  /** Width of a puff when it starts and when it ends, in metres. */
  from?: number;
  to?: number;
  /** Box the puffs start in, for spray from a wide place. */
  spread?: [number, number, number];
  /** Seconds one puff lives. */
  life?: number;
  count?: number;
}

/** Soft puffs that rise, grow and thin out: chimney smoke, or the spray under a waterfall. */
export function Smoke({
  position,
  color = '#8d9593',
  opacity = 0.34,
  drift = [5, 15, -2],
  from = 0.7,
  to = 7,
  spread = [0.15, 0, 0.15],
  life = 16,
  count = 26,
}: Props) {
  const geometry = useGeometry(() => {
    const rand = random(count * 3 + 5);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    // Evenly spread over time, so the plume never has a hole in it.
    const seeds = Array.from({ length: count }, (_, i) => [(i + rand() * 0.5) / count, rand(), rand(), rand()]).flat();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    g.instanceCount = count;
    return g;
  }, [count]);
  const origin = useMemo(() => new THREE.Vector3(...position), [...position]);
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOrigin: { value: origin },
        uDrift: { value: new THREE.Vector3(...drift) },
        uSpread: { value: new THREE.Vector3(...spread) },
        uSizes: { value: new THREE.Vector2(from / 2, to / 2) },
        uLife: { value: life },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform vec3 uOrigin, uDrift, uSpread; uniform vec2 uSizes; uniform float uLife, uTime;
        varying vec2 vAt; varying vec3 vRay; varying vec2 vSeed; varying float vAge;
        void main(){
          float age = fract(seed.x + uTime / uLife);
          vec3 p = uOrigin + (seed.yzw - .5) * uSpread;
          p.y += uDrift.y * (1. - pow(1. - age, 1.6));
          p.xz += uDrift.xz * pow(age, 1.5);
          float size = mix(uSizes.x, uSizes.y, pow(age, .8)) * (.8 + .4 * seed.z);
          p.x += sin(age * 7. + uTime * .2 + seed.x * 6.) * size * .22;
          p.z += cos(age * 5. + uTime * .17 + seed.x * 9.) * size * .22;
          vAge = age; vAt = position.xy; vSeed = seed.zw * 40.;
          vec4 mv = viewMatrix * vec4(p, 1.);
          mv.xy += position.xy * size;
          vRay = (vec4(mv.xyz, 0.) * viewMatrix).xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vRay; varying vec2 vSeed; varying float vAge;
        uniform vec3 uColor; uniform float uOpacity;
        ${atmosphereGLSL}
        void main(){
          float n = vnoise(vec3(vAt * 1.4 + vSeed, uTime * .12)) * .6 + vnoise(vec3(vAt * 3.2 - vSeed, uTime * .2)) * .4;
          float a = smoothstep(1., .1, length(vAt) + (n - .5) * .7);
          a *= smoothstep(0., .08, vAge) * pow(1. - vAge, 1.4) * uOpacity * smoothstep(1., 8., length(vRay));
          gl_FragColor = vec4(haze(uColor * (.85 + .3 * vAt.y * max(uSunDir.y, 0.)), vRay), a);
        }`,
    }),
    [origin, color, opacity, from, to, life, ...drift, ...spread],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

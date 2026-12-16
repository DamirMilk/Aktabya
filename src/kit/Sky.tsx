import { useContext } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { WorldContext } from '../engine/worldContext';
import { useShader } from './useShader';

/** Gradient, sun, clouds and stars, all from the release's atmosphere. World adds it, you never have to. */
export function Sky() {
  const { atmosphere } = useContext(WorldContext)!;
  const { sky, sun } = atmosphere;

  const material = useShader(
    () => ({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uStars: { value: sky.stars ?? 0 },
        uClouds: { value: sky.clouds ?? 0 },
        uDisc: { value: sun.disc ?? 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){
          vDir = position;
          // Rotation only, so the sky is always infinitely far away.
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform float uStars, uClouds, uDisc;
        ${atmosphereGLSL}
        float starLayer(vec3 d, float scale, float amount){
          vec3 p = d * scale, i = floor(p), f = fract(p) - .5;
          float h = hash13(i);
          vec3 o = vec3(hash13(i + 7.1), hash13(i + 13.7), hash13(i + 29.3)) - .5;
          float r = length(f - o * .6);
          return step(1. - amount, h) * smoothstep(.16, 0., r) * (.35 + .65 * hash13(i + 3.3)) * (.8 + .2 * sin(uTime * 1.7 + h * 900.));
        }
        void main(){
          vec3 d = normalize(vDir);
          vec3 c = skyColor(d);
          float s = dot(d, uSunDir);
          if (uStars > 0.) {
            float up = uFogDensity > 0. ? smoothstep(-.02, .25, d.y) : 1.; // No air, no horizon: stars everywhere.
            c += uStars * up * (starLayer(d, 90., .03) * 1.6 + starLayer(d, 170., .035) * .8);
          }
          if (uDisc > 0.) {
            float size = .00035 * uDisc * uDisc;
            c += uSunColor * 9. * smoothstep(1. - size, 1. - size * .75, s);
          }
          if (uClouds > 0. && d.y > 0.) {
            vec2 p = d.xz / (d.y + .12);
            vec3 q = vec3(p * .9, uTime * .012);
            float n = fbm(q + fbm(q * 1.7) * .6);
            float cover = smoothstep(.62 - uClouds * .4, .9 - uClouds * .3, n) * smoothstep(0., .18, d.y);
            float lit = fbm(q + vec3(uSunDir.xz * .18, 0.)) ;
            vec3 cloud = mix(uHorizon * .82, vec3(1.) * .95 + uSunColor * .25, clamp(.5 + (n - lit) * 3., 0., 1.));
            c = mix(c, cloud, cover * .9);
          }
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
    [sky, sun],
  );

  return (
    <mesh material={material} frustumCulled={false} renderOrder={-1000}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

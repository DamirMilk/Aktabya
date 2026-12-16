import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

interface Props {
  /** Where each beam meets the ground, and how wide it is. */
  beams: { position: [number, number, number]; width: number }[];
  /** Metres from the ground to the gap in the leaves. */
  length?: number;
  opacity?: number;
  /** How high the light comes in at least, 0 to 1. A low sun would give beams that lie flat. */
  steep?: number;
}

/** Beams of light through gaps in a forest, coming from the world's sun. */
export function LightShafts({ beams, length = 30, opacity = 0.5, steep = 0.75 }: Props) {
  const geometry = useGeometry(() => {
    const rand = random(beams.length * 5 + 1);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('foot', new THREE.InstancedBufferAttribute(new Float32Array(beams.flatMap((b) => b.position)), 3));
    g.setAttribute('beam', new THREE.InstancedBufferAttribute(new Float32Array(beams.flatMap((b) => [b.width, rand()])), 2));
    g.instanceCount = beams.length;
    return g;
  }, [beams]);
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uLength: { value: length }, uOpacity: { value: opacity }, uSteep: { value: steep } },
      vertexShader: /* glsl */ `
        attribute vec3 foot; attribute vec2 beam;
        uniform vec3 uSunDir; uniform float uLength, uSteep;
        varying vec2 vAt; varying vec3 vRay; varying float vSeed;
        void main(){
          vec3 flat_ = normalize(vec3(uSunDir.x, 0., uSunDir.z) + 1e-5);
          float up = max(uSunDir.y, uSteep);
          vec3 axis = flat_ * sqrt(max(0., 1. - up * up)) + vec3(0., up, 0.);
          vec3 on = foot + axis * uLength * position.y;
          // Turned around its own axis until it faces the camera.
          vec3 side = normalize(cross(axis, cameraPosition - foot));
          vec3 w = on + side * position.x * beam.x * mix(.65, .4, position.y);
          vAt = position.xy; vSeed = beam.y;
          vRay = w - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vRay; varying float vSeed;
        uniform float uOpacity;
        ${atmosphereGLSL}
        void main(){
          float dist = length(vRay);
          // A few thinner rays inside each beam, coming and going as the leaves move.
          float rays = vnoise(vec3(vAt.x * 3.5 + vSeed * 40., uTime * .07, vSeed * 9.));
          float dust = vnoise(vec3(vAt.x * 2., vAt.y * 5. - uTime * .05, uTime * .04 + vSeed * 20.));
          float a = exp(-vAt.x * vAt.x * 5.) * smoothstep(1., .75, abs(vAt.x));
          a *= smoothstep(0., .18, vAt.y) * smoothstep(1., .45, vAt.y) * (.25 + 1.1 * rays) * (.55 + .6 * dust);
          a *= smoothstep(3., 16., dist) * exp(-dist * uFogDensity * .8) * uOpacity;
          gl_FragColor = vec4(mix(uHorizon, uSunColor, .6) * a, 1.);
        }`,
    }),
    [length, opacity, steep],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

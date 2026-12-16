import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useBuiltGeometry } from './buildQueue';
import type { Height } from './Terrain';
import { useShader } from './useShader';

interface Props {
  /** Average height of the cloud tops. */
  level: number;
  /** Finest part of the surface, put it where the camera is. */
  center: [x: number, z: number];
  size?: number;
  /** How far the tops rise and sink, in metres. */
  rise?: number;
  /** The ground, so peaks stick out softly instead of being cut off. */
  bed?: Height;
  /** Metres per second. */
  drift?: [x: number, z: number];
}

const POINTS = 200;

/** The top of the clouds, seen from a mountain. Its colours come from the world's sky and sun. */
export function CloudSea({ level, center, size = 7000, rise = 26, bed, drift = [1.6, 0.5] }: Props) {
  const geometry = useBuiltGeometry(
    function* () {
      const g = new THREE.PlaneGeometry(2, 2, POINTS, POINTS);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const air = new Float32Array(pos.count).fill(500);
      // Small cells near the centre, big ones at the horizon.
      const spread = (u: number) => (Math.abs(u) * 0.12 + Math.pow(Math.abs(u), 2.6) * 0.88) * Math.sign(u) * (size / 2);
      for (let i = 0; i < pos.count; i++) {
        const x = center[0] + spread(pos.getX(i));
        const z = center[1] + spread(pos.getZ(i));
        pos.setXYZ(i, x, level, z);
        if (bed && Math.hypot(x - center[0], z - center[1]) < 1500) air[i] = level - bed(x, z);
        if (i % 60 === 0) yield;
      }
      g.setAttribute('air', new THREE.BufferAttribute(air, 1));
      g.computeBoundingSphere();
      return g;
    },
    [level, size, bed, ...center],
  );
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uRise: { value: rise }, uLevel: { value: level }, uDrift: { value: new THREE.Vector2(...drift) } },
      vertexShader: /* glsl */ `
        attribute float air;
        uniform float uRise; uniform vec2 uDrift;
        varying vec3 vWorld; varying float vAir;
        ${atmosphereGLSL}
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          vec2 p = w.xz - uDrift * uTime;
          float h = vnoise(vec3(p * .0052, uTime * .012)) * .68 + vnoise(vec3(p * .0145, uTime * .02)) * .32;
          w.y += (h - .5) * 2. * uRise;
          vWorld = w.xyz; vAir = air + (h - .5) * 2. * uRise;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld; varying float vAir;
        uniform float uRise, uLevel; uniform vec2 uDrift;
        ${atmosphereGLSL}
        // The big shape again, as in the vertex shader, plus the small heads on top of it.
        float tops(vec2 p, float fine){
          float h = (vnoise(vec3(p * .0052, uTime * .012)) * .68 + vnoise(vec3(p * .0145, uTime * .02)) * .32) * uRise * 2.;
          float b = abs(vnoise(vec3(p * .034, uTime * .02)) * 2. - 1.), s = abs(vnoise(vec3(p * .083, uTime * .03)) * 2. - 1.);
          return h + ((1. - b) * .62 + (1. - s) * .25 + vnoise(vec3(p * .21, uTime * .04)) * .12) * uRise * .5 * fine;
        }
        void main(){
          vec3 ray = vWorld - cameraPosition;
          float dist = length(ray);
          vec3 d = ray / dist;
          vec2 p = vWorld.xz - uDrift * uTime;
          float fine = mix(1., .25, smoothstep(250., 2200., dist));
          float e = 2.5 + dist * .012;
          float h = tops(p, fine);
          vec3 n = normalize(vec3(h - tops(p + vec2(e, 0.), fine), e, h - tops(p + vec2(0., e), fine)));
          // Cloud lets light through: no side is ever really dark, and edges towards the sun glow.
          float lit = clamp(dot(n, uSunDir) * .6 + .4, 0., 1.);
          float valley = smoothstep(.35, 1.1, h / uRise);
          vec3 shade = mix(uZenith, uHorizon, .45) * mix(.62, .95, valley);
          vec3 light = uHorizon * .55 + uSunColor * .5;
          vec3 c = mix(shade, light, lit * lit * mix(.6, 1., valley));
          c += uSunColor * uSunGlow * .35 * pow(max(dot(d, uSunDir), 0.), 8.) * valley;
          // Into the sky at the horizon, by distance alone: this is above the fog.
          c = mix(c, skyColor(vec3(d.x, max(d.y, 0.), d.z)), 1. - exp(-pow(dist / 2600., 1.6)));
          float a = smoothstep(-4., 26., vAir + (h / uRise - 1.) * 8.);
          a *= smoothstep(3., 55., dist);
          // Seen from below there is only fog.
          a *= smoothstep(-14., 12., cameraPosition.y - uLevel);
          gl_FragColor = vec4(c, a);
        }`,
    }),
    [level, rise, ...drift],
  );
  return geometry && <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

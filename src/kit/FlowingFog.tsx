import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useBuiltGeometry } from './buildQueue';
import { random } from './noise';
import type { Height } from './Terrain';
import { useShader } from './useShader';

interface Props {
  /** The ground it runs over. */
  height: Height;
  center: [x: number, z: number];
  size: [width: number, depth: number];
  /** Where it flows to, on the map, in metres per second. */
  flow?: [x: number, z: number];
  /** How thick the layer is, in metres. */
  thick?: number;
  opacity?: number;
  /** Puffs. They are big and overlap, so this is what it costs to draw. */
  count?: number;
}

const GRID = 96;

/** Fog that pours over the ground like a slow river: over a ridge, down the other side. */
export function FlowingFog({ height, center, size, flow = [2, 0], thick = 12, opacity = 0.4, count = 90 }: Props) {
  const geometry = useBuiltGeometry(
    function* () {
      // The ground as a small texture, so every pixel of fog knows how far above it it is. That is
      // what lets it fade out where it touches the rock instead of being cut off there.
      const ground = new Uint16Array(GRID * GRID);
      let low = Infinity;
      const heights: number[] = [];
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++) {
          const y = height(center[0] + (i / (GRID - 1) - 0.5) * size[0], center[1] + (j / (GRID - 1) - 0.5) * size[1]);
          heights.push(y);
          low = Math.min(low, y);
        }
        yield;
      }
      heights.forEach((y, i) => (ground[i] = THREE.DataUtils.toHalfFloat(y - low)));
      const texture = new THREE.DataTexture(ground, GRID, GRID, THREE.RedFormat, THREE.HalfFloatType);
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      material.uniforms.uGroundMap.value = texture;
      material.uniforms.uLow.value = low;

      const rand = random(count * 3 + 1);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      const seeds = Array.from({ length: count }, (_, i) => [(i + rand()) / count, rand(), rand(), rand()]).flat();
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
      g.instanceCount = count;
      g.addEventListener('dispose', () => texture.dispose());
      return g;
    },
    [height, count, ...center, ...size],
  );
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uGroundMap: { value: null },
        uLow: { value: 0 },
        uCenter: { value: new THREE.Vector2(...center) },
        uArea: { value: new THREE.Vector2(...size) },
        uFlow: { value: new THREE.Vector2(...flow) },
        uThick: { value: thick },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform sampler2D uGroundMap; uniform vec2 uCenter, uArea, uFlow; uniform float uLow, uThick, uTime;
        varying vec2 vAt, vRim; varying vec3 vWorld; varying float vSeed;
        float ground(vec2 p){ return uLow + texture2D(uGroundMap, (p - uCenter) / uArea + .5).r; }
        void main(){
          // Round and round through the area; the rim hides where a puff starts over.
          vec2 p = fract(seed.yz + uFlow * uTime * (.8 + .4 * seed.w) / uArea) - .5;
          vRim = p;
          p = uCenter + p * uArea;
          vec2 along = normalize(uFlow + 1e-5);
          float size = uThick * (1.5 + 1.3 * seed.w);
          // Smoothed along the way, so a puff rolls over a crest instead of hopping.
          float y = (ground(p) * 2. + ground(p + along * size * .6) + ground(p - along * size * .6)) / 4.;
          vec3 w = vec3(p.x, max(y, ground(p)) + uThick * (.1 + .45 * seed.x), p.y);
          vec4 mv = viewMatrix * vec4(w, 1.);
          float roll = (seed.x - .5) * .5;
          mv.xy += mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * (position.xy * vec2(size * 1.5, size * .62));
          vWorld = (vec4(mv.xyz, 0.) * viewMatrix).xyz + cameraPosition;
          vAt = position.xy; vSeed = seed.x * 50. + seed.y * 13.;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt, vRim; varying vec3 vWorld; varying float vSeed;
        uniform sampler2D uGroundMap; uniform vec2 uCenter, uArea, uFlow; uniform float uLow, uThick, uOpacity;
        ${atmosphereGLSL}
        void main(){
          float r = length(vAt);
          if (r > 1.) discard;
          vec3 ray = vWorld - cameraPosition;
          float dist = length(ray);
          vec3 d = ray / dist;
          vec3 q = vec3(vAt * vec2(1.6, 1.1) + vSeed, uTime * .045 + vSeed);
          float n = vnoise(q) * .55 + vnoise(q * 2.3 + 7.) * .3 + vnoise(q * 5.1) * .15;
          float a = smoothstep(1., .15, r + (n - .5) * .75) * smoothstep(.2, .7, n + .18);
          float clear = vWorld.y - uLow - texture2D(uGroundMap, (vWorld.xz - uCenter) / uArea + .5).r;
          a *= smoothstep(-.5, uThick * .5, clear);
          vec2 rim = smoothstep(vec2(.5), vec2(.34), abs(vRim));
          a *= rim.x * rim.y * smoothstep(6., 40., dist) * uOpacity;
          gl_FragColor = vec4(haze(skyColor(normalize(vec3(d.x, max(d.y, .04), d.z))) * (.92 + .12 * vAt.y), ray), a);
        }`,
    }),
    [thick, opacity, ...center, ...size, ...flow],
  );
  return geometry && <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

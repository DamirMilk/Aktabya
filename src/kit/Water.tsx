import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import type { Height } from './Terrain';
import { useBuiltGeometry } from './buildQueue';
import { useShader } from './useShader';

interface Props {
  deep: string;
  shallow?: string;
  level?: number;
  /** 0 = mirror, 1 = open sea. */
  waves?: number;
  /** Finest part of the surface, put it where the camera is. */
  center?: [x: number, z: number];
  size?: number;
  /** An even sheet of this width and depth around `center`, for a river or a lake, instead of a sea to the horizon. */
  area?: [width: number, depth: number];
  /** The ground under the water. Give it to get clear shallows and foam along the shore. */
  bed?: Height;
}

/** Metres between two points of an `area`. */
const CELL = 2;

/** Water that reflects the sky and the sun of the release. */
export function Water({ deep, shallow = deep, level = 0, waves = 0.5, center = [0, 0], size = 3000, area, bed }: Props) {
  const geometry = useBuiltGeometry(function* () {
    if (area) {
      const g = new THREE.PlaneGeometry(area[0], area[1], Math.ceil(area[0] / CELL), Math.ceil(area[1] / CELL));
      g.rotateX(-Math.PI / 2);
      g.translate(center[0], level, center[1]);
      const pos = g.attributes.position;
      const depth = new Float32Array(pos.count).fill(50);
      for (let i = 0; bed && i < pos.count; i++) {
        depth[i] = level - bed(pos.getX(i), pos.getZ(i));
        if (i % 200 === 0) yield;
      }
      g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
      return g;
    }
    const n = bed ? 300 : 120;
    const g = new THREE.PlaneGeometry(2, 2, n, n);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const depth = new Float32Array(pos.count).fill(50);
    // Small cells near the centre, big ones at the horizon.
    const spread = (u: number) => Math.sign(u) * u * u * (size / 2);
    for (let i = 0; i < pos.count; i++) {
      const x = center[0] + spread(pos.getX(i));
      const z = center[1] + spread(pos.getZ(i));
      pos.setXYZ(i, x, level, z);
      // Further out nobody can tell shallow from deep.
      if (bed && Math.abs(x - center[0]) < 450 && Math.abs(z - center[1]) < 450) depth[i] = level - bed(x, z);
      if (i % (n + 1) === 0) yield;
    }
    g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    g.computeBoundingSphere();
    return g;
  }, [bed, level, size, center[0], center[1], area?.[0], area?.[1]]);

  const material = useShader(
    () => ({
      transparent: !!bed,
      uniforms: {
        uDeep: { value: new THREE.Color(deep) },
        uShallow: { value: new THREE.Color(shallow) },
        uWaves: { value: waves },
      },
      vertexShader: /* glsl */ `
        attribute float depth;
        varying vec3 vWorld; varying float vDepth;
        uniform float uWaves, uTime;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          float swell = sin(w.x * .045 + w.z * .07 + uTime * .7) + .6 * sin(w.x * -.09 + w.z * .05 + uTime * .95);
          w.y += swell * .22 * uWaves * smoothstep(.2, 4., depth);
          vWorld = w.xyz; vDepth = depth;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld; varying float vDepth;
        uniform vec3 uDeep, uShallow; uniform float uWaves;
        ${atmosphereGLSL}
        float ripples(vec2 p){
          float t = uTime;
          return vnoise(vec3(p * .22 + vec2(t * .12, t * .05), t * .12)) * 1.6
               + vnoise(vec3(p * .75 - vec2(t * .2, t * .31), t * .3)) * .6
               + vnoise(vec3(p * 2.6 + vec2(t * .5, -t * .4), t * .6)) * .2;
        }
        // Rings that spread from where the song's kicks land (uKickAge, ringingAt in engine/music.ts):
        // each kick in a few cells of a 24 m grid, other cells for every kick. The slope of the water.
        vec2 rings(vec2 p){
          vec2 slope = vec2(0.);
          vec2 cell0 = floor(p / 24. - .5);
          for (int k = 0; k < 4; k++) {
            float age = uKickAges[k];
            float s = uKickStrengths[k];
            if (age > 1.5 || s <= 0.) continue;
            float front = .8 + age * 7.;
            for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) {
              vec2 cell = cell0 + vec2(i, j);
              float id = uKickIds[k];
              if (hash13(vec3(cell, id)) > .5) continue;
              vec2 jitter = vec2(hash13(vec3(cell, id + 101.)), hash13(vec3(cell, id + 211.))) - .5;
              vec2 d = p - (cell + .5 + jitter * .33) * 24.;
              float r = length(d) + 1e-3;
              float x = r - front;
              slope += d / r * cos(x * 2.4) * exp(-x * x / 1.4) * exp(-age * 2.) * min(1., age / .01) * smoothstep(11., 5., r) * s;
            }
          }
          return slope;
        }
        void main(){
          vec3 ray = vWorld - cameraPosition;
          float dist = length(ray);
          vec3 v = -ray / dist;
          // Detail fades with distance; what is left averages into a longer glitter path.
          float detail = (.15 + uWaves) * mix(1., .22, smoothstep(10., 400., dist));
          float e = .12 + dist * .004;
          float h = ripples(vWorld.xz);
          vec2 ring = uKickAges[0] < 1.5 ? rings(vWorld.xz) * .35 * mix(1., .3, smoothstep(30., 200., dist)) : vec2(0.);
          vec3 n = normalize(vec3(
            (h - ripples(vWorld.xz + vec2(e, 0.))) / e * detail * .28 - ring.x, 1.,
            (h - ripples(vWorld.xz + vec2(0., e))) / e * detail * .28 - ring.y));
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          float fresnel = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
          float clear = exp(-max(vDepth, 0.) * .32);
          vec3 body = mix(uDeep, uShallow, clear) * (.35 + .65 * max(uSunDir.y, 0.) + .25 * h);
          vec3 c = mix(body, skyColor(r), fresnel);
          float spec = max(dot(r, uSunDir), 0.);
          c += uSunColor * (pow(spec, 700.) * 14. + pow(spec, 90.) * .5) * step(0., uSunDir.y);
          float alpha = 1.;
          if (vDepth < 49.) {
            // Two lines of foam rolling up the beach.
            float roll = fract(vDepth * .55 + uTime * .11);
            float lace = fbm(vec3(vWorld.xz * .9, uTime * .15));
            float foam = smoothstep(.72, 1., roll) * smoothstep(2.4, .1, vDepth) + smoothstep(.45, .0, vDepth);
            foam *= smoothstep(.34, .62, lace) * smoothstep(0., .4, uWaves);
            c = mix(c, vec3(.95) * (.6 + .5 * max(uSunDir.y, 0.)), clamp(foam, 0., 1.) * .85);
            alpha = smoothstep(-.05, .35, vDepth) * mix(1., .55, clear) + foam * .5;
          }
          gl_FragColor = vec4(haze(c, ray), clamp(alpha, 0., 1.));
        }`,
    }),
    [deep, shallow, waves, bed],
  );

  return geometry && <mesh geometry={geometry} material={material} />;
}

import * as THREE from 'three';
import { atmosphereGLSL, musicGLSL, surgeGLSL } from '../engine/atmosphere';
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
  /** The ground under the water. Give it to get clear shallows and foam along the shore. */
  bed?: Height;
}

/** A sea to the horizon that reflects the sky and the sun of the release. For a lake or a river there is `Lake`. */
export function Water({ deep, shallow = deep, level = 0, waves = 0.5, center = [0, 0], size = 3000, bed }: Props) {
  const geometry = useBuiltGeometry(function* () {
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
  }, [bed, level, size, center[0], center[1]]);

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
        ${musicGLSL}
        ${surgeGLSL}
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          float swell = sin(w.x * .045 + w.z * .07 + uTime * .7) + .6 * sin(w.x * -.09 + w.z * .05 + uTime * .95);
          w.y += swell * .22 * uWaves * smoothstep(.2, 4., depth) + surge(w.xz).x * smoothstep(0., 1.5, depth);
          vWorld = w.xyz; vDepth = depth;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld; varying float vDepth;
        uniform vec3 uDeep, uShallow; uniform float uWaves;
        ${atmosphereGLSL}
        ${surgeGLSL}
        float ripples(vec2 p){
          float t = uTime;
          return vnoise(vec3(p * .22 + vec2(t * .12, t * .05), t * .12)) * 1.6
               + vnoise(vec3(p * .75 - vec2(t * .2, t * .31), t * .3)) * .6
               + vnoise(vec3(p * 2.6 + vec2(t * .5, -t * .4), t * .6)) * .2;
        }
        void main(){
          vec3 ray = vWorld - cameraPosition;
          float dist = length(ray);
          vec3 v = -ray / dist;
          // Detail fades with distance; what is left averages into a longer glitter path.
          float detail = (.15 + uWaves) * mix(1., .22, smoothstep(10., 400., dist));
          float e = .12 + dist * .004;
          float h = ripples(vWorld.xz);
          // The wave of the song's ride; it dies on the shore, and roughens the water it lifts.
          vec3 wave = surge(vWorld.xz) * smoothstep(0., 1.5, vDepth);
          vec2 lean = wave.yz * mix(1., .5, smoothstep(60., 300., dist));
          detail *= 1. + max(wave.x, 0.);
          vec3 n = normalize(vec3(
            (h - ripples(vWorld.xz + vec2(e, 0.))) / e * detail * .28 - lean.x, 1.,
            (h - ripples(vWorld.xz + vec2(0., e))) / e * detail * .28 - lean.y));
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

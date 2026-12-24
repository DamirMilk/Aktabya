import * as THREE from 'three';
import { atmosphereGLSL, roughSkyGLSL } from '../engine/atmosphere';
import { rippleTexture } from './ripples';
import { useGeometry, useShader } from './useShader';

interface Props {
  /** The middle of the stream, downhill. Two points close together with a drop between them make a step. */
  path: [x: number, y: number, z: number][];
  width: number;
  deep?: string;
  foam?: string;
  /** Metres per second on the level. It runs faster where it falls. */
  speed?: number;
  /** It lies on a lake or river of its own height, which shows wherever it is not white. */
  over?: boolean;
}

const STEP = 0.35;

/** Fast shallow water: a weir, rapids, a mountain stream. Foam comes from the drops in its path. */
export function WhiteWater({ path, width, deep = '#1c2625', foam = '#c9d2cf', speed = 1.3, over = false }: Props) {
  const geometry = useGeometry(() => {
    // Even steps along the path, then rounded off a little, so water bends over an edge.
    let line: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = new THREE.Vector3(...path[i]);
      const b = new THREE.Vector3(...path[i + 1]);
      const steps = Math.max(1, Math.round(a.distanceTo(b) / STEP));
      for (let s = 0; s < steps; s++) line.push(a.clone().lerp(b, s / steps));
    }
    line.push(new THREE.Vector3(...path[path.length - 1]));
    for (let pass = 0; pass < 2; pass++) {
      line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : p.clone().multiplyScalar(2).add(line[i - 1]).add(line[i + 1]).divideScalar(4)));
    }

    const across = Math.max(6, Math.ceil(width / 0.8));
    const v: number[] = [];
    const flow: number[] = [];
    const index: number[] = [];
    let white = 0;
    let run = 0;
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const level = Math.max(1e-3, Math.hypot(b.x - a.x, b.z - a.z));
      const steep = Math.max(0, (a.y - b.y) / level);
      white = Math.max(Math.min(1, steep * 1.6), white * 0.965); // Foam lingers below a drop.
      if (i > 0) run += p.distanceTo(line[i - 1]) / (1 + Math.min(3, steep) * 0.6);
      for (let j = 0; j <= across; j++) {
        const u = j / across - 0.5;
        v.push(p.x - ((b.z - a.z) / level) * u * width, p.y, p.z + ((b.x - a.x) / level) * u * width);
        flow.push(u * width, run, white, Math.abs(u) * 2);
      }
    });
    const row = across + 1;
    for (let i = 0; i < line.length - 1; i++) {
      for (let j = 0; j < across; j++) {
        const k = i * row + j;
        index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, [path, width]);

  const material = useShader(
    () => ({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { uDeep: { value: new THREE.Color(deep) }, uFoam: { value: new THREE.Color(foam) }, uSpeed: { value: speed }, uOver: { value: over ? 1 : 0 }, tRipples: { value: rippleTexture() } },
      vertexShader: /* glsl */ `
        attribute vec4 flow;
        varying vec4 vFlow; varying vec3 vRay, vNormal_;
        uniform float uTime, uSpeed;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          w.y += sin(flow.x * 2.1 + flow.y * 1.7 - uTime * uSpeed * 1.7) * .035 * (1. + flow.z);
          vFlow = flow; vRay = w.xyz - cameraPosition;
          vNormal_ = mat3(modelMatrix) * normal;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vFlow; varying vec3 vRay, vNormal_;
        uniform vec3 uDeep, uFoam; uniform float uSpeed;
        uniform sampler2D tRipples; uniform float uOver;
        ${atmosphereGLSL}
        ${roughSkyGLSL}
        void main(){
          float dist = length(vRay);
          vec3 v = -vRay / dist;
          vec2 p = vec2(vFlow.x, vFlow.y - uTime * uSpeed);
          float white = vFlow.z;
          // Ripples drawn out along the current, rougher where it falls.
          vec4 big = texture2D(tRipples, p * vec2(1., .55) / 6.5), small = texture2D(tRipples, p.yx * vec2(.7, 1.) / 2.7 + .37);
          float steep = .1 + .22 * white;
          vec2 slope = steep * (big.yx + .7 * small.xy);
          float hidden = 1e-4 + steep * steep * .7 * max(big.z + big.w - dot(big.xy, big.xy) + .5 * (small.z + small.w - dot(small.xy, small.xy)), 0.);
          // Foam: streaks along the current, torn into lace, with the grain of bubbles.
          float streaks = vnoise(vec3(p.x * 2.4, p.y * .35, 1.)) * .55 + vnoise(vec3(p.x * 6.5, p.y * .9, 5.)) * .45;
          float lace = fbm(vec3(p * vec2(2.6, 1.7) + slope * 3., uTime * .35));
          float grain = vnoise(vec3(p * 11., uTime * .9)) * .6 + vnoise(vec3(p * 27., uTime * 1.3)) * .4;
          float foam = smoothstep(0., .3, streaks * .5 + lace * .75 + grain * .22 - 1.12 + .72 * white);
          foam = max(foam, smoothstep(.6, 1., vFlow.w + (lace - .5) * .6) * .45 * grain * smoothstep(.02, .2, white));
          vec3 up = normalize(vNormal_) * sign(vNormal_.y + 1e-4);
          vec3 n = normalize(up + vec3(-slope.x, 0., -slope.y));
          float fresnel = roughFresnel(dot(n, v), sqrt(hidden));
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          vec3 light = uHorizon * .7 + uSunColor * max(dot(n, uSunDir), 0.) * .2;
          vec3 c = mix(mix(uDeep * .35, roughSky(r, hidden + .02), fresnel), uFoam * light * (.6 + .5 * grain), foam * .85);
          float edge = smoothstep(1., .8, vFlow.w + (lace - .5) * .4);
          // Over other water only what is white of it.
          float body = uOver > .5 ? smoothstep(.12, .5, white) * .7 : .85;
          gl_FragColor = vec4(haze(c, vRay), edge * mix(body, 1., foam));
        }`,
    }),
    [deep, foam, speed, over],
  );
  return <mesh geometry={geometry} material={material} />;
}

import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useGeometry, useShader } from './useShader';

interface Props {
  /** The middle of the stream, downhill. Two points close together with a drop between them make a step. */
  path: [x: number, y: number, z: number][];
  width: number;
  deep?: string;
  foam?: string;
  /** Metres per second on the level. It runs faster where it falls. */
  speed?: number;
}

const STEP = 0.35;

/** Fast shallow water: a weir, rapids, a mountain stream. Foam comes from the drops in its path. */
export function WhiteWater({ path, width, deep = '#1c2625', foam = '#c9d2cf', speed = 1.3 }: Props) {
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
      uniforms: { uDeep: { value: new THREE.Color(deep) }, uFoam: { value: new THREE.Color(foam) }, uSpeed: { value: speed } },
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
        ${atmosphereGLSL}
        void main(){
          float dist = length(vRay);
          vec3 v = -vRay / dist;
          vec2 p = vec2(vFlow.x, vFlow.y - uTime * uSpeed);
          // Threads along the current, and lumps of foam riding on it.
          float threads = vnoise(vec3(p.x * 3.2, p.y * .55, 1.)) * .6 + vnoise(vec3(p.x * 8., p.y * 1.3, 5.)) * .4;
          float lumps = fbm(vec3(p * vec2(1.3, .8), uTime * .25));
          float white = vFlow.z;
          float foam = smoothstep(.78 - .62 * white, 1.05 - .5 * white, threads * .6 + lumps * .7);
          foam = max(foam, smoothstep(.55, 1., vFlow.w + (lumps - .5) * .5) * .5 * smoothstep(.02, .2, white));
          vec3 n = normalize(normalize(vNormal_) * sign(vNormal_.y + 1e-4) + vec3(threads - .5, 0., lumps - .5) * .5);
          float fresnel = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          vec3 light = uHorizon * .75 + uSunColor * max(dot(n, uSunDir), 0.) * .25;
          vec3 c = mix(mix(uDeep * .8, skyColor(r), fresnel), uFoam * light * (.75 + .4 * lumps), foam);
          float edge = smoothstep(1., .82, vFlow.w + (lumps - .5) * .25);
          gl_FragColor = vec4(haze(c, vRay), edge * mix(.8, 1., foam));
        }`,
    }),
    [deep, foam, speed],
  );
  return <mesh geometry={geometry} material={material} />;
}

import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noiseGLSL } from '../../engine/atmosphere';
import { journey } from '../../engine/journey';
import { createRock, random, smoothstep, useGeometry, useShader, useWorldFrame } from '../../kit';
import { asPainted, edgeGLSL } from './paint';
import { ringed } from './ringed';
import { WINDOW } from './window';

/** Far enough in front of the wall that nothing passes into the hall. */
const NEAREST = 14;
const DEEP = 640;

/** The rocks' paints, lightest first, and the ink around them. */
const LIGHT = '#bda992';
const HALF = '#8b7969';
const SHADE = '#3d3743';
const DARK = '#211d28';
const CREASE = '#120f15';
const INK = '#0c0910';

/** `createRock`, and how deep every point lies in a hollow (`cave`, 0 to 1), for the ink in the creases. */
function createPaintedRock(seed: number) {
  const g = createRock(seed, 6);
  const at = g.attributes.position;
  const normal = g.attributes.normal;
  const index = g.index!;
  // Every point's average over the points around it.
  const around = (value: (i: number) => number) => {
    const sum = new Float32Array(at.count);
    const n = new Float32Array(at.count);
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index.getX(i + k);
        sum[a] += value(index.getX(i + ((k + 1) % 3)));
        n[a] += 1;
      }
    }
    return sum.map((s, i) => s / Math.max(n[i], 1));
  };
  // Smoothed over a wide patch first, so only the big hollows count and not every dent.
  const wide = [at.getX.bind(at), at.getY.bind(at), at.getZ.bind(at)].map((get) => {
    let v = around(get);
    for (let k = 0; k < 5; k++) v = around((i) => v[i]);
    return v;
  });
  const cave = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    // Where the patch around it stands higher than it does, it lies in a hollow.
    const up = (wide[0][i] - at.getX(i)) * normal.getX(i) + (wide[1][i] - at.getY(i)) * normal.getY(i) + (wide[2][i] - at.getZ(i)) * normal.getZ(i);
    cave[i] = Math.min(Math.max(up / 0.05, 0), 1);
  }
  g.setAttribute('cave', new THREE.BufferAttribute(cave, 1));
  return g;
}

/**
 * Painted stone: a few flat tones with hard edges, as an anime background has. The rock is cut into
 * planes that each catch the light as one; they belong to the rock (worked out in its own space), so
 * they turn with it instead of swimming over it. `fine` leaves the planes out, for pebbles.
 */
function useStone(fine: boolean) {
  return useShader(() => ({
    defines: fine ? {} : { PLANES: 1 },
    uniforms: {
      uLight: { value: asPainted(LIGHT) },
      uHalf: { value: asPainted(HALF) },
      uShade: { value: asPainted(SHADE) },
      uDark: { value: asPainted(DARK) },
      uCrease: { value: asPainted(CREASE) },
    },
    vertexShader: /* glsl */ `
      attribute float cave;
      uniform vec3 uSunDir;
      varying vec3 vAt, vNormalL;
      varying float vCave, vFar;
      flat varying vec3 vSun;
      flat varying float vSeed;
      void main(){
        vAt = position;
        vNormalL = normal;
        vCave = cave;
        vSeed = float(gl_InstanceID % 97) * 3.7;
        // The sun as the rock sees it, so the planes are lit in the rock's own space.
        mat3 m = mat3(instanceMatrix);
        vec3 size2 = max(vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])), 1e-8);
        vSun = normalize((uSunDir * m) / size2);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        vFar = smoothstep(60., 330., length(w.xyz - cameraPosition));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uHalf, uShade, uDark, uCrease;
      varying vec3 vAt, vNormalL;
      varying float vCave, vFar;
      flat varying vec3 vSun;
      flat varying float vSeed;
      ${noiseGLSL}
      ${edgeGLSL}
      void main(){
        vec3 n = normalize(vNormalL);
        float worn = 0.;
        #ifdef PLANES
          vec3 p = vAt * 1.75 + vSeed;
          // Bent first, so the planes' edges are drawn by hand and not by ruler.
          p += (vec3(vnoise(p * 2.3), vnoise(p * 2.3 + 31.), vnoise(p * 2.3 + 67.)) - .5) * .75;
          vec3 cell = floor(p), near = vec3(0.);
          float best = 9.;
          for (int i = 0; i < 27; i++) {
            vec3 c = cell + vec3(i % 3, (i / 3) % 3, i / 9) - 1.;
            vec3 o = c + vec3(hash13(c), hash13(c + 57.), hash13(c + 113.)) - p;
            float d = dot(o, o);
            if (d < best) { best = d; near = c; }
          }
          n = normalize(n + (vec3(hash13(near + 9.), hash13(near + 23.), hash13(near + 41.)) - .5) * 1.);
          worn = (vnoise(vAt * 5. + vSeed) - .5) * .3;
        #endif
        float lit = dot(n, vSun) + worn - .12 * vFar;
        vec3 c = mix(uDark, uShade, edge(-.12, lit));
        c = mix(c, uHalf, edge(.15, lit));
        c = mix(c, uLight, edge(.48, lit));
        // Ink in the hollows.
        c = mix(c, uCrease, edge(.62, vCave + worn));
        // Far ones sink into their own shadow, as cut-outs against the clouds.
        c = mix(c, c * .42, vFar);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
}

/** The ink around a rock: the rock again, a little bigger and inside out. Thicker on near ones, uneven like a drawn line. */
function useInk() {
  return useShader(() => ({
    side: THREE.BackSide,
    uniforms: { uInk: { value: asPainted(INK) } },
    vertexShader: /* glsl */ `
      ${noiseGLSL}
      void main(){
        mat3 m = mat3(instanceMatrix);
        vec3 size2 = max(vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])), 1e-8);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        vec3 n = normalize(m * (normal / size2));
        float away = length(w.xyz - cameraPosition);
        // As an angle, so it is as thick on the screen wherever the rock is.
        float thick = mix(.0009, .0032, smoothstep(.01, .16, sqrt(size2.x) / away)) * (.55 + .9 * vnoise(position * 2.6 + 5.));
        w.xyz += n * away * thick;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main(){ gl_FragColor = vec4(uInk, 1.); }`,
  }));
}

interface Props {
  count: number;
  seed: number;
  size: (r: number) => number;
  spread: number;
  /** Big ones: cut into planes, with ink around them. */
  drawn?: boolean;
}

/** Rocks streaming towards the ship and past it, each tumbling, and back to the far end when past. */
function Rocks({ count, seed, size, spread, drawn = false }: Props) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const ink = useRef<THREE.InstancedMesh>(null);
  const geometry = useGeometry(() => createPaintedRock(seed), [seed]);
  const stone = useStone(!drawn);
  const line = useInk();
  const flown = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const rocks = useMemo(() => {
    const rand = random(seed);
    return Array.from({ length: count }, () => {
      const s = size(rand());
      // A flat belt, a little tilted, open along the ship's own way: none may touch the window.
      let x = 0;
      let y = 0;
      do {
        x = (rand() - 0.5) * 2 * spread;
        y = (rand() - 0.5) * 90 + x * 0.12;
      } while (Math.hypot(x, y) < WINDOW.radius + 12 + s * 1.6);
      return { x, y, z: rand() * DEEP, s, flat: 0.6 + rand() * 0.4, turn: [rand() * 6, rand() * 6], spin: (rand() - 0.5) * 0.5 };
    });
  }, [count, seed, spread, size]);

  useLayoutEffect(() => {
    // They move every frame, so bounds worked out once would be wrong.
    ref.current.frustumCulled = false;
    if (!ink.current) return;
    ink.current.frustumCulled = false;
    // The ink sits where the rocks are: one list of places for both.
    ink.current.instanceMatrix = ref.current.instanceMatrix;
  }, [geometry, count]);

  useWorldFrame(({ dt }) => {
    const { at } = ringed;
    const show = ringed.uShow.value;
    ref.current.visible = show > 0;
    if (ink.current) ink.current.visible = show > 0;
    if (show <= 0) return;
    const rush = 1 - smoothstep(-0.12, 0.02, at) + smoothstep(0.84, 0.95, at);
    flown.current += dt * (16 + 150 * rush) * (journey.reducedMotion ? 0.08 : 1);
    rocks.forEach((r, i) => {
      const ahead = DEEP - ((r.z + flown.current) % DEEP);
      dummy.position.set(r.x, WINDOW.middle + r.y, -NEAREST - r.s * 1.6 - ahead);
      dummy.rotation.set(r.turn[0] + flown.current * r.spin * 0.05, r.turn[1] + flown.current * r.spin * 0.03, 0);
      // Out of nothing at the far end, never popping up.
      const s = r.s * show * smoothstep(DEEP, DEEP * 0.75, ahead);
      dummy.scale.set(s, s * r.flat, s);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={ref} args={[geometry, stone, count]} />
      {drawn && <instancedMesh ref={ink} args={[geometry, line, count]} />}
    </>
  );
}

const boulder = (r: number) => 0.6 + Math.pow(r, 4) * 11;
const pebble = (r: number) => 0.15 + r * 0.5;

/** The asteroid belt. Ink only around the 200 big ones: around all 800 it would cost half a million triangles nobody sees. */
export function Belt() {
  return (
    <>
      <Rocks count={200} seed={12} size={boulder} spread={170} drawn />
      <Rocks count={600} seed={5} size={pebble} spread={190} />
    </>
  );
}

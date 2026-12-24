import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atmosphereGLSL, scareGLSL } from '../engine/atmosphere';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

/** Where a crow sits: under its feet, and which way it looks (0 is towards +z, turning towards +x). */
export interface Perch {
  position: [number, number, number];
  turn: number;
}

interface Props {
  perches: Perch[];
  color?: string;
  /** Metres from beak to tail. */
  size?: number;
  seed?: number;
}

/** Body, wing or leg: what the shader does with it. */
const BODY = 0;
const WING = 1;
const LEG = 2;

/** One crow, 1 unit from beak to tail, standing on y = 0 and looking along z. `folded` is where its wings are at rest. */
function createCrow(): THREE.BufferGeometry {
  const part = (g: THREE.BufferGeometry, kind: number, folded?: number[]) => {
    const flat = g.index ? g.toNonIndexed() : g;
    const position = flat.attributes.position as THREE.BufferAttribute;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', position);
    out.setAttribute('folded', folded ? new THREE.Float32BufferAttribute(folded, 3) : position.clone());
    out.setAttribute('part', new THREE.Float32BufferAttribute(new Array(position.count).fill(kind), 1));
    return out;
  };
  const tail = new THREE.BoxGeometry(0.1, 0.02, 0.34).translate(0, 0.17, -0.34);
  const ends = tail.attributes.position;
  for (let i = 0; i < ends.count; i++) if (ends.getZ(i) < -0.4) ends.setX(i, ends.getX(i) * 1.6);

  // From the shoulder to the tip, the front edge and the back edge: spread, and folded along the flank.
  const spread = [
    [[0.08, 0.24, 0.15], [0.08, 0.23, -0.16]],
    [[0.36, 0.24, 0.2], [0.36, 0.23, -0.13]],
    [[0.66, 0.24, 0.12], [0.66, 0.23, -0.17]],
    [[0.92, 0.24, -0.06], [0.88, 0.23, -0.2]],
  ];
  const folded = [
    [[0.07, 0.32, 0.16], [0.135, 0.17, 0.12]],
    [[0.1, 0.31, 0], [0.145, 0.15, -0.03]],
    [[0.075, 0.25, -0.2], [0.09, 0.15, -0.2]],
    [[0.02, 0.2, -0.5], [0.03, 0.17, -0.44]],
  ];
  const wing = (side: number) => {
    const sheet = (points: number[][][]) => {
      const out: number[] = [];
      const put = (p: number[]) => out.push(p[0] * side, p[1], p[2]);
      for (let i = 0; i < points.length - 1; i++) {
        const [a, b] = points[i];
        const [c, d] = points[i + 1];
        [a, b, c, c, b, d].forEach(put);
      }
      return out;
    };
    return part(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sheet(spread), 3)), WING, sheet(folded));
  };
  const leg = (x: number) => part(new THREE.BoxGeometry(0.016, 0.15, 0.016).translate(x, 0.07, 0.02), LEG);

  return mergeGeometries([
    part(new THREE.SphereGeometry(1, 10, 7).scale(0.12, 0.125, 0.27).translate(0, 0.21, 0), BODY),
    part(new THREE.SphereGeometry(1, 8, 6).scale(0.08, 0.085, 0.1).translate(0, 0.29, 0.27), BODY),
    part(new THREE.ConeGeometry(0.035, 0.17, 5).rotateX(Math.PI / 2).translate(0, 0.28, 0.42), BODY),
    part(tail, BODY),
    leg(-0.05),
    leg(0.05),
    wing(-1),
    wing(1),
  ])!;
}

/**
 * Crows that sit still until a crash in the song (`react.motion`, `SCARE` in engine/music.ts) sends them
 * up: each is blown off its perch, tumbles, flies one wide round of its own and lands where it sat. Every
 * further crash knocks those in the air off their course again. One draw call, all on the graphics card.
 */
export function Crows({ perches, color = '#0c0e0e', size = 0.7, seed = 1 }: Props) {
  const geometry = useGeometry(() => {
    const g = new THREE.InstancedBufferGeometry();
    const crow = createCrow();
    for (const name of ['position', 'folded', 'part']) g.setAttribute(name, crow.getAttribute(name));
    const rand = random(seed * 17 + 5);
    g.setAttribute('perch', new THREE.InstancedBufferAttribute(new Float32Array(perches.flatMap((p) => [...p.position, p.turn])), 4));
    g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(perches.length * 2).map(() => rand()), 2));
    g.instanceCount = perches.length;
    return g;
  }, [perches, seed]);

  const tint = useMemo(() => new THREE.Color(color), [color]);
  const material = useShader(
    () => ({
      side: THREE.DoubleSide,
      uniforms: { uSize: { value: size }, uColor: { value: tint } },
      vertexShader: /* glsl */ `
        attribute vec3 folded; attribute float part; attribute vec4 perch; attribute vec2 own;
        uniform float uSize, uTime;
        varying vec3 vRay;
        ${scareGLSL}
        // Where it is, ahead seconds from now, against its perch: one round for every crash, leaving and
        // landing the way it looks. air: how far its wings are open, turn: which way it leans.
        vec3 flight(float ahead, vec3 look, vec3 side, out float air, out float panic, out float turn){
          vec3 at = vec3(0.);
          air = 0.; panic = 0.; turn = 0.;
          for (int k = 0; k < uScares.length(); k++) {
            vec4 s = uScares[k];
            float back = s.w * (.8 + .2 * scareRandom(s.z, own, 0.));
            float age = s.x + ahead;
            if (s.x > 90. || s.y <= 0. || age >= back) continue;
            // Up to speed in .35 s, slowing over the last 1.4 s.
            float way = back - .875;
            float gone = age < .35 ? age * age / .7 : age < back - 1.4 ? age - .175 : way - (back - age) * (back - age) / 2.8;
            float round = 6.28319 * gone / way;
            float hard = .6 + .4 * s.y;
            float r = back * (.6 + .5 * scareRandom(s.z, own, 1.)) * hard;
            float hand = scareRandom(s.z, own, 2.) > .5 ? 1. : -1.;
            float up = (1. - (1. + age / .45) * exp(-age / .45)) * (1. - smoothstep(back - 3.2, back, age));
            at += (look * sin(round) + side * hand * (1. - cos(round))) * r + vec3(0., (3. + 4. * scareRandom(s.z, own, 3.)) * hard * up, 0.);
            float open = smoothstep(0., .09, age) * (1. - smoothstep(back - .3, back, age));
            air = max(air, open);
            turn += hand * open;
            panic = max(panic, exp(-age / 2.));
          }
          return at / (1. + length(at) / 90.);
        }
        void main(){
          vec3 look = vec3(sin(perch.w), 0., cos(perch.w)), side = vec3(look.z, 0., -look.x);
          float air, panic, turn, a, b, c;
          vec3 at = flight(0., look, side, air, panic, turn);
          vec3 going = (flight(.05, look, side, a, b, c) - at) / .05;

          vec3 spin; float jolt;
          vec3 shove = blown(perch.xyz + at, own, spin, jolt);

          // The blow half folds its wings and throws them up.
          vec3 p = mix(folded, position, air * (1. - .45 * jolt));
          if (part == ${WING.toFixed(1)}) {
            // Hard beats while it flees, then beats and glides.
            float effort = max(panic, .25 + .75 * smoothstep(-.4, .4, sin(uTime * 1.1 + own.x * 40.)));
            float beat = sin(uTime * (25. + 5. * own.y) + own.x * 40. - abs(p.x) * 1.5);
            p.y += air * abs(p.x) * (beat * .75 * effort * (1. - jolt) + .12 + 1.1 * jolt);
          }
          if (part == ${LEG.toFixed(1)}) p.y = mix(p.y, .16, air);
          else {
            // Sitting, it holds its chest up and its tail down.
            float tilt = .5 * (1. - air);
            vec2 q = vec2(p.y - .2, p.z);
            p.yz = vec2(q.x * cos(tilt) + q.y * sin(tilt) + .2, q.y * cos(tilt) - q.x * sin(tilt));
          }
          p = thrown(p - vec3(0., .2, 0.), spin) + vec3(0., .2, 0.);
          p *= uSize * (.88 + .24 * own.y);

          vec3 forward = normalize(going + look * 1.5);
          vec3 right = normalize(vec3(forward.z, 0., -forward.x) + 1e-5);
          vec3 up = cross(forward, right);
          float lean = clamp(turn, -1., 1.) * .55;
          vec3 w = perch.xyz + at + shove + (right * cos(lean) - up * sin(lean)) * p.x + (up * cos(lean) + right * sin(lean)) * p.y + forward * p.z;
          vRay = w - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vRay; uniform vec3 uColor;
        ${atmosphereGLSL}
        void main(){
          vec3 n = normalize(cross(dFdx(vRay), dFdy(vRay)));
          if (dot(n, vRay) > 0.) n = -n;
          gl_FragColor = vec4(haze(uColor * (.7 + .9 * max(n.y, 0.)), vRay), 1.);
        }`,
    }),
    [tint, size],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

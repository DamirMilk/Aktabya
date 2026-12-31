import { useContext, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atmosphereGLSL, scareGLSL } from '../engine/atmosphere';
import { journey } from '../engine/journey';
import { useWorldFrame } from '../engine/World';
import { WorldContext } from '../engine/worldContext';
import { flock, HIPS, live, RUMP, startle, TAIL, type Crow } from './crowLife';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

/** Where a crow sits: under its feet, and which way it looks (0 is towards +z, turning towards +x). */
export interface Perch {
  position: [number, number, number];
  turn: number;
  /** On a wall or a roof, not on a post: its tail lies along the top instead of hanging down behind. */
  flat?: boolean;
}

interface Props {
  perches: Perch[];
  color?: string;
  /** Metres from beak to tail. */
  size?: number;
  seed?: number;
}

/** What the shader does with a point: which part of the crow it belongs to. */
const PART = { body: 0, neck: 1, head: 2, upper: 3, lower: 4, tail: 5, wing: 6, leg: 7 };
/** Where the neck starts, ahead of and above the hips. */
const SHOULDERS = [0, 0.015, 0.185];

/** A ring of the body: how far along, its middle's height, half its width and half its height. */
type Ring = [along: number, y: number, wide: number, high: number];

/**
 * One crow, 1 unit from beak to tail. Every part is in its own place: the body from the hips, the head from
 * the end of the neck, the neck as flat rings (`part.y` says how far along it), the wings spread (`position`)
 * and at rest (`folded`), the tail as across and along, the legs as thickness round a line from hip to foot.
 */
function createCrow(): THREE.BufferGeometry {
  const piece = (kind: number, points: number[], folded?: number[], along?: number[]) => {
    const g = new THREE.BufferGeometry();
    const n = points.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('folded', new THREE.Float32BufferAttribute(folded ?? new Array(n * 3).fill(0), 3));
    g.setAttribute('part', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [kind, along?.[i] ?? 0]).flat(), 2));
    return g;
  };
  /** Triangles between rows of points. */
  const sheet = <T,>(rows: T[][]): T[] => {
    const out: T[] = [];
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < rows[i].length - 1; j++) {
        const [a, b, c, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]];
        out.push(a, b, c, c, b, d);
      }
    return out;
  };
  const round = ([along, y, wide, high]: Ring, sides: number) =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const a = ((i % sides) / sides) * Math.PI * 2;
      return [Math.sin(a) * wide, y + Math.cos(a) * high, along];
    });
  const tube = (kind: number, rings: Ring[], sides = 12) => piece(kind, sheet(rings.map((r) => round(r, sides))).flat());

  const neck = () => {
    const rings: Ring[] = [[0, 0, 0.106, 0.106], [0.25, 0, 0.096, 0.1], [0.5, 0, 0.081, 0.086], [0.75, 0, 0.068, 0.072], [1, 0, 0.06, 0.062]];
    const points = sheet(rings.map((r) => round(r, 12)));
    return piece(PART.neck, points.flatMap(([x, y]) => [x, y, 0]), undefined, points.map(([, , along]) => along));
  };

  const wing = (side: number) => {
    // From the shoulder to the tip, the front edge, the middle and the back edge: spread, and folded along the flank.
    const spread = [
      [[0.07, 0.035, 0.15], [0.08, 0.042, 0], [0.08, 0.025, -0.17]],
      [[0.3, 0.035, 0.2], [0.3, 0.045, 0.03], [0.3, 0.025, -0.17]],
      [[0.5, 0.035, 0.17], [0.52, 0.04, 0], [0.54, 0.025, -0.19]],
      [[0.74, 0.035, 0.06], [0.74, 0.04, -0.07], [0.72, 0.025, -0.22]],
      [[0.97, 0.03, -0.12], [0.93, 0.03, -0.17], [0.88, 0.025, -0.24]],
    ];
    const folded = [
      [[0.06, 0.115, 0.165], [0.118, 0.06, 0.16], [0.112, -0.03, 0.145]],
      [[0.075, 0.11, 0.06], [0.13, 0.05, 0.05], [0.135, -0.05, 0.03]],
      [[0.065, 0.095, -0.07], [0.112, 0.04, -0.08], [0.118, -0.035, -0.09]],
      [[0.035, 0.075, -0.22], [0.06, 0.045, -0.22], [0.07, 0.005, -0.22]],
      [[0.008, 0.055, -0.47], [0.02, 0.048, -0.46], [0.03, 0.04, -0.43]],
    ];
    const flat = (rows: number[][][]) => sheet(rows).flatMap(([x, y, z]) => [x * side, y, z]);
    return piece(PART.wing, flat(spread), flat(folded));
  };

  const tail = () => {
    const across = [-1, -0.6, -0.2, 0.2, 0.6, 1];
    return piece(PART.tail, sheet([0, 0.35, 0.7, 1].map((along) => across.map((x) => [x, 0, along]))).flat());
  };

  const leg = (side: number) => {
    // Feathered down to the heel, bare below it, and three toes ahead and one behind.
    const rings: Ring[] = [[0, 0, 0.05, 0.055], [0.3, 0, 0.036, 0.04], [0.5, 0, 0.015, 0.018], [0.58, 0, 0.009, 0.009], [1, 0, 0.009, 0.009]];
    const points = sheet(rings.map((r) => round(r, 6)));
    const shape = points.flatMap(([x, z]) => [x, 0, z]);
    const along = points.map(([, , t]) => t);
    for (const [angle, long] of [[-0.45, 0.075], [0, 0.085], [0.45, 0.075], [Math.PI, 0.05]]) {
      const [x, z] = [Math.sin(angle) * long, Math.cos(angle) * long];
      const [w, d] = [Math.cos(angle) * 0.012, -Math.sin(angle) * 0.012];
      shape.push(-w, 0.012, -d, w, 0.012, d, x, 0.002, z);
      along.push(1, 1, 1);
    }
    return piece(PART.leg, shape, along.flatMap(() => [side, 0, 0]), along);
  };

  return mergeGeometries([
    tube(PART.body, [[-0.215, 0.035, 0.012, 0.01], [-0.2, 0.034, 0.036, 0.028], [-0.15, 0.02, 0.066, 0.056], [-0.07, 0.005, 0.1, 0.092], [0.02, 0, 0.12, 0.116], [0.11, 0.006, 0.121, 0.12], [0.185, 0.015, 0.106, 0.106]]),
    neck(),
    tube(PART.head, [[0, 0, 0.06, 0.062], [0.035, 0.007, 0.061, 0.063], [0.07, 0.006, 0.054, 0.054], [0.1, 0.001, 0.037, 0.036], [0.118, -0.003, 0.014, 0.014]]),
    tube(PART.upper, [[0.095, 0.004, 0.022, 0.021], [0.15, 0.006, 0.016, 0.016], [0.2, 0.002, 0.009, 0.01], [0.228, -0.009, 0.001, 0.001]], 6),
    tube(PART.lower, [[0.095, -0.015, 0.019, 0.011], [0.15, -0.011, 0.013, 0.008], [0.208, -0.009, 0.001, 0.001]], 6),
    tail(),
    wing(1),
    wing(-1),
    leg(1),
    leg(-1),
  ])!;
}

/** The moving parts, four numbers each, as the shader takes them. */
const POSES = ['body', 'head', 'neck', 'limbs'] as const;

function place(crows: Crow[], geometry: THREE.BufferGeometry) {
  const [body, head, neck, limbs] = POSES.map((name) => geometry.getAttribute(name) as THREE.InstancedBufferAttribute);
  crows.forEach(({ pose: p }, i) => {
    body.setXYZW(i, p.pitch, p.yaw, p.lean, p.rise);
    head.setXYZW(i, p.turn - p.yaw, p.nod, p.tilt, p.bill);
    neck.setXYZW(i, p.reach, p.lift, p.aside, p.puff);
    limbs.setXYZW(i, p.left, p.right, p.tail, p.fan);
  });
  for (const a of [body, head, neck, limbs]) a.needsUpdate = true;
}

const float = (x: number) => x.toFixed(4);

/**
 * Crows that sit where you put them, each living its own life (`crowLife.ts`): looking about, preening,
 * calling, shuffling their wings. A crash in the song (`react.motion`, `SCARE` in engine/music.ts) sends
 * them up: each bolts in a direction of its own, tumbling and darting about in fright, and lands where it sat.
 * Every further crash knocks those in the air off their course again. One draw call; the lives are a few
 * numbers a crow, the rest is on the graphics card. With reduced motion each holds a pose of its own.
 */
export function Crows({ perches, color = '#0c0e0e', size = 0.7, seed = 1 }: Props) {
  const { index } = useContext(WorldContext)!;
  const crows = useMemo(() => flock(seed, perches.map((p) => p.flat ?? false)), [perches, seed]);
  const geometry = useGeometry(() => {
    const g = new THREE.InstancedBufferGeometry();
    const shape = createCrow();
    for (const name of ['position', 'folded', 'part']) g.setAttribute(name, shape.getAttribute(name));
    const rand = random(seed * 17 + 5);
    g.setAttribute('perch', new THREE.InstancedBufferAttribute(new Float32Array(perches.flatMap((p) => [...p.position, p.turn])), 4));
    g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(perches.length * 2).map(() => rand()), 2));
    for (const name of POSES) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(perches.length * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    g.instanceCount = perches.length;
    place(crows, g);
    return g;
  }, [perches, seed, crows]);

  const scare = useRef<number | null>(null);
  useWorldFrame(({ dt }) => {
    const last = journey.music.index === index ? journey.music.scares[0] : undefined;
    if (last && last.id !== scare.current) for (const c of crows) startle(c, last.settle - last.age);
    scare.current = last?.id ?? null;
    if (journey.reducedMotion) {
      // Whatever it was in the middle of, it only sits.
      if (crows.every((c) => !c.act)) return;
      for (const c of crows) c.act = c.doing = null;
    }
    for (const c of crows) live(c, journey.reducedMotion ? 0 : dt);
    place(crows, geometry);
  });

  const tint = useMemo(() => new THREE.Color(color), [color]);
  const material = useShader(
    () => ({
      side: THREE.DoubleSide,
      uniforms: { uSize: { value: size }, uColor: { value: tint } },
      vertexShader: /* glsl */ `
        attribute vec3 folded; attribute vec2 part; attribute vec4 perch; attribute vec2 own;
        // Pitch, yaw, lean, rise; turn against the body, nod, tilt, bill; reach, lift, aside, puff; wings, tail, fan.
        attribute vec4 body, head, neck, limbs;
        uniform float uSize, uTime;
        varying vec3 vRay;
        ${scareGLSL}
        // Where it is, ahead seconds from now, against its perch: for every crash one round that starts off in a
        // direction of its own, any at all, and on it frightened darts to the sides, up and down that fade as it
        // calms down. air: how far its wings are open.
        vec3 flight(float ahead, out float air, out float panic){
          vec3 at = vec3(0.);
          air = 0.; panic = 0.;
          for (int k = 0; k < uScares.length(); k++) {
            vec4 s = uScares[k];
            float back = s.w * (.8 + .2 * scareRandom(s.z, own, 0.));
            float age = s.x + ahead;
            if (s.x > 90. || s.y <= 0. || age >= back) continue;
            float angle = 6.28319 * scareRandom(s.z, own, 4.);
            vec3 off = vec3(sin(angle), 0., cos(angle)), side = vec3(off.z, 0., -off.x);
            // Up to speed in .35 s, slowing over the last 1.4 s.
            float way = back - .875;
            float gone = age < .35 ? age * age / .7 : age < back - 1.4 ? age - .175 : way - (back - age) * (back - age) / 2.8;
            float round = 6.28319 * gone / way;
            float hard = .6 + .4 * s.y;
            float r = back * (.45 + .75 * scareRandom(s.z, own, 1.)) * hard;
            float hand = scareRandom(s.z, own, 2.) > .5 ? 1. : -1.;
            float up = (1. - (1. + age / .45) * exp(-age / .45)) * (1. - smoothstep(back - 3.2, back, age));
            at += (off * sin(round) + side * hand * (1. - cos(round))) * r + vec3(0., (2.5 + 5. * scareRandom(s.z, own, 3.)) * hard * up, 0.);
            // No two dart alike: each has its own pace and moment for every way it can go.
            vec3 r1 = vec3(scareRandom(s.z, own, 8.), scareRandom(s.z, own, 9.), scareRandom(s.z, own, 10.));
            vec3 darts = sin(age * (1.8 + 2.2 * r1) + 40. * r1.yzx) + .4 * sin(age * (4.5 + 3. * r1.zxy) + 60. * r1);
            float wild = (1. - exp(-age * age / .3)) * (.2 + .8 * exp(-age / 3.5)) * (1. - smoothstep(back - 3., back - .9, age));
            at += wild * hard * (side * darts.x * 2.4 + off * darts.y * 1.8 + vec3(0., darts.z * .9, 0.));
            air = max(air, smoothstep(0., .09, age) * (1. - smoothstep(back - .3, back, age)));
            panic = max(panic, exp(-age / 3.));
          }
          return at / (1. + length(at) / 90.);
        }
        // Turned by yaw (from +z towards +x), then up by pitch, then rolled.
        mat3 facing(float yaw, float pitch, float roll){
          vec3 f = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
          vec3 r = vec3(cos(yaw), 0., -sin(yaw)), u = cross(f, r);
          return mat3(r * cos(roll) + u * sin(roll), u * cos(roll) - r * sin(roll), f);
        }
        vec3 raised(vec3 p, float a){ return vec3(p.x, p.y * cos(a) - p.z * sin(a), p.z * cos(a) + p.y * sin(a)); }

        // A point of the crow against its perch: as it sits, or as it flies (air), its wings thrown up by a blow (jolt).
        vec3 posed(float air, float panic, float jolt){
          float seat = 1. - air, kind = part.x, along = part.y;
          float pitch = body.x * seat, lean = body.z * seat, puff = neck.w * seat, rise = body.w * seat;
          vec3 hips = vec3(0., ${float(HIPS)} + rise, 0.), rump = vec3(0., ${RUMP.map(float).join(', ')});
          mat3 trunk = facing(0., pitch, lean);
          vec3 p = position;

          if (kind == ${float(PART.leg)}) {
            // The feet stay where they are, whatever the body does, until it hops; the heel gives way behind.
            vec3 top = hips + trunk * vec3(folded.x * .05, -.05, -.03);
            vec3 foot = mix(vec3(folded.x * .045, max(rise - .03, 0.), .035), hips + trunk * vec3(folded.x * .04, -.075, -.16), air);
            float bend = max(.19 - distance(top, foot), .02);
            return mix(top, foot, along) - vec3(0., 0., bend * 3. * along * (1. - along)) + p * (1. - .6 * air);
          }
          if (kind >= ${float(PART.neck)} && kind <= ${float(PART.lower)}) {
            vec3 from = hips + trunk * vec3(${SHOULDERS.map(float).join(', ')});
            vec3 way = mix(neck.zyx, vec3(0., .02, .085), air);
            float turn = head.x * seat, nod = head.y * seat, tilt = head.z * seat;
            if (kind == ${float(PART.neck)}) {
              float w = along, v = 1. - w;
              // Leaves the body the way the body goes, and bends into the head.
              vec3 at = from + w * v * length(way) * trunk[2] + w * w * way;
              float rising = atan(way.y, max(way.z, .02));
              return at + facing(turn * w * w * (3. - 2. * w), v * v * pitch + 2. * v * w * rising + w * w * nod, lean * v + tilt * w)
                * vec3(p.xy * (1. + puff * (.24 + .3 * w * v)), 0.);
            }
            float gape = head.w * seat * (kind == ${float(PART.upper)} ? .2 : kind == ${float(PART.lower)} ? -.42 : 0.);
            p = raised(p - vec3(0., -.006, .095), -gape) + vec3(0., -.006, .095);
            if (kind == ${float(PART.head)}) p.xy *= 1. + puff * .24 * (1. - smoothstep(0., .1, p.z));
            return from + way + facing(turn, nod, tilt) * p;
          }
          float tail = limbs.z * seat;
          if (kind == ${float(PART.tail)}) {
            float angle = p.x * (.1 + .5 * mix(limbs.w, .35, air)), far = p.z * ${float(TAIL)} * (1. - .08 * p.x * p.x);
            p = vec3(p.x * .028 + sin(angle) * far + lean * far, -.014 * p.x * p.x * p.z, -cos(angle) * far);
            p = raised(p, tail) + rump;
          } else if (kind == ${float(PART.wing)}) {
            float mine = folded.x > 0. ? limbs.x : limbs.y;
            // The blow half folds its wings and throws them up.
            float open = mix(min(abs(mine), 1.), 1. - .45 * jolt, air);
            p = mix(folded, position, open);
            float span = abs(p.x);
            p.y += seat * span * (mine > 0. ? .4 : -.75) * smoothstep(0., .3, abs(mine));
            // Hard beats while it flees, then beats and glides.
            float effort = max(panic, .25 + .75 * smoothstep(-.4, .4, sin(uTime * 1.1 + own.x * 40.)));
            float beat = sin(uTime * (25. + 5. * own.y) + own.x * 40. - span * 1.5);
            p.y += air * span * (beat * .75 * effort * (1. - jolt) + .12 + 1.1 * jolt);
            p.xy *= 1. + .14 * puff * (1. - open);
            // The folded tips lie on the tail and go with it.
            if (p.z < rump.z) p = raised(p - rump, tail * (1. - open)) + rump;
          } else {
            p.xy *= 1. + .2 * puff * smoothstep(-.2, -.05, p.z);
          }
          return hips + trunk * p;
        }
        void main(){
          vec3 look = vec3(sin(perch.w), 0., cos(perch.w)), side = vec3(look.z, 0., -look.x);
          float air, panic, a, b;
          vec3 at = flight(0., air, panic), soon = flight(.05, a, b);
          vec3 going = (soon - at) / .05, then = (flight(.1, a, b) - soon) / .05;

          vec3 spin; float jolt;
          vec3 shove = blown(perch.xyz + at, own, 1., spin, jolt);

          vec3 p = facing(body.y * (1. - air), 0., 0.) * posed(air, panic, jolt);
          p = thrown(p - vec3(0., .2, 0.), spin) + vec3(0., .2, 0.);
          p *= uSize * (.88 + .24 * own.y);

          // It turns from the way it sat to the way it flies as it gets going, and leans into its turns.
          float pace = length(going.xz);
          float heading = atan(dot(going, side), dot(going, look) + 1e-5) * smoothstep(.3, 2.5, pace);
          vec3 forward = normalize((look * cos(heading) + side * sin(heading)) * max(pace, 1.5) + vec3(0., going.y * .7, 0.));
          vec3 right = normalize(vec3(forward.z, 0., -forward.x) + 1e-5);
          vec3 up = cross(forward, right);
          float lean = clamp(dot(then - going, right) * 1.6, -1., 1.) * .9 * air;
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

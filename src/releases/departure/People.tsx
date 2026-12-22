import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { journey } from '../../engine/journey';
import { random, smoothstep, useGeometry, useShader, useWorldFrame } from '../../kit';

/**
 * The people on the main floor, seen only when the visitor drags the view: dark figures with the
 * window's light on the side turned to it. Most stand in groups and talk, one at a time, with hands and
 * head, while the others listen; some stand alone and watch the window; some walk across the hall.
 *
 * One draw call: every figure is the same geometry, and its limbs move in the vertex shader. Only the
 * walkers' places are worked out here. With reduced motion everybody stands still.
 */

/** How many groups (one to five people) and walkers there are. */
const GROUPS = 165;
const WALKERS = 36;
/** Metres a second, and the seconds a walker stands at each end of the way. */
const PACE = 1.15;
const REST = 5;
/** Where they may be: half the width, and from the window to the back. */
const FLOOR = { half: 57, front: 2.6, back: 84 };

/** Which limb a vertex belongs to, for the shader. */
const TORSO = 0;
const HEAD = 1;
const UPPER_ARM = 2;
const FOREARM = 3;
const LEG = 4;

/** A figure 1.75 m tall, standing on y = 0, facing +z. */
function createFigure() {
  const part = (g: THREE.BufferGeometry, limb: number, x: number, y: number, z = 0) => {
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    g.setAttribute('aLimb', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(limb), 1));
    return g;
  };
  const parts = [
    part(new THREE.CapsuleGeometry(0.17, 0.42, 3, 8).scale(1.15, 1, 0.8), TORSO, 0, 1.15),
    part(new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.12, 1), HEAD, 0, 1.63),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      part(new THREE.CapsuleGeometry(0.052, 0.24, 2, 6), UPPER_ARM, side * 0.235, 1.26),
      part(new THREE.CapsuleGeometry(0.044, 0.24, 2, 6), FOREARM, side * 0.235, 0.97),
      part(new THREE.CapsuleGeometry(0.078, 0.7, 2, 6), LEG, side * 0.095, 0.43),
    );
  }
  const figure = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return figure;
}

interface Person {
  x: number;
  z: number;
  /** Which way they face: 0 is +z, away from the window. */
  turn: number;
  tall: number;
  /** The group's number, their own number in it, and how many are in it. */
  group: number;
  index: number;
  of: number;
}

interface Walker {
  from: THREE.Vector2;
  to: THREE.Vector2;
  phase: number;
  tall: number;
}

function gather(): { standing: Person[]; walkers: Walker[] } {
  const rand = random(23);
  const spots: { x: number; z: number }[] = [];
  const standing: Person[] = [];
  for (let tries = 0; spots.length < GROUPS && tries < 4000; tries++) {
    // All over the floor, closer together towards the window.
    const x = (rand() - 0.5) * 2 * FLOOR.half;
    const z = FLOOR.front + (FLOOR.back - FLOOR.front) * Math.pow(rand(), 1.35);
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.6)) continue;
    const group = spots.length;
    spots.push({ x, z });
    const r = rand();
    const of = r < 0.2 ? 1 : r < 0.5 ? 2 : r < 0.76 ? 3 : r < 0.92 ? 4 : 5;
    const ring = of === 1 ? 0 : 0.42 + of * 0.1;
    const start = rand() * Math.PI * 2;
    for (let index = 0; index < of; index++) {
      const a = start + (index / of) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const child = of > 2 && index === of - 1 && rand() < 0.4;
      standing.push({
        x: x + Math.cos(a) * ring,
        z: z + Math.sin(a) * ring,
        // Alone: towards the window. In a group: towards its middle.
        turn: of === 1 ? Math.PI + Math.atan2(x, z + 12) * 0.6 + (rand() - 0.5) * 0.5 : Math.atan2(-Math.cos(a), -Math.sin(a)) + (rand() - 0.5) * 0.3,
        tall: child ? 0.6 + rand() * 0.15 : 0.92 + rand() * 0.14,
        group,
        index,
        of,
      });
    }
  }

  // Walkers take straight ways that pass every group with room to spare.
  const walkers: Walker[] = [];
  const way = new THREE.Line3();
  const near = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let tries = 0; walkers.length < WALKERS && tries < 6000; tries++) {
    const from = new THREE.Vector2((rand() - 0.5) * 2 * FLOOR.half, 4 + rand() * (FLOOR.back - 4));
    const to = new THREE.Vector2((rand() - 0.5) * 2 * FLOOR.half, 4 + rand() * (FLOOR.back - 4));
    if (from.distanceTo(to) < 14) continue;
    way.start.set(from.x, 0, from.y);
    way.end.set(to.x, 0, to.y);
    if (spots.some((s) => way.closestPointToPoint(point.set(s.x, 0, s.z), true, near).distanceTo(point) < 1.4)) continue;
    walkers.push({ from, to, phase: rand() * 200, tall: 0.93 + rand() * 0.13 });
  }
  return { standing, walkers };
}

export function People({ light }: { light: { value: THREE.Color } }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const { standing, walkers } = useMemo(gather, []);
  const count = standing.length + walkers.length;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const clock = useMemo(() => ({ value: 0 }), []);

  const geometry = useGeometry(() => {
    const g = createFigure();
    // Group, number in the group, how many are in it, and a walker's stride (0 standing to 1 walking).
    const who = new Float32Array(count * 4);
    standing.forEach((p, i) => who.set([p.group, p.index, p.of, 0], i * 4));
    walkers.forEach((_, i) => who.set([500 + i, 0, 1, 0], (standing.length + i) * 4));
    g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 4));
    return g;
  }, [count]);

  const material = useShader(() => ({
    uniforms: { uClock: clock, uWindow: light },
    vertexShader: /* glsl */ `
      attribute float aLimb;
      attribute vec4 aWho;
      uniform float uClock;
      varying vec3 vNormalW, vWorld;
      varying float vCloth;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      // Swings a limb forward (+z) around a joint at this height.
      void swing(inout vec3 p, inout vec3 n, float joint, float a){
        float c = cos(a), s = sin(a);
        p.y -= joint;
        p.yz = vec2(p.y * c + p.z * s, -p.y * s + p.z * c);
        p.y += joint;
        n.yz = vec2(n.y * c + n.z * s, -n.y * s + n.z * c);
      }
      void turn(inout vec3 p, inout vec3 n, float a){
        float c = cos(a), s = sin(a);
        p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);
        n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c);
      }

      // 1 while this one has the word. A turn lasts about four seconds, and some pass in silence.
      float speaking(){
        if (aWho.z < 1.5) return 0.;
        float t = uClock / 4.2 + hash(vec2(aWho.x, 3.)) * 9., id = floor(t), f = fract(t);
        float r = hash(vec2(id, aWho.x + .5)) * 1.15;
        float mine = 1. - step(.5, abs(floor(r * aWho.z) - aWho.y));
        return mine * smoothstep(0., .12, f) * smoothstep(1., .86, f);
      }

      void main(){
        vec3 p = position, n = normal;
        float me = hash(aWho.xy + 1.7) * 6.2831853;
        float side = sign(position.x + 1e-5);
        float says = speaking(), walks = aWho.w;
        float t = uClock;

        // Arms: hanging; one or both come up and work the air while talking; swinging while walking.
        if (aLimb > 1.5 && aLimb < 3.5) {
          float eager = side * sin(me * 3.) > -.35 ? 1. : .25;
          float beat = sin(t * 5.2 + me + side * .9) * .5 + sin(t * 3.1 + me * 2.) * .5;
          float lift = says * eager * (.55 + .3 * beat);
          // Some listen with their arms crossed or hands held in front.
          float folded = step(.6, hash(aWho.xy + 8.3)) * (1. - says) * (1. - walks) * step(1.5, aWho.z);
          float bend = says * eager * (1.15 + .45 * sin(t * 6.1 + me + side)) + folded * 1.5 + walks * .35;
          if (aLimb > 2.5) {
            swing(p, n, 1.12, bend);
            p.x -= side * folded * .1 * smoothstep(0., .25, p.z);
          }
          swing(p, n, 1.4, lift + folded * .12 - side * walks * .5 * sin(t * 6.4 + me));
        }
        if (aLimb > 3.5) swing(p, n, .86, side * walks * .48 * sin(t * 6.4 + me));

        if (aLimb > .5 && aLimb < 1.5) {
          // The head: nods while talking, now and then while listening, and looks around.
          float nod = says * .16 * sin(t * 6.6 + me) + (1. - says) * .13 * max(sin(t * 3.4 + me), 0.) * smoothstep(.5, .9, sin(t * .55 + me * 5.));
          swing(p, n, 1.5, -nod);
          turn(p, n, (.42 * sin(t * .43 + me) + .2 * sin(t * 1.07 + me * 2.)) * (1. - walks * .6));
        }

        // The whole body: weight from foot to foot, a lean and a turn with the words, a step's bounce.
        float up = p.y / 1.75;
        if (aLimb < 3.5) turn(p, n, says * .16 * sin(t * 2.3 + me) + .06 * sin(t * .5 + me));
        p.x += up * (.035 * sin(t * .7 + me) + says * .03 * sin(t * 2.7 + me));
        p.z += up * says * .05 * (1. + sin(t * 1.9 + me));
        p.y += walks * .025 * abs(sin(t * 6.4 + me));

        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
        vWorld = w.xyz;
        vNormalW = mat3(modelMatrix) * mat3(instanceMatrix) * n;
        vCloth = hash(aWho.xy + 4.4);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW, vWorld;
      varying float vCloth;
      uniform vec3 uWindow;
      void main(){
        vec3 n = normalize(vNormalW);
        // Dark cloth, and the window's light on what is turned to it, soft: a hard edge drew hat bands.
        vec3 window = normalize(vec3(clamp(vWorld.x, -20., 20.), 20., 0.) - vWorld);
        float lit = smoothstep(-.1, .9, dot(n, window)) / (1. + length(vWorld - vec3(0., 0., 4.)) / 35.);
        vec3 col = vec3(.004, .005, .007) + vec3(.012, .013, .016) * vCloth;
        col += (uWindow + .06) * lit * (.12 + .16 * vCloth);
        gl_FragColor = vec4(col, 1.);
      }`,
  }));

  useLayoutEffect(() => {
    standing.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, p.turn, 0);
      dummy.scale.setScalar(p.tall);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [standing, dummy]);

  useWorldFrame(({ dt }) => {
    if (!journey.reducedMotion) clock.value += dt;
    const who = geometry.getAttribute('aWho') as THREE.InstancedBufferAttribute;
    walkers.forEach((w, k) => {
      // There, a rest, back, a rest.
      const leg = w.from.distanceTo(w.to) / PACE;
      const t = (clock.value + w.phase) % (2 * (leg + REST));
      const back = t >= leg + REST;
      const s = back ? t - leg - REST : t;
      const share = Math.min(s / leg, 1);
      const [a, b] = back ? [w.to, w.from] : [w.from, w.to];
      // Turning round while resting.
      const heading = Math.atan2(b.x - a.x, b.y - a.y) + Math.PI * smoothstep(leg + REST * 0.55, leg + REST * 0.9, s);
      dummy.position.set(a.x + (b.x - a.x) * share, 0, a.y + (b.y - a.y) * share);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.setScalar(w.tall);
      dummy.updateMatrix();
      const i = standing.length + k;
      ref.current.setMatrixAt(i, dummy.matrix);
      who.setW(i, journey.reducedMotion ? 0 : smoothstep(0, 0.4, s) * (1 - smoothstep(leg - 0.4, leg, s)));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    who.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />;
}

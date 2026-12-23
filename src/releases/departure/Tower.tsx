import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useGeometry, useShader } from '../../kit';
import { forOutline, PANELS, steelGLSL, useOutline, useSteel, uWindow } from './steel';
import { TOWER } from './window';

/**
 * Where the astronaut stands: a grating bridge with a rail, high over the hall, and stairs down on both
 * sides to two towers with desks and screens. After a picture Gemini painted over the
 * deck and Damir chose (2026-12-23), with its brass rail, amber lamps and teal screens. None of it is in
 * the normal view (Damir: that is the window alone); it comes into sight when the visitor drags the
 * view down. No rail at its back: that would run across her.
 */

const { top, half, front, back, side } = TOWER;
/** Where she stands, metres from the window. */
export const STAND = front + 1.15;
const RAIL = 1.05;
const STEPS = 8;

/** A box from its middle. */
const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0, turn = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateX(tilt).rotateY(turn).translate(x, y, z);

/** A pipe from one place to another. */
function pipe(a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 8) {
  const way = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, way.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}

/** Rails along the way through `points` (on the floor): a thick brass one on top, two thin ones, posts at the corners and between. */
function rails(points: [number, number, number][]) {
  const brass: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  const at = points.map((p) => new THREE.Vector3(...p));
  const up = (p: THREE.Vector3, y: number) => p.clone().setY(p.y + y);
  at.forEach((p, i) => {
    brass.push(new THREE.SphereGeometry(0.048, 8, 6).translate(p.x, p.y + RAIL, p.z));
    steel.push(pipe(p, up(p, RAIL), 0.032, 6));
    const next = at[i + 1];
    if (!next) return;
    brass.push(pipe(up(p, RAIL), up(next, RAIL), 0.048));
    for (const y of [0.36, 0.7]) steel.push(pipe(up(p, y), up(next, y), 0.02, 6));
    const n = Math.floor(p.distanceTo(next) / 2.1);
    for (let k = 1; k <= n; k++) {
      const q = p.clone().lerp(next, k / (n + 1));
      steel.push(pipe(q, up(q, RAIL), 0.028, 6));
    }
  });
  return { brass, steel };
}

/** Merges parts, with the hull their ink is drawn with, and frees the parts. */
function merged(parts: THREE.BufferGeometry[]) {
  const body = mergeGeometries(parts);
  const hulls = parts.map(forOutline);
  const hull = mergeGeometries(hulls);
  [...parts, ...hulls].forEach((g) => g.dispose());
  return { body, hull };
}

/** Where the stairs run: from the platform's side down to the lower deck. */
const stair = { front: front + 1.2, back: back - 0.25 };

function build() {
  const { from, to, top: low } = side;
  const steel: THREE.BufferGeometry[] = [];
  const plates: THREE.BufferGeometry[] = [];
  const grate: THREE.BufferGeometry[] = [];
  const body: THREE.BufferGeometry[] = [];
  const brass: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const screens: THREE.BufferGeometry[] = [];
  const keys: THREE.BufferGeometry[] = [];
  const cloth: THREE.BufferGeometry[] = [];
  const rail = (points: [number, number, number][]) => {
    const r = rails(points);
    brass.push(...r.brass);
    steel.push(...r.steel);
  };
  /** A flat face with its own number, which the screens draw by. */
  const face = (w: number, h: number, id: number, tilt: number, turn: number, x: number, y: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, h).rotateX(tilt).rotateY(turn).translate(x, y, z);
    return g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(4).fill(id), 1));
  };

  // The platform: grating in a steel frame, a raised lip at the front with two lamps in it.
  grate.push(box(half * 2 - 0.5, 0.1, back - front - 0.7, 0, top - 0.05, (front + 0.45 + back - 0.25) / 2));
  steel.push(box(half * 2, 0.3, 0.45, 0, top - 0.06, front + 0.225));
  for (const s of [-1, 1]) steel.push(box(0.25, 0.26, back - front - 0.45, s * (half - 0.125), top - 0.1, (front + 0.45 + back) / 2));
  for (const x of [-1.3, 1.3]) lamps.push(box(0.62, 0.04, 0.12, x, top + 0.1, front + 0.27));
  steel.push(box(half * 2, 0.26, 0.25, 0, top - 0.1, back - 0.125));
  // A beam under its front edge, out of the way of the hall below.
  steel.push(box(half * 2, 0.4, 0.3, 0, top - 0.4, front + 0.3));

  for (const s of [-1, 1]) {
    // Stairs, their stringers, and rails on both sides of them.
    const run = (from - half) / STEPS;
    const drop = (top - low) / (STEPS + 1);
    const wide = stair.back - stair.front;
    for (let k = 0; k < STEPS; k++) grate.push(box(run + 0.05, 0.06, wide, s * (half + run * (k + 0.5)), top - drop * (k + 1), (stair.front + stair.back) / 2));
    const slope = Math.atan2(top - low, from - half);
    for (const z of [stair.front, stair.back]) {
      const g = new THREE.BoxGeometry(Math.hypot(top - low, from - half) + 0.2, 0.3, 0.08).rotateZ(-s * slope).translate((s * (half + from)) / 2, (top + low) / 2 - 0.12, z);
      steel.push(g);
    }
    rail([[s * (half - 0.1), top, stair.front], [s * from, low, stair.front], [s * from, low, side.front + 0.15], [s * (to - 0.15), low, side.front + 0.15]]);
    rail([[s * (half - 0.1), top, stair.back], [s * from, low, stair.back], [s * from, low, side.back - 0.15], [s * (to - 0.15), low, side.back - 0.15], [s * (to - 0.15), low, side.front + 0.15]]);

    // The lower deck, standing on its own foot.
    const mid = (s * (from + to)) / 2;
    plates.push(box(to - from, 0.3, side.back - side.front, mid, low - 0.15, (side.front + side.back) / 2));
    body.push(box(to - from - 0.4, 0.8, side.back - side.front - 0.4, mid, low - 0.7, (side.front + side.back) / 2));
    body.push(box(side.foot.half * 2, low - 1.1, side.foot.back - side.foot.front, s * side.foot.at, (low - 1.1) / 2, (side.foot.front + side.foot.back) / 2));
    for (const z of [side.front + 1, side.front + 6]) lamps.push(box(0.05, 0.1, 0.42, s * (from - 0.02), low - 0.15, z));

    // Three desks in a shallow bow, each with a screen, a slanted board of keys, and a chair.
    for (let k = 0; k < 4; k++) {
      const x = s * (from + 1.35 + k * 1.72);
      const z = side.front + 1.25 + 0.1 * (k - 1.5) ** 2;
      const turn = -s * (k - 1.5) * 0.1;
      const id = k + (s > 0 ? 4 : 0);
      const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, low, z);
      steel.push(place(box(1.66, 0.74, 0.72, 0, 0.37, 0)));
      steel.push(place(box(1.66, 0.1, 0.95, 0, 0.82, 0.16, 0.3)));
      steel.push(place(box(1.52, 0.92, 0.2, 0, 1.42, -0.32, -0.12)));
      keys.push(place(face(1.5, 0.78, id, -Math.PI / 2 + 0.3, 0, 0, 0.876, 0.175)));
      screens.push(place(face(1.34, 0.76, id, -0.12, 0, 0, 1.432, -0.212)));
    }
    const seat = (g: THREE.BufferGeometry) => g.rotateY(s * 0.5).translate(s * (from + 4.3), low, side.front + 3.1);
    cloth.push(seat(box(0.52, 0.1, 0.5, 0, 0.5, 0)), seat(box(0.5, 0.72, 0.1, 0, 0.95, 0.27, 0.14)), seat(box(0.3, 0.2, 0.09, 0, 1.44, 0.35, 0.14)));
    for (const a of [-1, 1]) cloth.push(seat(box(0.07, 0.05, 0.36, a * 0.31, 0.74, 0.02)));
    steel.push(seat(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8).translate(0, 0.27, 0)));
    for (let k = 0; k < 5; k++) steel.push(seat(new THREE.BoxGeometry(0.34, 0.045, 0.06).translate(0.17, 0.07, 0).rotateY((k * Math.PI * 2) / 5)));
  }
  // The rail across the front, where she stands.
  rail([[-half + 0.1, top, stair.front], [-half + 0.1, top + 0.09, front + 0.2], [half - 0.1, top + 0.09, front + 0.2], [half - 0.1, top, stair.front]]);

  return {
    steel: merged(steel),
    plates: merged(plates),
    grate: merged(grate),
    body: merged(body),
    brass: merged(brass),
    cloth: merged(cloth),
    lamps: mergeGeometries(lamps),
    screens: mergeGeometries(screens),
    keys: mergeGeometries(keys),
  };
}

/** The platform's grating: rows of slots, in frames, with the rail's shadow across it and hazard stripes at the stairs. */
const GRATING = /* glsl */ `
  if (n.y > .5) {
    vec2 g = vec2(vWorld.x, vWorld.z - ${front.toFixed(2)});
    float fw = max(f.x, f.y);
    vec2 cell = vec2(2.02, 1.9), at = abs(fract(vec2(g.x / cell.x + .5, g.y / cell.y)) - .5) * cell;
    vec2 room = cell * .5 - at;
    float edge_ = min(room.x, room.y);
    ink = max(ink, line(edge_, .02, fw));
    ink = max(ink, line(edge_ - .15, .008, fw) * .7);
    // Slots, every other row shifted; too far to draw, they become an even grey.
    float rowOf = floor(g.y / .085);
    vec2 slot = vec2(fract(g.x / .23 + .5 * mod(rowOf, 2.)) - .5, fract(g.y / .085) - .5) * vec2(.23, .085);
    float hole = smoothstep(fw, -fw, length(vec2(max(abs(slot.x) - .068, 0.), slot.y)) - .02);
    hole = mix(hole, .34, smoothstep(.02, .06, fw)) * smoothstep(.15, .17, edge_);
    ink = max(ink, hole * .88);
    // The rails' shadow, thrown back from the window.
    float back_ = g.y - .2;
    float shade = max(max(line(back_ - .62, .035, fw), line(back_ - .4, .02, fw)), line(back_ - .2, .02, fw));
    tone *= 1. - .45 * shade * step(abs(g.x), ${(half + 3).toFixed(1)});
    // Hers.
    vec2 hers = g - vec2(0., ${(STAND - front).toFixed(2)});
    float legs = max(abs(abs(hers.x) - .11 + hers.y * .03) - .075, abs(hers.y - .42) - .45), trunk = length((hers - vec2(0., 1.12)) / vec2(.23, .42)) - 1.;
    tone *= 1. - .5 * max(smoothstep(.02, -.02, legs), smoothstep(.06, -.06, trunk));
    float stripe = step(${(half - 0.52).toFixed(2)}, abs(g.x)) * step(abs(g.x), ${(half - 0.28).toFixed(2)}) * step(${(stair.front - front).toFixed(2)}, g.y) * step(g.y, ${(stair.back - front).toFixed(2)});
    vec3 hazard = mix(vec3(.02), vec3(.42, .27, .07), edge(.5, fract((g.x * sign(g.x) + g.y) * 3.2)));
    c = mix(c, hazard, stripe);
    ink *= 1. - stripe;
  }
`;

/** The towers' decks: plates of two metres, worn along the brush. */
const PLATES = /* glsl */ `
  if (n.y > .5) {
    vec2 cell = floor(q / 2.1), at = q - cell * 2.1, room = min(at, 2.1 - at);
    ink = max(line(room.x, .018, f.x), line(room.y, .018, f.y));
    tone *= .62 + .16 * hash13(vec3(cell + 30., 5.));
    tone *= 1. + .25 * (vnoise(vec3(q.x * 1.1, q.y * .16, 3.)) - .5);
  }
`;

/** What the screens show: charts, a slow radar, lines of text; and the boards of keys below them. */
function useGlass(keys: boolean) {
  return useShader(() => ({
    defines: keys ? { KEYS: 1 } : {},
    uniforms: { uWindow },
    vertexShader: /* glsl */ `
      attribute float aId;
      varying vec2 vUv;
      varying float vId;
      void main(){ vUv = uv; vId = aId; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vId;
      uniform float uTime;
      ${steelGLSL}
      const vec3 TEAL = vec3(.09, .5, .6);
      float inBox(vec2 p, vec2 a, vec2 b){ return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
      void main(){
        vec2 p = vUv;
        float id = floor(vId + .5);
        vec2 f = max(fwidth(p), vec2(1e-4));
        #ifdef KEYS
          vec3 c = vec3(.1, .115, .125);
          vec2 cells = vec2(15., 8.), cell = floor(p * cells), at = abs(fract(p * cells) - .5);
          float h = hash13(vec3(cell, id + 3.)), group = hash13(vec3(floor(cell / vec2(5., 4.)), id + 9.));
          float key = step(max(at.x, at.y), .33) * step(.12, group);
          float on = step(.72, hash13(vec3(cell, id + floor(uTime * .4 + h * 9.) * .13)));
          vec3 lamp = h < .5 ? vec3(.75, .36, .1) : h < .8 ? TEAL * 1.3 : vec3(.7);
          c = inRoom(mix(c, vec3(.03, .035, .04), key));
          c = mix(c, unfilmed(lamp), key * on * .9);
          if (id == 1. || id == 6.) c = mix(c, unfilmed(TEAL * .5), inBox(p, vec2(.36, .3), vec2(.64, .85)));
        #else
          float kind = mod(id, 3.);
          float v = .12 + .05 * step(.5, fract(p.y * 40.));
          if (kind < .5) {
            // Bars that rise and fall, under a line of text.
            float col = floor(p.x * 22.);
            float high = .1 + .45 * vnoise(vec3(col * .7, uTime * .35, id));
            v = max(v, .75 * step(p.y, high) * step(.25, fract(p.x * 22.)) * inBox(p, vec2(.05, .08), vec2(.95, .62)));
          } else if (kind < 1.5) {
            // Radar.
            vec2 q = (p - vec2(.36, .5)) * vec2(1.76, 1.);
            float r = length(q), a = atan(q.y, q.x), w = f.y * 1.3;
            for (int i = 1; i < 4; i++) v = max(v, .7 * smoothstep(w, 0., abs(r - .14 * float(i))));
            v = max(v, .5 * smoothstep(w, 0., min(abs(q.x), abs(q.y))) * step(r, .42));
            v = max(v, .75 * pow(fract((a + uTime * .5) / 6.2831853), 6.) * step(r, .42));
          } else {
            // Two windows with a wandering line.
            float y = .5 + .28 * (vnoise(vec3(p.x * 9. + uTime * .3, id, 2.)) - .5) * 2.;
            v = max(v, .85 * smoothstep(f.y * 2., 0., abs(p.y - y)) * inBox(p, vec2(.05, .1), vec2(.6, .9)));
            v = max(v, .22 * inBox(p, vec2(.05, .1), vec2(.6, .9)));
          }
          // Lines of text at the side.
          float left = kind < .5 ? .05 : .7, line_ = floor(p.y * 17.);
          float shown = hash13(vec3(line_, id, floor(uTime * .25)));
          v = max(v, .55 * step(.45, fract(p.y * 17.)) * inBox(p, vec2(left, kind < .5 ? .7 : .1), vec2(left + .26 * (.3 + .7 * shown), .92)));
          vec2 rim = min(p, 1. - p);
          vec3 c = unfilmed(mix(vec3(.008, .035, .05), vec3(.2, .82, .9), v * v * .9));
          c = mix(c, vec3(.004), step(min(rim.x * 1.7, rim.y), .02));
        #endif
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
}

export function Tower() {
  const g = useMemo(build, []);
  const parts = useGeometry(() => {
    // Freed together with the component, through one stand-in.
    const stand = new THREE.BufferGeometry();
    stand.addEventListener('dispose', () => {
      for (const p of [g.steel, g.plates, g.grate, g.body, g.brass, g.cloth]) {
        p.body.dispose();
        p.hull.dispose();
      }
      for (const p of [g.lamps, g.screens, g.keys]) p.dispose();
    });
    return stand;
  }, [g]);
  void parts;

  const steel = useSteel('#8a9294');
  const plates = useSteel('#79838a', PLATES);
  const grate = useSteel('#7d8586', GRATING);
  const body = useSteel('#39434a', PANELS);
  const brass = useSteel('#b07a3e');
  const cloth = useSteel('#59626b');
  const ink = useOutline(0.0017);
  const screen = useGlass(false);
  const keys = useGlass(true);
  const lamp = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb25e').multiplyScalar(1.5) }), []);

  return (
    <group>
      {([[g.steel, steel], [g.plates, plates], [g.grate, grate], [g.body, body], [g.brass, brass], [g.cloth, cloth]] as const).map(([p, material], i) => (
        <group key={i}>
          <mesh geometry={p.body} material={material} />
          <mesh geometry={p.hull} material={ink} />
        </group>
      ))}
      <mesh geometry={g.lamps} material={lamp} />
      <mesh geometry={g.screens} material={screen} />
      <mesh geometry={g.keys} material={keys} />
    </group>
  );
}

import { useMemo } from 'react';
import * as THREE from 'three';
import {
  Birds,
  createBlock,
  Crows,
  fbm,
  Pines,
  placeSpots,
  random,
  Reeds,
  Scatter,
  slabStones,
  smoothstep,
  useBuiltGeometry,
  useGeometry,
  useGroundMaterial,
  useWeathered,
  Walls,
  type Perch,
  type Spot,
} from '../../../kit';
import { toCamera } from '../corridor';
import { bare, DUG, fromGrave, graves, ground, inside, mudAt, onGrave, OPEN, toWay, type Grave } from '../graves';
import { GRAVEYARD_WALLS, toWall } from '../herd';
import { height } from '../terrain';
import { PINE } from './common';
import { cross, CROSS, headstone, shovel } from './markers';
import { OpenGrave } from './OpenGrave';

/** The graveyard at the south end of the meadow, inside its walls. Scene keeps the forest off it. */
export const GRAVEYARD = { x0: 48, x1: 82, z0: -986, z1: -950 };

// Everything a grey-green or a grey: the world has one colour.
const GRASS = '#2c332c';
const MUD = '#2d302a';
const EARTH = '#22211d';
const WOOD = '#403f3a';
const STONE = '#686b66';
const LICHEN = '#a3a59f';
const MOSS = '#363b2f';

/** Metres the walls stand high. */
const TALL = 1.35;

/** Metres between the points of the mud. */
const FINE = 0.27;
const AREA = { x0: 27, x1: 90, z0: -993.5, z1: -914 };

/** Where something stands on the mud. */
const on = (x: number, z: number, up = 0): [number, number, number] => [x, ground(x, z) + bare(x, z) * mudAt(x, z, []).lift + up, z];

const upright = new THREE.Vector3(0, 1, 0);
/** A rotation that turns something round, then tips it over its own face and to its side. */
function pose(turn: number, tip: number, side: number): [number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(upright, turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, 0, side)));
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

/** The ground inside the walls: trodden, lumpy mud, heaped over the graves, laid over the terrain. */
function* mud(all: Grave[]): Generator<void, THREE.BufferGeometry> {
  const wide = Math.round((AREA.x1 - AREA.x0) / FINE) + 1;
  const deep = Math.round((AREA.z1 - AREA.z0) / FINE) + 1;
  const position = new Float32Array(wide * deep * 3);
  const colors = new Float32Array(wide * deep * 3);
  const shown = new Float32Array(wide * deep);
  const [grass, wet, earth, c] = [new THREE.Color(GRASS), new THREE.Color(MUD), new THREE.Color(EARTH), new THREE.Color()];
  for (let k = 0; k < deep; k++) {
    const z = AREA.z0 + k * FINE;
    const near = all.filter((g) => Math.abs(g.z - z) < 2);
    for (let i = 0; i < wide; i++) {
      const v = k * wide + i;
      const x = AREA.x0 + i * FINE;
      const how = bare(x, z);
      shown[v] = how;
      if (how === 0) {
        position.set([x, 0, z], v * 3);
        continue;
      }
      const { lift, dug } = mudAt(x, z, near);
      // At its edge it goes down into the grass.
      position.set([x, ground(x, z) + lift * how - 0.3 * (1 - how) ** 2, z], v * 3);
      // Grass still holds here and there, away from where people walk.
      const green = smoothstep(-0.02, 0.3, fbm(x * 0.4 + 3, z * 0.4, 3)) * smoothstep(1, 2.6, toWay(x, z)) * 0.75;
      c.copy(wet).lerp(grass, Math.max(green, 1 - how)).lerp(earth, dug).toArray(colors, v * 3);
    }
    if (k % 4 === 0) yield;
  }
  const index: number[] = [];
  for (let k = 0; k < deep - 1; k++) {
    for (let i = 0; i < wide - 1; i++) {
      const v = k * wide + i;
      if (shown[v] && shown[v + 1] && shown[v + wide] && shown[v + wide + 1]) index.push(v, v + wide, v + 1, v + wide, v + wide + 1, v + 1);
    }
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** What stands and lies at the graves. */
function standing(all: Grave[]) {
  const rand = random(8);
  const either = (size: number) => (rand() - 0.5) * 2 * size;
  const markers: Record<Grave['marker'], Spot[]> = { cross: [], 'broken cross': [], round: [], pointed: [], 'broken stone': [] };
  /** Kerbs, posts, and stones that lie about. */
  const slabs: Spot[] = [];
  const clods: Spot[] = [];
  for (const g of all) {
    const wooden = g.marker === 'cross' || g.marker === 'broken cross';
    const [x, z] = fromGrave(g, 1.42, 0);
    markers[g.marker].push({ position: on(x, z, -0.12), rotation: pose(g.turn - Math.PI / 2, g.lean[0], g.lean[1]), scale: g.size * (wooden ? 1.15 : 1) });
    const beside = (along: number, across: number, up: number, scale: [number, number, number], tilt = 0.06) => {
      const [bx, bz] = fromGrave(g, along, across);
      slabs.push({ position: on(bx, bz, up), rotation: pose(g.turn + either(0.05), either(tilt), either(tilt)), scale });
    };
    if (g.kerb) {
      for (let i = 0; i < 3; i++) {
        for (const across of [-0.62, 0.62]) beside(-0.78 + i * 0.84, across + either(0.03), 0.03 + either(0.04), [0.95 + either(0.08), 0.36, 0.2], 0.05);
      }
      for (const across of [-0.32, 0.32]) beside(-1.25, across, 0.03 + either(0.04), [0.2, 0.34, 0.78], 0.05);
    }
    // What broke off lies in front of it.
    if (g.marker === 'broken stone') beside(0.7, either(0.5), 0.1, [0.5, 0.2, 0.62], 0.35);
    for (let i = 0; g.fresh && i < 7; i++) {
      const [a, b] = [either(1.25), either(0.75)];
      const [cx, cz] = fromGrave(g, a, b);
      const size = 0.06 + rand() * 0.11;
      clods.push({ position: [cx, ground(cx, cz) + mudAt(cx, cz, [g]).lift, cz], rotation: [rand() * 6, rand() * 6, 0], scale: [size * 1.4, size, size * 1.2] });
    }
  }
  // Beside the first stone, a piece of another.
  slabs.push({ position: on(50.7, -948.3, 0.18), rotation: pose(0.9, 0.5, 0.35), scale: [0.75, 0.5, 0.42] });
  // Posts of a fence older than the wall, along its inside.
  for (const [x, z, tall, tip, side] of [
    [48.6, -947.1, 1.55, 0.05, -0.16],
    [52.7, -947.8, 1.8, -0.06, 0.12],
    [58.4, -948.9, 1.6, 0.12, -0.07],
    [65.6, -949.7, 1.7, -0.05, -0.18],
    [43.9, -953.4, 1.35, 0.1, 0.14],
  ]) slabs.push({ position: on(x, z, tall * 0.4), rotation: pose(0.4 + x, tip, side), scale: [0.27, tall, 0.22] });
  // Out of the heap by the open grave.
  for (let i = 0; i < 70; i++) {
    const [a, b] = [DUG.along + either(1.6), DUG.across + either(1.05)];
    const [x, z] = fromGrave(OPEN, a, b);
    const size = 0.06 + rand() * rand() * 0.2;
    clods.push({ position: [x, ground(x, z) + mudAt(x, z, []).lift, z], rotation: [rand() * 6, rand() * 6, 0], scale: [size * 1.4, size, size * 1.2] });
  }
  for (let i = 0; i < 520; i++) {
    const [x, z] = [AREA.x0 + rand() * (AREA.x1 - AREA.x0), AREA.z0 + rand() * (AREA.z1 - AREA.z0)];
    const size = 0.09 + rand() * rand() * 0.32;
    const [a, b] = onGrave(OPEN, x, z);
    if (bare(x, z) < 0.9 || (Math.abs(a) < 1.6 && Math.abs(b) < 1.1)) continue;
    slabs.push({ position: on(x, z, size * 0.08), rotation: pose(rand() * 6.28, either(0.25), either(0.25)), scale: [size, size * 0.4, size * 0.75] });
  }
  return { markers, slabs, clods };
}

/** Rough grass where nobody treads: at the foot of the walls, round the old graves. */
function tufts(all: Grave[]): Spot[] {
  return placeSpots(5200, 31, (rand) => {
    const [x, z] = [AREA.x0 + rand() * (AREA.x1 - AREA.x0 + 2), AREA.z0 - 2 + rand() * (AREA.z1 - AREA.z0 + 5)];
    const [size, turn, luck] = [rand(), rand() * 6.28, rand()];
    const wall = toWall(x, z);
    let grows = 1 - smoothstep(0.45, 1.3, wall);
    // Along the way to the gate, where the feet do not come.
    if (inside(x, z) < 0) grows = Math.max(grows, 0.35 * (1 - smoothstep(1.6, 4, toWay(x, z))));
    for (const g of all) {
      const [a, b] = onGrave(g, x, z);
      const out = Math.hypot(Math.max(0, Math.abs(a) - 1.3), Math.max(0, Math.abs(b) - 0.6));
      if (g.fresh && out < 0.3) return null;
      if (!g.fresh) grows = Math.max(grows, 0.8 * (1 - smoothstep(0, 0.6, out)));
    }
    const [a, b] = onGrave(OPEN, x, z);
    if (wall < 0.36 || luck > grows || toWay(x, z) < 1 || (Math.abs(a) < 2.3 && Math.abs(b) < 3)) return null;
    return { position: on(x, z, -0.03), scale: 0.3 + size * size * 0.5, rotation: [0, turn, 0] };
  });
}

/** Big old spruces close round the walls, none in the camera's way or in the valley ahead of it. */
function spruces(): Spot[] {
  const out: Spot[] = [];
  const rand = random(5);
  for (let i = 0; i < 900 && out.length < 46; i++) {
    const [x, z] = [18 + rand() * 112, -1030 + rand() * 110];
    const [size, turn, a, b] = [11 + rand() * 13, rand() * 6.28, rand(), rand()];
    const away = -inside(x, z);
    // None on the meadow's side.
    if (away < 3.5 || away > 30 || z > -938 - Math.max(0, 88 - x) * 0.9) continue;
    if (toCamera(x, z) < 7 + size * 0.3 || out.some((s) => Math.hypot(s.position[0] - x, s.position[2] - z) < 4.2)) continue;
    out.push({ position: [x, height(x, z) - 0.4, z], scale: size, rotation: [(a - 0.5) * 0.07, turn, (b - 0.5) * 0.07] });
  }
  return out;
}

/** Where the song's view is from (songs/06-hungry-soil.ts): the crows are placed to be seen from there. */
const EYE = { x: 43, z: -955 };
const LOOK = new THREE.Vector2(61 - EYE.x, -967 - EYE.z).normalize();
/** How many on the crosses, and where on the walls (each on the nearest top stone). */
const CROWS = {
  crosses: 7,
  // The first three on the wall beside the camera as the song begins, the others on both sides of the gate.
  wall: [[45.6, -927.8], [48.8, -933.2], [53.2, -940.4], [48.6, -945.6], [55.5, -946.7], [66.5, -947], [43.1, -953.6]],
};

/** A few crows on the crosses and on the walls, side on to the view, well apart, until a crash sends them up. */
function perches(crosses: Spot[]): Perch[] {
  const rand = random(13);
  const out: Perch[] = [];
  const at = new THREE.Vector3();
  const place = new THREE.Object3D();
  const away = (s: Spot, x = EYE.x, z = EYE.z) => Math.hypot(s.position[0] - x, s.position[2] - z);
  const inView = (s: Spot) => new THREE.Vector2(s.position[0] - EYE.x, s.position[2] - EYE.z).normalize().dot(LOOK) > 0.8;
  const sit = (s: Spot, top: number, flat = false) => {
    place.position.set(...s.position);
    place.rotation.set(...s.rotation!);
    if (Array.isArray(s.scale)) place.scale.set(...s.scale);
    else place.scale.setScalar(s.scale ?? 1);
    place.updateMatrix();
    // The top of a cross, or of a stone, whichever way up it lies.
    at.set(0, top, 0).applyMatrix4(place.matrix);
    if (at.y < s.position[1]) at.y = 2 * s.position[1] - at.y;
    const side = (rand() > 0.5 ? 1 : -1) * (Math.PI / 2 + (rand() - 0.5) * 0.9);
    out.push({ position: [at.x, at.y - 0.02, at.z], turn: Math.atan2(at.x - EYE.x, at.z - EYE.z) + side, flat });
  };
  for (const s of crosses.filter((s) => away(s) > 6 && away(s) < 30 && inView(s)).sort((a, b) => away(a) - away(b))) {
    if (out.length >= CROWS.crosses) break;
    if (out.every((p) => away(s, p.position[0], p.position[2]) > 3)) sit(s, CROSS);
  }
  const { tops } = slabStones({ paths: GRAVEYARD_WALLS, height, tall: TALL, seed: 6 });
  for (const [x, z] of CROWS.wall) sit(tops.reduce((a, b) => (away(b, x, z) < away(a, x, z) ? b : a)), 0.45, true);
  return out;
}

/** Stop 6: hungry soil. A village graveyard where the meadow ends: old graves, fresh ones, one still open. */
export default function Graveyard() {
  const all = useMemo(() => graves(toCamera), []);
  const { markers, slabs, clods } = useMemo(() => standing(all), [all]);
  const crows = useMemo(() => perches(markers.cross), [markers]);
  const grass = useMemo(() => tufts(all), [all]);
  const trees = useMemo(spruces, []);

  // Right after the ground it lies on, before the squares further off (their ranks: 50 and up from there).
  const mudShape = useBuiltGeometry(() => mud(all), [all], () => 60);
  const mudGround = useGroundMaterial(1.9, 0.9);
  const crossShape = useGeometry(() => cross(), []);
  const brokenCross = useGeometry(() => cross(true), []);
  const round = useGeometry(() => headstone('round'), []);
  const pointed = useGeometry(() => headstone('pointed'), []);
  const brokenStone = useGeometry(() => headstone('broken stone'), []);
  const slab = useGeometry(() => createBlock(11, 0.36), []);
  const clod = useGeometry(() => createBlock(3, 0.7), []);
  const shovelShape = useGeometry(shovel, []);

  const wood = useWeathered({ color: WOOD, lichen: LICHEN, lichens: 0.35, moss: MOSS, mosses: 0.2, grain: [17, 1.5, 17], damp: 0.45, bump: 0.7 });
  const stone = useWeathered({ color: STONE, lichen: LICHEN, lichens: 0.6, moss: MOSS, mosses: 0.45, grain: [6, 6, 6], damp: 0.35, bump: 0.6 });
  // Kerbs, posts and what lies about: worn round like the stones of the walls.
  const loose = useWeathered({ color: '#595c57', lichen: LICHEN, lichens: 0.4, moss: MOSS, mosses: 0.4, grain: [6, 9, 6], bump: 0.9, sides: 0.4, soft: 0.5 });
  const earth = useWeathered({ color: EARTH, grain: [8, 8, 8] });

  const [sx, sz] = fromGrave(OPEN, DUG.along + 0.35, DUG.across - 0.1);
  return (
    <>
      {/* What lies in the mud comes with it, or it would hang in the air until then. */}
      {mudShape && (
        <>
          {/* Before the terrain, which it hides: what lies under it is then not worked out at all. */}
          <mesh geometry={mudShape} material={mudGround} renderOrder={-1} />
          <OpenGrave earth={EARTH} />
          <Scatter spots={slabs} geometry={slab}>
            <primitive object={loose} attach="material" />
          </Scatter>
          <Scatter spots={clods} geometry={clod}>
            <primitive object={earth} attach="material" />
          </Scatter>
          <mesh geometry={shovelShape} material={wood} position={[sx, ground(sx, sz) + mudAt(sx, sz, []).lift - 0.16, sz]} rotation={pose(OPEN.turn + 1.1, 0.2, -0.18)} />
        </>
      )}
      {([
        [markers.cross, crossShape, wood],
        [markers['broken cross'], brokenCross, wood],
        [markers.round, round, stone],
        [markers.pointed, pointed, stone],
        [markers['broken stone'], brokenStone, stone],
      ] as const).map(([spots, geometry, material], i) => (
        <Scatter key={i} spots={spots} geometry={geometry}>
          <primitive object={material} attach="material" />
        </Scatter>
      ))}

      <Walls paths={GRAVEYARD_WALLS} height={height} tall={TALL} seed={6} kind="slabs" near={(x, z) => toCamera(x, z) < 16} />
      <Reeds spots={grass} color="#4b4f43" heads={0} />
      <Pines spots={trees} color={PINE} near={() => true} />
      <Crows perches={crows} />
      <Birds center={[66, height(66, -968) + 26, -968]} radius={26} count={9} color="#101312" size={1.3} speed={0.7} />
    </>
  );
}

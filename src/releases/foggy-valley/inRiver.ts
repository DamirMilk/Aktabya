import * as THREE from 'three';
import { createRock, noise, placeSpots, smoothstep, type Flow, type Obstacle, type Spot } from '../../kit';
import { WHEEL } from './places';
import { height, river, riverLevel, WEIR } from './terrain';

/** What lies and stands in the river. The zones draw it, and the water (Scene) runs round it, so it is made in one place. */

const between = (a: number, b: number, r: number) => a + (b - a) * r;

/** The river runs south, towards us: down from the weir and past the bridge to where the album begins. */
export const riverFlow: Flow = (_, z) => {
  const bend = river(z + 0.5) - river(z - 0.5);
  const k = 0.5 / Math.hypot(bend, 1);
  return [bend * k, k];
};

/** Boulders along both banks, half of them in the water. */
const alongBanks = (count: number, seed: number, from: number, to: number, size: number) =>
  placeSpots(count, seed, (rand) => {
    const z = between(from, to, rand());
    const side = rand() > 0.5 ? 1 : -1;
    const x = river(z) + side * (7.5 + rand() * 6);
    const s = 0.3 + rand() * rand() * size;
    return { position: [x, height(x, z) + s * 0.15, z], scale: [s * 1.3, s * 0.75, s], rotation: [rand(), rand() * 6, rand()] };
  });

export const upriverStones = alongBanks(190, 6, 110, 760, 1.9);
export const riverStones = alongBanks(90, 5, 70, -190, 1.8);
export const bridgeStones = placeSpots(70, 31, (rand) => {
  const z = -230 - rand() * 70;
  const side = rand() > 0.5 ? 1 : -1;
  const x = river(z) + side * (8 + rand() * 5);
  const s = 0.4 + rand() * rand() * 1.6;
  return { position: [x, height(x, z) + s * 0.1, z], scale: [s * 1.3, s * 0.7, s], rotation: [rand(), rand() * 6, rand()] };
});

/** Tufts of old grass hanging over the edge of the bank. */
export const tufts = placeSpots(9000, 47, (rand) => {
  const z = between(-420, 640, rand());
  const side = rand() > 0.5 ? 1 : -1;
  const x = river(z) + side * (10.5 + rand() * rand() * 9);
  const size = 0.35 + rand() * 0.5;
  const turn = rand() * 6.28;
  const up = height(x, z) - riverLevel(z);
  if (up < 0.45 || up > 2.6 || noise(x * 0.13, z * 0.13) < -0.15) return null;
  return { position: [x, height(x, z) - 0.05, z], scale: [size * 1.7, size, size * 1.7], rotation: [0, turn, 0] };
});

const allStones = [...upriverStones, ...riverStones, ...bridgeStones];

/** Metres between a point of the map and a log. */
const toLog = ({ position, scale, rotation }: Spot, x: number, z: number) => {
  const half = (scale as number[])[0] / 2;
  const [ux, uz] = [Math.cos(rotation![1]), -Math.sin(rotation![1])];
  const t = Math.min(half, Math.max(-half, (x - position[0]) * ux + (z - position[2]) * uz));
  return Math.hypot(position[0] + ux * t - x, position[2] + uz * t - z);
};

/** Dead pines that slid down the bank, one end in the water. Moved along it until none goes through a boulder. */
export const logs = placeSpots(16, 14, (rand) => {
  const first = between(110, 500, rand());
  const side = rand() > 0.5 ? 1 : -1;
  const out = 10 + rand() * 3;
  const length = 6 + rand() * 6;
  const thick = 0.2 + rand() * 0.2;
  const turn = rand() * 6.28;
  let log: Spot | null = null;
  for (let i = 0; i < 40; i++) {
    const z = first + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.8;
    const x = river(z) + side * out;
    log = { position: [x, height(x, z) + thick, z], scale: [length, thick, thick], rotation: [0, turn, side * 0.14] };
    if (allStones.every((s) => toLog(log!, s.position[0], s.position[2]) > (s.scale as number[])[0] * 1.25 + thick)) return log;
  }
  return null;
});

/** Whether a tree here would stand in a log. */
export const onLog = (x: number, z: number) => logs.some((l) => toLog(l, x, z) < 1);

/** Where the water cuts a boulder: its triangles against the surface. Rounder than the one drawn, but the same shape. */
const shapes = new Map<number, THREE.BufferGeometry>();
function outlineOf({ position, scale, rotation }: Spot, seed: number, level: number): number[][] {
  if (!shapes.has(seed)) shapes.set(seed, createRock(seed, 3));
  const shape = shapes.get(seed)!;
  const place = new THREE.Object3D();
  place.position.set(...position);
  place.rotation.set(...rotation!);
  place.scale.set(...(scale as [number, number, number]));
  place.updateMatrix();
  const pos = shape.attributes.position;
  const points = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(place.matrix));
  const index = shape.index!;
  const out: number[][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => points[index.getX(i + k)]);
    const cut: number[] = [];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [corners[k], corners[(k + 1) % 3]];
      if (a.y > level === b.y > level) continue;
      const t = (level - a.y) / (b.y - a.y);
      cut.push(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    }
    if (cut.length === 4) out.push(cut);
  }
  return out;
}

/** A boulder as the water meets it; one just under the surface makes it boil a little. */
const ofStone = (seed: number) => (spot: Spot): Obstacle[] => {
  const [x, y, z] = spot.position;
  const s = (spot.scale as number[])[2];
  const level = riverLevel(z);
  if (Math.abs(level - y) > s * 1.8) return [];
  const outline = outlineOf(spot, seed, level);
  if (outline.length === 0) return y < level && level - y < s * 1.3 ? [{ x, z, r: s * 0.7, churn: 0.12 }] : [];
  // Round its middle, for the current; its edge is the outline itself.
  const xs = outline.flatMap((l) => [l[0], l[2]]);
  const zs = outline.flatMap((l) => [l[1], l[3]]);
  const middle = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const [mx, mz] = [middle(xs), middle(zs)];
  const r = xs.reduce((sum, v, i) => sum + Math.hypot(v - mx, zs[i] - mz), 0) / xs.length;
  return r > 0.15 ? [{ x: mx, z: mz, r, outline }] : [];
};

/** A wall's corners, as lines. */
const corners = (...at: [number, number][]) => at.map((a, i) => [...a, ...at[(i + 1) % at.length]]);

/** A log as a row of posts, where it is in the water. */
function ofLog({ position, scale, rotation }: Spot): Obstacle[] {
  const [length, thick] = scale as number[];
  const way = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(...rotation!));
  const out: Obstacle[] = [];
  for (let t = -length / 2; t <= length / 2; t += 0.5) {
    const [x, y, z] = [position[0] + way.x * t, position[1] + way.y * t, position[2] + way.z * t];
    if (Math.abs(y - riverLevel(z)) < thick * 1.15) out.push({ x, z, r: thick + 0.12 });
  }
  return out;
}

/** Where the lantern boat lies, its bow turned from -z. */
export const BOAT = { x: river(-58) + 1, z: -58, heading: 0.9 };
/** Its hull at the water: along it, half its width there. */
const hull = [[-2.5, 0], [-2, 0.5], [-1.2, 0.8], [0, 0.92], [1.2, 0.8], [2, 0.5], [2.5, 0]];
const waterline = corners(
  ...[...hull, ...hull.slice(1, -1).reverse().map(([along, half]) => [along, -half])].map(([along, side]): [number, number] => [
    BOAT.x + side * Math.cos(BOAT.heading) + along * Math.sin(BOAT.heading),
    BOAT.z - side * Math.sin(BOAT.heading) + along * Math.cos(BOAT.heading),
  ]),
);

const obstacles: Obstacle[] = [
  // The seeds are the ones the zones draw them with.
  ...upriverStones.flatMap(ofStone(4)),
  ...riverStones.flatMap(ofStone(3)),
  ...bridgeStones.flatMap(ofStone(7)),
  ...logs.flatMap(ofLog),
  // The bridge's feet, measured from the model at the height of the water.
  { x: 6.2, z: -263.1, r: 2.1, outline: corners([-3, -266.7], [8.3, -265], [7.7, -261], [-3, -262.6]) },
  { x: 22.8, z: -260.9, r: 2.1, outline: corners([20.5, -263.1], [31, -261.5], [31.7, -257.2], [21, -258.9]) },
  // The lantern boat on its rope; it gives way, so there is little foam.
  ...[-1.6, 0, 1.6].map((t) => ({ x: BOAT.x - Math.sin(BOAT.heading) * t, z: BOAT.z - Math.cos(BOAT.heading) * t, r: 0.8, foam: 0.3, outline: waterline })),
  // The mill's wheel, and the foot of the weir from bank to bank.
  { x: WHEEL.position[0], z: WHEEL.position[2] + 2.5, r: 1.6, churn: 0.35 },
  ...Array.from({ length: 11 }, (_, i) => ({ x: river(WEIR) - 10 + i * 2, z: WEIR + 3, r: 1.6, churn: 0.35 })),
];

/** What stands in one length of the river. */
export const obstaclesIn = ([x, z]: [number, number], [w, d]: [number, number]): Obstacle[] =>
  obstacles.filter((o) => Math.abs(o.x - x) < w / 2 && Math.abs(o.z - z) < d / 2 + 12);

/** How much of the ground at a point is the river's own: washed stones and wet earth, 0 to 1. */
export const washed = (x: number, z: number) => (z > -1100 ? 1 - smoothstep(12.5, 15.5, Math.abs(x - river(z))) : 0);

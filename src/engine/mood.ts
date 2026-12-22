import * as THREE from 'three';
import { sampler } from './cameraPath.ts';
import { atOf, type Layout } from './layout.ts';
import type { Atmosphere, AtmosphereChange, Vec3 } from './types.ts';

/**
 * The light and air at one point of a world: its atmosphere with every default filled in and the
 * colours as numbers, so two of them can be blended. Pure maths, no DOM.
 */
export interface Mood {
  zenith: Vec3;
  horizon: Vec3;
  ground: Vec3;
  falloff: number;
  stars: number;
  clouds: number;
  sunDirection: Vec3;
  sunColor: Vec3;
  intensity: number;
  disc: number;
  glow: number;
  density: number;
  height: number;
  base: number;
  drift: number;
  ambient: number;
  exposure: number;
  grain: number;
  paint: number;
  paintNear: number;
}

export interface MoodKey {
  at: number;
  mood: Mood;
}

const VECTORS = ['zenith', 'horizon', 'ground', 'sunDirection', 'sunColor'] as const;
const NUMBERS = [
  'falloff', 'stars', 'clouds', 'intensity', 'disc', 'glow', 'density', 'height', 'base', 'drift', 'ambient', 'exposure', 'grain',
  'paint', 'paintNear',
] as const;

const rgb = (color: string) => new THREE.Color(color).toArray() as Vec3;
const unit = (v: Vec3) => new THREE.Vector3(...v).normalize().toArray() as Vec3;

/** An atmosphere, with a song's changes on top, ready to use. */
export function moodOf(atmosphere: Atmosphere, change: AtmosphereChange = {}): Mood {
  const all = { ...atmosphere, ...change };
  const sky = { ...atmosphere.sky, ...change.sky };
  const sun = { ...atmosphere.sun, ...change.sun };
  const fog = { ...atmosphere.fog, ...change.fog };
  return {
    zenith: rgb(sky.zenith),
    horizon: rgb(sky.horizon),
    ground: rgb(sky.ground ?? sky.horizon),
    falloff: sky.falloff ?? 3,
    stars: sky.stars ?? 0,
    clouds: sky.clouds ?? 0,
    sunDirection: unit(sun.direction),
    sunColor: rgb(sun.color),
    intensity: sun.intensity ?? 2,
    disc: sun.disc ?? 1,
    glow: sun.glow ?? 1,
    density: fog.density ?? 0.004,
    height: fog.height ?? 40,
    base: fog.base ?? 0,
    drift: fog.drift ?? 0,
    ambient: all.ambient ?? 1,
    exposure: all.exposure ?? 1,
    grain: all.grain ?? 0.05,
    paint: all.paint ?? 0,
    paintNear: all.paintNear ?? 0.35,
  };
}

interface Moods {
  atmosphere: Atmosphere;
  songs: { atmosphere?: AtmosphereChange }[];
}

/**
 * The moods along a world, placed like the camera's shots: the world's own at the album title and at
 * songs without changes, a song's own for as long as the camera stands at it. The way out keeps the
 * last song's. A world whose songs change nothing has one mood.
 */
export function moodKeys({ atmosphere, songs }: Moods, layout: Layout, first: boolean, last: boolean): MoodKey[] {
  const world = moodOf(atmosphere);
  if (!songs.some((s) => s.atmosphere)) return [{ at: 0, mood: world }];
  const key = (r: number, mood: Mood): MoodKey => ({ at: atOf(layout, r, first, last), mood });
  return [
    key(layout.album.end, world),
    ...songs.flatMap((song, i) => {
      const mood = song.atmosphere ? moodOf(atmosphere, song.atmosphere) : world;
      return [key(layout.songs[i].start, mood), key(layout.songs[i].end, mood)];
    }),
  ];
}

/** The mood at a point on the camera's way, on the same smooth curve the camera moves along. */
export function moodAt(keys: MoodKey[], at: number): Mood {
  if (keys.length === 1) return keys[0].mood;
  const pick = sampler(keys, at);
  const mood = {} as Mood;
  for (const name of NUMBERS) mood[name] = pick((k) => k.mood[name]);
  for (const name of VECTORS) mood[name] = [pick((k) => k.mood[name][0]), pick((k) => k.mood[name][1]), pick((k) => k.mood[name][2])];
  mood.sunDirection = unit(mood.sunDirection);
  return mood;
}

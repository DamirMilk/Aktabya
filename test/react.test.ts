import './ts-imports.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { filmic } from '../src/engine/filmic.ts';
import { AIR_DENSITY, AIR_DRIFT, LIGHT_GLOW, LIGHT_INTENSITY, moodOf, react, type Mood } from '../src/engine/mood.ts';
import { decode, faded, slew, stepGate, valuesAt, type Envelope, type MusicFile } from '../src/engine/music.ts';
import type { Reaction, Release, Song } from '../src/engine/types.ts';
import { analysisHash, fileHash, isCurrent, readEnvelope, songsWithAudio } from '../scripts/music-files.mjs';

const valley = moodOf({
  sky: { zenith: '#6d7d82', horizon: '#c3cbc8' },
  sun: { direction: [0.35, 0.3, -1], color: '#fff1da', intensity: 1.1, glow: 0.55 },
  fog: { density: 0.014, height: 24, drift: 0.6 },
});
const loud = { energy: 1, swell: 1 };
const COLOURS = ['zenith', 'horizon', 'ground', 'sunColor', 'sunDirection'] as const;

test('react: strength 0 and silence change nothing', () => {
  assert.equal(react(valley, loud, undefined, false), valley);
  assert.equal(react(valley, loud, { light: 0, air: 0 }, false), valley);
  assert.equal(react(valley, { energy: 0, swell: 0 }, { light: 1, air: 1 }, false), valley);
});

test('react: every value stays within its cap, and no colour changes', () => {
  for (const energy of [0, 0.3, 1]) {
    for (const swell of [0, 0.5, 1]) {
      const m = react(valley, { energy, swell }, { light: 1, air: 1 }, false);
      assert.ok(m.intensity >= valley.intensity && m.intensity <= valley.intensity * (1 + LIGHT_INTENSITY) + 1e-12);
      assert.ok(m.glow >= valley.glow && m.glow <= valley.glow + LIGHT_GLOW + 1e-12);
      assert.ok(m.density <= valley.density && m.density >= valley.density * (1 - AIR_DENSITY) - 1e-12);
      assert.ok(m.drift >= valley.drift && m.drift <= Math.min(1, valley.drift + AIR_DRIFT) + 1e-12);
      for (const c of COLOURS) assert.deepEqual(m[c], valley[c]);
      assert.equal(m.exposure, valley.exposure);
    }
  }
});

test('react: with reduced motion the drift stays as it is', () => {
  assert.equal(react(valley, loud, { light: 1, air: 1 }, true).drift, valley.drift);
});

// ---- The worlds that react, with their songs' envelopes ----

const releasesDir = new URL('../src/releases/', import.meta.url);
const reacting: { slug: string; release: Release; songs: { name: string; song: Song }[] }[] = [];
for (const slug of readdirSync(releasesDir).filter((s) => !s.startsWith('_') && existsSync(new URL(`${s}/release.ts`, releasesDir)))) {
  const release: Release = (await import(new URL(`${slug}/release.ts`, releasesDir).href)).default;
  if (!release.react) continue;
  const dir = new URL(`${slug}/songs/`, releasesDir);
  const names = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d+-.+\.ts$/.test(f)) : [];
  const songs = [];
  for (const file of names) songs.push({ name: file.replace(/\.ts$/, ''), song: (await import(new URL(file, dir).href)).default as Song });
  reacting.push({ slug, release, songs });
}

const analysis = analysisHash();
const envelopes = new Map<string, Envelope>();
for (const s of await songsWithAudio()) {
  const stored = s.present ? readEnvelope(s.envelope) : undefined;
  if (stored && isCurrent(stored, fileHash(s.mp3), analysis)) envelopes.set(`${s.album}/${s.name}`, decode(stored as MusicFile));
}

// ---- No flashing (decision 6) ----

/** Nothing may change the whole picture's brightness by this much... */
const FLASH = 0.03;
/** ...within this many seconds. Our own bar, far stricter than WCAG 2.3.1's flash count. */
const FLASH_SECONDS = 1 / 3;
/**
 * How much of the whole picture's brightness each reaction moves, as a share of its own change. 1 (as
 * if it covered the whole picture, which overstates it) until measured on screen. The sun's glow is
 * worked out instead (`glowShare`).
 */
const SHARES = { sun: 1, fog: 1 };

/**
 * The glow's share, worked out as an upper bound: the camera looking straight at the sun with the
 * world's narrowest lens, and every pixel showing sky (the fog takes the sky's colour, glow included,
 * so a fogged surface is at most as bright with it; a darker one only lowers the share). The glow
 * term is sunColor * glow * (.22 s^5 + .55 s^70), as in atmosphereGLSL.
 */
function glowShare(m: Mood, fov: number, aspect = 16 / 9): number {
  const sun = new THREE.Vector3(...m.sunDirection).normalize();
  const right = new THREE.Vector3().crossVectors(sun, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, sun);
  const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const h = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const d = new THREE.Vector3();
  let glow = 0;
  let sky = 0;
  for (let y = -1; y <= 1; y += 0.05) {
    for (let x = -1; x <= 1; x += 0.05) {
      d.copy(sun).addScaledVector(right, x * h * aspect).addScaledVector(up, y * h).normalize();
      d.y = Math.max(d.y, 0); // the haze looks up the sky no lower than the horizon
      d.normalize();
      const s = Math.max(d.dot(sun), 0);
      const k = 0.22 * s ** 5 + 0.55 * s ** 70;
      const far = Math.min(1, 1 - Math.exp(-Math.abs(d.y) * m.falloff));
      const base = m.horizon.map((c, i) => c + (m.zenith[i] - c) * far);
      glow += k * lum(m.sunColor);
      sky += lum(base) + m.glow * k * lum(m.sunColor);
    }
  }
  return (m.glow * glow) / sky;
}
/**
 * More drift makes the fog thicker on average: the drift term mix(1, .25 + 3 bank^2, drift) has a mean
 * of about 1 + 0.066 drift (bank is about 0.5 +- 0.15).
 */
const DRIFT_MEAN = 0.07;

/**
 * How far the music has moved the picture's brightness from the mood at rest, every change counted as
 * brightening (the worst case: they never cancel). The fog part as 1 plus half its density change.
 */
function brightness(rest: Mood, moved: Mood, glow: number): number {
  const fog = (m: Mood) => m.density * (1 + DRIFT_MEAN * m.drift);
  return (
    1 +
    SHARES.sun * Math.abs(moved.intensity / rest.intensity - 1) +
    (glow * Math.abs(moved.glow - rest.glow)) / Math.max(rest.glow, 0.05) +
    0.5 * SHARES.fog * Math.abs(fog(moved) / fog(rest) - 1)
  );
}

/**
 * The largest change of brightness within FLASH_SECONDS while a song plays, as sound.ts makes it (the
 * gate for the fast curves, the speed limit for energy): heard from its start to its end, heard from
 * its loudest moment on (sound switched on there), and heard until its loudest moment (switched off).
 */
function worstFlash(e: Envelope, rest: Mood, strengths: Reaction, fov: number): number {
  const dt = 1 / e.rate;
  const frames = e.energy.length;
  const glow = glowShare(rest, fov);
  const series = (heardAt: (i: number) => boolean) => {
    const out: number[] = [];
    // A few seconds after the end too, while it settles.
    for (let i = 0, gate = 0, energy = 0; i < frames + 10 * e.rate; i++) {
      const heard = i < frames && heardAt(i);
      const v = valuesAt(e, 0, Math.min(i, frames - 1) * dt);
      gate = stepGate(gate, heard, dt);
      energy = slew(energy, heard ? v.energy : 0, dt);
      out.push(brightness(rest, react(rest, { ...faded(v, gate), energy }, strengths, false), glow));
    }
    return out;
  };
  const loudest = e.energy.indexOf(Math.max(...e.energy));
  const window = Math.round(FLASH_SECONDS * e.rate);
  let worst = 0;
  for (const b of [series(() => true), series((i) => i >= loudest), series((i) => i < loudest)]) {
    for (let i = 0; i + 1 < b.length; i++) {
      const part = b.slice(i, i + window + 1);
      worst = Math.max(worst, Math.max(...part) / Math.min(...part) - 1);
    }
  }
  return worst;
}

for (const world of reacting) {
  test(`${world.slug}: the music never flashes the picture (under ${FLASH * 100}% within ${FLASH_SECONDS.toFixed(2)} s)`, (t) => {
    const heard = world.songs.filter((s) => envelopes.has(`${world.slug}/${s.name}`));
    if (!heard.length) return t.skip('no song with a current envelope');
    const strengths = world.release.react!;
    const views = [...world.release.arrive, ...world.release.leave, ...world.songs.flatMap((s) => [s.song.view ?? {}, ...(s.song.via ?? [])])];
    const fov = Math.min(...views.map((v) => v.fov ?? 55));
    const moodOfSong = (s: (typeof heard)[number]) => moodOf(world.release.atmosphere, s.song.atmosphere);
    t.diagnostic(`glow share at most ${Math.max(...heard.map((s) => glowShare(moodOfSong(s), fov))).toFixed(3)} (lens ${fov} degrees)`);
    const flashOf = (react: Reaction) =>
      Math.max(...heard.map((s) => worstFlash(envelopes.get(`${world.slug}/${s.name}`)!, moodOfSong(s), react, fov)));
    const worst = flashOf(strengths);
    t.diagnostic(`worst: ${(worst * 100).toFixed(2)}% at ${JSON.stringify(strengths)}`);
    // The highest strength of each reaction alone that would still pass, so a strength asked for can be checked at once.
    for (const name of ['light', 'air'] as const) {
      let lo = 0;
      let hi = 1;
      if (flashOf({ [name]: 1 }) < FLASH) lo = 1;
      else for (let k = 0; k < 12; k++) flashOf({ [name]: (lo + hi) / 2 }) < FLASH ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      t.diagnostic(`${name} alone passes up to ${lo.toFixed(2)}`);
    }
    assert.ok(worst < FLASH, `the picture's brightness changes by ${(worst * 100).toFixed(2)}% within ${FLASH_SECONDS.toFixed(2)} s`);
  });
}

// ---- No hue change through the tone mapping ----

/** Degrees a brightened colour may drift in hue on screen. */
const HUE_DRIFT = 1;
/** The most saturated surface colours of each reacting world, picked by hand from its scene: the sun brightens them. */
const SURFACES: Record<string, string[]> = {
  'foggy-valley': ['#4a3d2c', '#2a211b', '#0d1413'],
};

// Hue is measured as shown on screen (after the sRGB encoding): in linear light the same change reads
// about 1.5 times as many degrees (amber at +35%: 2.7 on screen, 4.2 in linear light).
const encode = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
/** Hue in degrees as shown on screen, or null for a grey (or near white or black), whose hue means nothing. */
function hueOnScreen(linear: number[]): number | null {
  const [r, g, b] = linear.map((v) => encode(filmic(v)));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 0.02 || max - min < 0.05 * max || max - min < 0.01) return null;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
const LEVELS = Array.from({ length: 49 }, (_, i) => 0.02 * 200 ** (i / 48)); // 0.02 to 4, in linear light

/** The most a colour's hue moves on screen when it is made `gain` times brighter, over every level. */
function hueDrift(colour: number[], gain: number): number {
  let worst = 0;
  for (const level of LEVELS) {
    const a = hueOnScreen(colour.map((c) => c * level));
    const b = hueOnScreen(colour.map((c) => c * level * gain));
    if (a === null || b === null) continue;
    const d = Math.abs(a - b);
    worst = Math.max(worst, Math.min(d, 360 - d));
  }
  return worst;
}

const linear = (hex: string) => new THREE.Color(hex).toArray();

test('filmic: the shader and its JavaScript copy are the same curve', async () => {
  const { filmicGLSL } = await import('../src/engine/filmic.ts');
  assert.match(filmicGLSL, /\(x\*\(2\.51\*x\+\.03\)\)\/\(x\*\(2\.43\*x\+\.59\)\+\.14\)/);
  assert.equal(filmic(0), 0);
  assert.ok(Math.abs(filmic(1) - 2.54 / 3.16) < 1e-12);
});

test('the hue check catches amber drifting towards yellow', () => {
  // Glow's default amber at +35% drifts about 2.7 degrees on screen, at +15% about 1.3; at +7% it stays within one.
  assert.ok(hueDrift(linear('#ffb45e'), 1.35) > 2.5);
  assert.ok(hueDrift(linear('#ffb45e'), 1.15) > HUE_DRIFT);
  assert.ok(hueDrift(linear('#ffb45e'), 1.07) <= HUE_DRIFT);
});

for (const world of reacting) {
  test(`${world.slug}: no colour the music brightens changes its hue on screen (within ${HUE_DRIFT} degree)`, (t) => {
    const light = world.release.react!.light ?? 0;
    if (!light) return t.skip('its light does not react');
    const gain = 1 + LIGHT_INTENSITY * light;
    const moods = [moodOf(world.release.atmosphere), ...world.songs.map((s) => moodOf(world.release.atmosphere, s.song.atmosphere))];
    let worst = 0;
    const check = (label: string, colour: number[]) => {
      const drift = hueDrift(colour, gain);
      worst = Math.max(worst, drift);
      assert.ok(drift <= HUE_DRIFT, `${label} drifts ${drift.toFixed(2)} degrees at +${((gain - 1) * 100).toFixed(1)}%`);
    };
    for (const [i, m] of moods.entries()) {
      const at = i === 0 ? 'album' : world.songs[i - 1].name;
      check(`${at}: the sun colour`, m.sunColor);
      for (const sky of ['zenith', 'horizon', 'ground'] as const) check(`${at}: the ${sky}`, m[sky]);
      // The sun brightens lit surfaces by their colour times its own.
      for (const surface of SURFACES[world.slug] ?? []) check(`${at}: ${surface} in the sun`, linear(surface).map((c, k) => c * m.sunColor[k]));
    }
    t.diagnostic(`worst drift ${worst.toFixed(2)} degrees`);
  });
}

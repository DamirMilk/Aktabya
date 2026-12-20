import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyMusic, atmosphereUniforms, PUFF, puffShape } from '../src/engine/atmosphere.ts';
import { decode, PUFFS, puffsAt, SILENT, valuesAt } from '../src/engine/music.ts';

const song = decode({
  version: 2, seconds: 30, rate: 20, energy: '', swell: '', low: '', air: '', hits: [], quakes: [],
  // Strikes at 1, 2, 3, 4 and 5 s; the one at 2 s a long note (fog back over 5 s), the rest 30 ms (0.3 s).
  kicks: [[1, 1, 0.03], [2, 0.5, 0.5], [3, 0.8, 0.03], [4, 0.6, 0.03], [5, 0.9, 0.03]],
  cymbals: [[2.5, 1]],
});

test('each strike sets off a puff that lasts as long as its fog takes to come back', () => {
  assert.deepEqual(puffsAt(song, 0.5), []);
  assert.deepEqual(puffsAt(song, 1.1).map((p) => p.id), [0]);
  assert.deepEqual(puffsAt(song, 1.4), [], 'a 30 ms note: back in 0.3 s');
  assert.deepEqual(puffsAt(song, 2.6).map((p) => p.id), [1], 'a cymbal is no puff');
  const at = puffsAt(song, 5.1);
  assert.ok(at.length <= PUFFS);
  assert.deepEqual(at.map((p) => p.id), [5, 1], 'newest first; the long note still pushing');
  assert.ok(Math.abs(at[0].strength - 0.9) < 1e-6, 'as strong as its velocity');
});

test('a puff starts in front of the camera and stays where it started', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(100, 10, 200);
  camera.lookAt(100, 10, 0); // looking along -z
  const music = { ...valuesAt(song, 0, 1.05), index: 0 };
  applyMusic(music, { fog: 1, motion: 1 }, false, camera);
  const puff = atmosphereUniforms.uPuffs.value[0].clone();
  assert.ok(puff.w > 0.9, 'as strong as the strike');
  assert.ok(puff.y < 200 - PUFF.distance[0] + 1 && puff.y > 200 - PUFF.distance[1] - 1, 'in front of the camera');
  assert.ok(Math.abs(puff.x - 100) <= PUFF.spread / 2 + 1e-9);
  camera.lookAt(0, 10, 200); // turned away
  applyMusic({ ...valuesAt(song, 0, 1.2), index: 0 }, { fog: 1, motion: 1 }, false, camera);
  assert.equal(atmosphereUniforms.uPuffs.value[0].x, puff.x, 'it does not follow the camera');
  assert.equal(atmosphereUniforms.uPuffs.value[0].y, puff.y);
});

test('no puffs without fog strength, or with reduced motion', () => {
  const music = { ...valuesAt(song, 0, 1.05), index: 0 };
  applyMusic(music, { fog: 0, motion: 1 }, false);
  assert.equal(atmosphereUniforms.uPuffs.value[0].w, 0);
  applyMusic(music, { fog: 1, motion: 1 }, true);
  assert.equal(atmosphereUniforms.uPuffs.value[0].w, 0);
  applyMusic(SILENT, { fog: 1 }, false);
  assert.equal(atmosphereUniforms.uPuffs.value[0].w, 0);
});

test('soft strikes stay small, the hardest clear a very large part of the valley, 80% at most', () => {
  const soft = puffShape(76 / 127);
  const hard = puffShape(1);
  assert.ok(soft.radius < 35, `a soft strike reaches ${soft.radius.toFixed(0)} m`);
  assert.ok(Math.abs(soft.thin - 0.5) < 0.05);
  assert.equal(hard.radius, PUFF.radius[1]);
  assert.equal(hard.thin, 0.8);
  assert.ok(puffShape(100 / 127).radius > 2 * soft.radius, 'it grows steeply with velocity');
});

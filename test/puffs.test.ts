import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyMusic, atmosphereUniforms } from '../src/engine/atmosphere.ts';
import { decode, FRONT, frontEnd, frontShape, PUFFS, puffsAt, SILENT, SWAY, valuesAt } from '../src/engine/music.ts';

const song = decode({
  version: 2, seconds: 30, rate: 20, energy: '', swell: '', low: '', air: '', hits: [], quakes: [],
  // Strikes at 1, 2, 3, 4 and 5 s; the one at 2 s a long note (fog back over 5 s), the rest 30 ms (0.3 s).
  kicks: [[1, 1, 0.03], [2, 0.5, 0.5], [3, 0.8, 0.03], [4, 0.6, 0.03], [5, 0.9, 0.03]],
  rides: [[2.5, 1]],
});

test('each kick sends a wall of fog that lasts until it has come its way and the fog is back', () => {
  assert.deepEqual(puffsAt(song, 0.5), []);
  assert.deepEqual(puffsAt(song, 1.1).map((p) => p.id), [0]);
  assert.deepEqual(puffsAt(song, 2.6).map((p) => p.id), [1, 0], 'newest first; a ride is no wall');
  assert.equal(puffsAt(song, 1 + frontEnd(1, 0.3) - 0.01).at(-1)!.id, 0);
  assert.ok(!puffsAt(song, 1 + frontEnd(1, 0.3) + 0.01).some((p) => p.id === 0));
  assert.ok(puffsAt(song, 5.1).length <= PUFFS);
  assert.ok(Math.abs(puffsAt(song, 5.1)[0].strength - 0.9) < 1e-6, 'as strong as its velocity');
});

test('a wall starts far in front of the camera, comes at it, and keeps its way', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(100, 10, 200);
  camera.lookAt(100, 10, 0); // looking along -z
  const music = { ...valuesAt(song, 0, 1.05), index: 0 };
  applyMusic(music, { fog: 1, motion: 1 }, false, camera);
  const puff = atmosphereUniforms.uPuffs.value[0].clone();
  assert.ok(Math.abs(puff.w - FRONT.wall) < 1e-6, 'as dense as the strike');
  assert.ok(Math.abs(puff.x - 100) < 1e-6 && Math.abs(puff.y - (200 - FRONT.from)) < 1e-6, 'straight ahead');
  const heading = atmosphereUniforms.uPuffShapes.value[0].w;
  assert.ok(Math.abs(Math.cos(heading)) < 1e-6 && Math.sin(heading) > 0.999, 'towards the camera');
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

test('a wall drowns on its way, so each strike outshines what is left of the one before', () => {
  applyMusic({ ...valuesAt(song, 0, 1.05), index: 0 }, { fog: 1, motion: 1 }, false);
  const [speed, , fade] = atmosphereUniforms.uFront.value.toArray();
  assert.deepEqual([speed, fade], [FRONT.speed, FRONT.fade]);
  // What haze leaves of a wall. Nearer it covers more of the picture, up to three times as much, so a tenth
  // left is a third to the eye. Hungry Soil's kicks come in pairs 0.73 s apart.
  const left = (seconds: number) => 0.5 ** ((speed * seconds) / fade);
  assert.ok(left(0.73) < 0.12, `${left(0.73)} left when the next one strikes`);
  assert.ok(left(FRONT.from / speed) < 0.01, 'nothing to see of it where we are');
});

test('soft kicks are smaller than hard ones', () => {
  assert.ok(frontShape(76 / 127).reach < 0.7 * FRONT.from);
  assert.ok(frontShape(1).reach > frontShape(100 / 127).reach);
  assert.equal(frontShape(1).clear, FRONT.clear);
  assert.ok(frontShape(100 / 127).wall > frontShape(50 / 127).wall);
});

test('a snare is a gust from far ahead that blows at the camera', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(10, 5, 20);
  camera.lookAt(10, 5, -100);
  const gust = decode({ version: 2, seconds: 30, rate: 20, energy: '', swell: '', low: '', air: '', hits: [], quakes: [], kicks: [], snares: [[1, 1]] });
  applyMusic({ ...valuesAt(gust, 0, 1.05), index: 7 }, { fog: 1, motion: 1 }, false, camera);
  const [x, z, bx, bz] = atmosphereUniforms.uThrowFrom.value[0].toArray();
  assert.ok(Math.abs(x - 10) < 1e-6 && Math.abs(z - (20 - SWAY.from)) < 1e-6);
  assert.ok(Math.abs(bx) < 1e-6 && Math.abs(bz - 1) < 1e-6);
});

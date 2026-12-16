import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bake } from '../src/kit/bake.ts';

test('a compressed model keeps its size when its matrix is baked in', () => {
  // How optimize-model stores a 6 x 3 x 2 m box standing on the ground.
  const box = new THREE.BoxGeometry(2, 1, 2 / 3);
  const floats = box.attributes.position.array;
  const stored = new THREE.BufferAttribute(new Int16Array(floats.map((v) => Math.round(v * 32767))), 3, true);
  box.setAttribute('position', stored);
  const baked = bake(box, new THREE.Matrix4().makeScale(3, 3, 3).setPosition(0, 1.5, 0));
  baked.computeBoundingBox();
  const { min, max } = baked.boundingBox!;
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} should be ${b}`);
  near(max.x - min.x, 6);
  near(min.y, 0);
  near(max.y, 3);
  near(max.z - min.z, 2);
  assert.equal(box.attributes.position, stored, 'the loaded model itself is shared and stays as it was');
});

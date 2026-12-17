import * as THREE from 'three';

/**
 * A copy of a geometry with `matrix` applied to it.
 *
 * Optimized models store their points as small whole numbers that can only hold -1 to 1; the
 * model's own matrix scales them up to metres. Applying that matrix to those numbers directly
 * cuts everything off at 1, so they become ordinary floats first.
 */
export function bake(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geometry.clone();
  for (const name of ['position', 'normal', 'tangent']) {
    const from = g.getAttribute(name);
    if (!from) continue;
    const floats = new Float32Array(from.count * from.itemSize);
    for (let i = 0; i < from.count; i++) {
      for (let c = 0; c < from.itemSize; c++) floats[i * from.itemSize + c] = from.getComponent(i, c);
    }
    g.setAttribute(name, new THREE.BufferAttribute(floats, from.itemSize));
  }
  return g.applyMatrix4(matrix);
}

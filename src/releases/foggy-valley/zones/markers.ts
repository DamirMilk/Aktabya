// The shapes that stand at the graves, each on y = 0 with its face along z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm } from '../../../kit';

/** Pushes every point a little off its place, the same way for points that share one, so nothing comes apart. */
function worn(g: THREE.BufferGeometry, by: number, seed: number, scale = 5): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const off = (k: number) => fbm(x * scale + seed + k * 9, y * scale - k * 5, 2, z * scale + k) * by;
    pos.setXYZ(i, x + off(0), y + off(1), z + off(2));
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** How high a cross stands: a crow sits up there. */
export const CROSS = 1.5;

/** A hewn post, thinner to the top, which was cut at a slant. */
function post(tall: number, wide: number, deep: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(wide, tall, deep, 2, 10, 1).translate(0, tall / 2, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const up = pos.getY(i) / tall;
    const x = pos.getX(i);
    pos.setX(i, x * (1.12 - 0.26 * up));
    if (up > 0.999) pos.setY(i, tall + x * 0.35);
  }
  return worn(g, 0.035, tall * 7);
}

/** A wooden cross, its bar let into the front of the post. `broken`: the bar hangs from its last nail, one end gone. */
export function cross(broken = false): THREE.BufferGeometry {
  const bar = worn(new THREE.BoxGeometry(broken ? 0.62 : 0.84, 0.115, 0.07, 9, 1, 1), 0.035, broken ? 4 : 1);
  if (broken) bar.translate(0.08, 0, 0).rotateZ(-0.62);
  else bar.rotateZ(0.035);
  return mergeGeometries([post(CROSS, 0.125, 0.1), bar.translate(0, 1.13, 0.06)])!;
}

const THICK = 0.13;

/** A headstone cut from a slab: round, pointed between shoulders, or with its top broken off. */
export function headstone(kind: 'round' | 'pointed' | 'broken stone'): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const w = 0.31;
  s.moveTo(-w, 0);
  if (kind === 'round') {
    s.lineTo(-w * 1.04, 0.66);
    s.absarc(0, 0.66, w * 1.04, Math.PI, 0, true);
  } else if (kind === 'pointed') {
    s.lineTo(-w, 0.7);
    s.lineTo(-w * 0.72, 0.72);
    s.quadraticCurveTo(-w * 0.62, 0.95, 0, 1.08);
    s.quadraticCurveTo(w * 0.62, 0.95, w * 0.72, 0.72);
    s.lineTo(w, 0.7);
  } else {
    s.lineTo(-w, 0.62);
    s.lineTo(-w * 0.55, 0.66);
    s.lineTo(-w * 0.3, 0.53);
    s.lineTo(w * 0.15, 0.47);
    s.lineTo(w * 0.4, 0.33);
    s.lineTo(w, 0.29);
  }
  s.lineTo(w, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: THICK, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.022, bevelSegments: 1, curveSegments: 9 });
  return worn(g.translate(0, 0, -THICK / 2), 0.05, kind.length, 4);
}

/** A shovel left standing in the earth: a shaft with a crosspiece, and a blade. */
export function shovel(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.018, 0.021, 1.15, 6).translate(0, 0.86, 0);
  const grip = new THREE.CylinderGeometry(0.017, 0.017, 0.15, 6).rotateZ(Math.PI / 2).translate(0, 1.44, 0);
  const blade = new THREE.BoxGeometry(0.23, 0.32, 0.018).translate(0, 0.14, 0);
  return mergeGeometries([shaft, grip, blade])!;
}

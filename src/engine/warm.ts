import * as THREE from 'three';
import { journey } from './journey';

/**
 * The first time something with a new kind of material is drawn, the browser compiles its shader
 * and the picture stands still for 50 to 250 ms. This compiles it in the background first, and
 * keeps the object out of sight until that is done.
 */

const known = new WeakSet<THREE.Material>();

/** Worlds are drawn into textures, and the kind of target is part of what a shader is compiled for. */
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

/** Call every frame for a group whose content can appear late. */
export function warm(gl: THREE.WebGLRenderer, group: THREE.Object3D, index: number): void {
  const world = journey.worlds.get(index);
  if (!world) return;
  // At the entry screen and during a jump, everything has to be there at once; nobody sees it stall.
  const { entered, leaving } = journey.snapshot();
  const hurry = !entered || leaving !== null;
  group.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (!material || Array.isArray(material) || known.has(material)) return;
    known.add(material);
    if (hurry || !o.visible) return;
    o.visible = false;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    const ready = gl.compileAsync(o, world.camera, world.scene);
    gl.setRenderTarget(before);
    void ready.then(() => (o.visible = true));
  });
}

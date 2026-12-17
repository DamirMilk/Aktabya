import * as THREE from 'three';
import { journey } from './journey';

/**
 * The first time something new is drawn, the browser compiles its shader and uploads its textures,
 * and the picture stands still for 50 to 250 ms. This compiles in the background and uploads one
 * texture per frame, and keeps the object out of sight until both are done.
 */

const known = new WeakSet<THREE.Material>();
const uploaded = new WeakSet<THREE.Texture>();
const queue: THREE.Texture[] = [];
let lastFrame = -1;

/** Worlds are drawn into textures, and the kind of target is part of what a shader is compiled for. */
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

const texturesOf = (material: THREE.Material) =>
  Object.values(material).filter((v): v is THREE.Texture => v instanceof THREE.Texture && !uploaded.has(v));

/** One texture per frame, however many callers. */
function upload(gl: THREE.WebGLRenderer): void {
  const frame = gl.info.render.frame;
  if (frame === lastFrame || queue.length === 0) return;
  lastFrame = frame;
  const texture = queue.shift()!;
  if (!uploaded.has(texture)) {
    gl.initTexture(texture);
    uploaded.add(texture);
  }
}

/** Compiles for the kind of target worlds are drawn into, not for the screen. */
function compile(gl: THREE.WebGLRenderer, what: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene): Promise<unknown> {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  const done = gl.compileAsync(what, camera, scene);
  gl.setRenderTarget(before);
  return done;
}

/**
 * Call every frame or so for a world that is not on screen yet (a neighbour): its new materials
 * are compiled and its textures uploaded, so arriving there does not stall.
 */
export function prepare(gl: THREE.WebGLRenderer, index: number): void {
  const world = journey.worlds.get(index);
  if (!world) return;
  let fresh = false;
  world.scene.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (!material || Array.isArray(material) || known.has(material)) return;
    known.add(material);
    queue.push(...texturesOf(material));
    fresh = true;
  });
  if (fresh) void compile(gl, world.scene, world.camera, world.scene);
}

/** Uploads the next waiting texture. Call every frame. */
export const uploadNext = upload;

/** Call every frame for a group whose content can appear late. */
export function warm(gl: THREE.WebGLRenderer, group: THREE.Object3D, index: number): void {
  const world = journey.worlds.get(index);
  if (!world) return;
  upload(gl);

  // At the entry screen and during a jump, everything has to be there at once; nobody sees it stall.
  const { entered, leaving } = journey.snapshot();
  const hurry = !entered || leaving !== null;
  group.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (!material || Array.isArray(material) || known.has(material)) return;
    known.add(material);
    if (hurry || !o.visible) return;
    o.visible = false;
    const textures = texturesOf(material);
    queue.push(...textures);
    void compile(gl, o, world.camera, world.scene).then(function show() {
      if (!o.parent) return; // Gone with its zone.
      if (textures.every((t) => uploaded.has(t))) o.visible = true;
      else requestAnimationFrame(show);
    });
  });
}

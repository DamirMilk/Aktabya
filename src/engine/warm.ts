import * as THREE from 'three';
import { veilOf } from './atmosphere';
import { journey } from './journey';

/**
 * The first time something new is drawn, the browser compiles its shader and uploads its textures,
 * and the picture stands still for 50 to 250 ms. This compiles in the background and uploads one
 * texture per frame, and keeps the object out of sight until both are done. Then it comes out of the
 * fog over a moment instead of popping up, which is what a slow machine would otherwise show.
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

/** Materials being compiled and uploaded, and when they are done. */
const waiting = new WeakMap<THREE.Material, Promise<void>>();
/** How many materials are still being compiled and uploaded. */
let pending = 0;

/** What is still being compiled or uploaded, or '' when nothing is. `npm run snapshots` waits for ''. */
export const warming = () =>
  [pending && `${pending} materials compiling`, queue.length && `${queue.length} textures to upload`].filter(Boolean).join(', ');

/** Objects already looked at, so each is hidden at most once. */
const seen = new WeakSet<THREE.Object3D>();

const uploadedAll = (textures: THREE.Texture[]) =>
  new Promise<void>((resolve) => {
    const check = () => (textures.every((t) => uploaded.has(t)) ? resolve() : requestAnimationFrame(check));
    check();
  });

/** How long something new takes to come out of the fog, in ms. */
const EMERGE = 900;

function emerge(material: THREE.Material): void {
  const veil = veilOf(material);
  const start = performance.now();
  veil.value = 1;
  requestAnimationFrame(function step() {
    const t = Math.min((performance.now() - start) / EMERGE, 1);
    veil.value = 1 - t * t * (3 - 2 * t);
    if (t < 1) requestAnimationFrame(step);
  });
}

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
    if (!material || Array.isArray(material) || seen.has(o)) return;
    seen.add(o);
    let ready = waiting.get(material);
    if (!ready) {
      if (known.has(material)) return;
      known.add(material);
      if (hurry || !o.visible) return;
      const textures = texturesOf(material);
      queue.push(...textures);
      pending++;
      ready = compile(gl, o, world.camera, world.scene)
        .then(() => uploadedAll(textures))
        .then(() => {
          pending--;
          waiting.delete(material);
          // Ground takes over from its rough stand-in (TerrainSquare): out of the fog it would be white for a moment.
          if (!material.userData.steady) emerge(material);
        });
      waiting.set(material, ready);
    }
    // Everything sharing a material that is not ready yet waits for it, or its first draw would
    // compile on the spot and stall the picture.
    if (!o.visible) return;
    o.visible = false;
    void ready.then(() => {
      if (o.parent) o.visible = true; // Unless it went with its zone.
    });
  });
}

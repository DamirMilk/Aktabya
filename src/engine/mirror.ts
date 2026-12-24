import * as THREE from 'three';
import { atmosphereUniforms } from './atmosphere';

/**
 * What a lake mirrors: the world drawn once more, before the picture itself, from below the water
 * looking up, into a smaller picture. One a frame, for the nearest lake in view; other lakes at
 * that height use it too, the rest mirror only the sky.
 */

interface Lake {
  mesh: THREE.Mesh;
  level: number;
}
const lakes = new Set<Lake>();

/** Lets a lake be mirrored in. Returns how to take it out again. */
export function addLake(mesh: THREE.Mesh, level: number): () => void {
  const lake = { mesh, level };
  lakes.add(lake);
  return () => void lakes.delete(lake);
}

/** Its size against the picture's. The ripples blur it anyway. */
const SCALE = 0.35;
/** How much wider than the picture it looks, so ripples at the edges find something to mirror. */
const WIDER = 1.2;
/** Lakes further off than this mirror only the sky: the fog hides the rest. */
const FAR = 350;
/** Two lakes within this height of each other share a mirror, metres. */
export const SAME_LEVEL = 1.2;

const target = new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  magFilter: THREE.LinearFilter,
});
const mirrored = new THREE.PerspectiveCamera();
mirrored.matrixAutoUpdate = false;
const frustum = new THREE.Frustum();
const box = new THREE.Box3();
const matrix = new THREE.Matrix4();
const plane = new THREE.Plane();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
const at = new THREE.Vector3();
const ahead = new THREE.Vector3();
const up = new THREE.Vector3();

const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
const inside = (o: THREE.Object3D, scene: THREE.Scene) => {
  let top = o;
  while (top.parent) top = top.parent;
  return top === scene;
};

/** The nearest lake the camera sees from above. */
function nearest(scene: THREE.Scene, camera: THREE.PerspectiveCamera): Lake | undefined {
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let best: Lake | undefined;
  let least = FAR;
  for (const lake of lakes) {
    if (camera.position.y <= lake.level || !inside(lake.mesh, scene) || !shown(lake.mesh)) continue;
    const { geometry } = lake.mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.copy(geometry.boundingBox!).applyMatrix4(lake.mesh.matrixWorld);
    if (!frustum.intersectsBox(box)) continue;
    const away = box.distanceToPoint(camera.position);
    if (away < least) [best, least] = [lake, away];
  }
  return best;
}

/** Draws the mirror for this camera, if it sees a lake. Call before the world itself, with its light and fog set. */
export function drawMirror(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, size: THREE.Vector2): void {
  const u = atmosphereUniforms;
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  const lake = nearest(scene, camera);
  u.uMirrorLevel.value = lake ? lake.level : -1e5;
  if (!lake) return;
  const { level } = lake;

  // The camera under the water: as far below it as the real one is above, looking as far up.
  camera.getWorldDirection(ahead);
  up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  mirrored.position.set(camera.position.x, 2 * level - camera.position.y, camera.position.z);
  mirrored.up.set(up.x, -up.y, up.z);
  mirrored.lookAt(at.set(ahead.x, -ahead.y, ahead.z).add(mirrored.position));
  mirrored.updateMatrix();
  mirrored.matrixWorld.copy(mirrored.matrix);
  mirrored.matrixWorldInverse.copy(mirrored.matrixWorld).invert();
  mirrored.near = camera.near;
  mirrored.far = camera.far;
  mirrored.projectionMatrix.copy(camera.projectionMatrix);
  mirrored.projectionMatrix.elements[0] /= WIDER;
  mirrored.projectionMatrix.elements[5] /= WIDER;

  // Where a point of the world is in the mirror's picture, 0 to 1.
  u.uMirrorMatrix.value
    .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    .multiply(mirrored.projectionMatrix)
    .multiply(mirrored.matrixWorldInverse);

  // Nothing under the water: its surface becomes the camera's near plane (Lengyel, oblique near-plane clipping).
  plane.normal.set(0, 1, 0);
  plane.constant = -(level - 0.05);
  plane.applyMatrix4(mirrored.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = mirrored.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  p[2] = clip.x;
  p[6] = clip.y;
  p[10] = clip.z + 1;
  p[14] = clip.w;
  mirrored.projectionMatrixInverse.copy(mirrored.projectionMatrix).invert();

  const [width, height] = [Math.max(1, Math.round(size.x * SCALE)), Math.max(1, Math.round(size.y * SCALE))];
  target.setSize(width, height);
  // Pixels for every radian the mirrored light is turned.
  u.uMirrorPixels.value = (height * camera.projectionMatrix.elements[5]) / WIDER / 2;
  const hidden = [...lakes].filter(({ mesh }) => mesh.visible);
  for (const { mesh } of hidden) mesh.visible = false;
  const before = gl.getRenderTarget();
  u.uMirrored.value.set(level, 1);
  gl.setRenderTarget(target);
  gl.render(scene, mirrored);
  gl.setRenderTarget(before);
  u.uMirrored.value.set(level, 0);
  for (const { mesh } of hidden) mesh.visible = true;
  u.tMirror.value = target.texture;
}

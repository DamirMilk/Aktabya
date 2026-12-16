import * as THREE from 'three';
import { journey } from './journey';
import type { Vec3 } from './types';

/**
 * Finding camera positions by guessing numbers is miserable. In development, press F to fly
 * around freely, then K to copy the current view. Paste it as a song's `view`, or into the
 * `arrive` or `leave` list of release.ts.
 *
 * WASD move, Q/E down/up, Shift faster, drag to look, F back to the normal camera.
 */

const keys = new Set<string>();
const step = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

export const freeCamera = {
  active: false,
  apply(camera: THREE.PerspectiveCamera) {
    const speed = keys.has('ShiftLeft') ? 4 : 0.6;
    const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus));
    step.set(axis('KeyD', 'KeyA'), axis('KeyE', 'KeyQ'), axis('KeyS', 'KeyW')).multiplyScalar(speed);
    camera.position.add(step.applyQuaternion(camera.quaternion));
    camera.fov = 55;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  },
};

const round = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z].map((n) => Math.round(n * 10) / 10) as Vec3;

export function installFreeCamera(): () => void {
  const camera = () => journey.worlds.get(journey.route.active)?.camera;

  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(e.code);
    if (e.code === 'KeyF') {
      freeCamera.active = !freeCamera.active;
      document.documentElement.classList.toggle('free-camera', freeCamera.active);
      console.info(`[camera] free flight ${freeCamera.active ? 'on: WASD, Q/E, Shift, drag, K copies the view' : 'off'}`);
    }
    if (e.code === 'KeyK' && freeCamera.active) {
      const cam = camera();
      if (!cam) return;
      const ahead = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(50).add(cam.position);
      const view = `{ position: [${round(cam.position).join(', ')}], target: [${round(ahead).join(', ')}], fov: 55 }`;
      console.info(`[camera] ${view}`);
      void navigator.clipboard?.writeText(view);
    }
  };
  const up = (e: KeyboardEvent) => void keys.delete(e.code);
  const move = (e: PointerEvent) => {
    const cam = camera();
    if (!freeCamera.active || e.buttons !== 1 || !cam) return;
    euler.setFromQuaternion(cam.quaternion);
    euler.y += e.movementX * 0.003;
    euler.x = THREE.MathUtils.clamp(euler.x + e.movementY * 0.003, -1.5, 1.5);
    euler.z = 0;
    cam.quaternion.setFromEuler(euler);
  };

  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('pointermove', move);
  return () => {
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
    removeEventListener('pointermove', move);
  };
}

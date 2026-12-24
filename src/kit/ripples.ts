import * as THREE from 'three';
import { random } from './noise';

/** Points along one side of the ripple picture. A power of two. */
const SIZE = 512;
const WAVES = 90;

/**
 * Wind ripples as a picture that repeats without a seam: for every point the slope of the water along
 * the wind (x) and across it (y), and both squared (z, w). Seen from far, a pixel covers many ripples:
 * its slopes average out to nothing, but the average of the squares still says how rough the water is, and
 * so how wide it spreads the light. That is why far water shines instead of flickering or going flat.
 * Overall steepness 1. Most crests lie across the wind, as on a lake, a few lean aside.
 */
export function rippleSlopes(size = SIZE, seed = 5): Float32Array {
  const rand = random(seed);
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin((i / size) * 2 * Math.PI));
  const along = new Float32Array(size * size);
  const across = new Float32Array(size * size);
  for (let n = 0; n < WAVES; n++) {
    // Whole waves per side, or the picture would not repeat; from long to short, evenly by ratio.
    const waves = 4 * Math.pow(size / 22, (n + rand()) / WAVES);
    const lean = (rand() + rand() + rand() - 1.5) * 0.75;
    const kx = Math.max(1, Math.round(waves * Math.cos(lean)));
    const ky = Math.round(waves * Math.sin(lean));
    const long = Math.hypot(kx, ky);
    const steep = Math.pow(long, -0.12) * (0.5 + rand());
    const phase = Math.floor(rand() * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const s = sine[(kx * x + ky * y + size * size + phase) & (size - 1)] * steep;
        along[y * size + x] += (s * kx) / long;
        across[y * size + x] += (s * ky) / long;
      }
    }
  }
  let square = 0;
  for (let i = 0; i < along.length; i++) square += along[i] ** 2 + across[i] ** 2;
  const scale = 1 / Math.sqrt(square / along.length);
  const out = new Float32Array(size * size * 4);
  for (let i = 0; i < along.length; i++) {
    const a = along[i] * scale;
    const b = across[i] * scale;
    out.set([a, b, a * a, b * b], i * 4);
  }
  return out;
}

let made: THREE.DataTexture | undefined;

/** The one ripple picture all lakes share, made the first time one asks. */
export function rippleTexture(): THREE.DataTexture {
  if (made) return made;
  const data = Uint16Array.from(rippleSlopes(), (v) => THREE.DataUtils.toHalfFloat(v));
  made = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.magFilter = THREE.LinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 8;
  made.needsUpdate = true;
  return made;
}

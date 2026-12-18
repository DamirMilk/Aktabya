import * as THREE from 'three';
import { atmosphereFor } from '../engine/atmosphere';
import { random } from './noise';

/**
 * Vertex animation for a herd: the clips of a rigged animal baked by `npm run bake-vat` into a
 * texture (one row per frame, one texel per vertex), played in the vertex shader of an instanced
 * mesh. A skinned mesh cannot be instanced, and one draw call per animal is far over the frame
 * budget; this way every animal moves and the herd stays one draw call. Each animal has its own
 * clip, place in it and pace, chosen here on the CPU: four numbers per animal per frame.
 */

export interface VatMeta {
  vertices: number;
  rows: number;
  fps: number;
  clips: Record<string, { row: number; frames: number; seconds: number }>;
}

/** The baked positions as a texture the shader reads with texelFetch. */
export function vatTexture(bin: ArrayBuffer, meta: VatMeta): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint16Array(bin), meta.vertices, meta.rows, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The model's own material, its points taken from the texture: rows `aPlay.x` and `aPlay.y`
 * (fractions blend two frames), mixed by `aPlay.z` while one clip hands over to the next.
 * Normals stay the model's own: the light on a lowered head is a little off, which the fog hides.
 */
export function animated(material: THREE.Material, texture: THREE.DataTexture): THREE.Material {
  const m = material.clone();
  const uniforms = { uVat: { value: texture } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmosphereFor(m), uniforms);
    shader.vertexShader = `uniform highp sampler2D uVat;\nattribute float _vatindex;\nattribute vec4 aPlay;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        int vid = int(_vatindex + .5);
        int ra = int(aPlay.x), rb = int(aPlay.y);
        vec3 pa = mix(texelFetch(uVat, ivec2(vid, ra), 0).xyz, texelFetch(uVat, ivec2(vid, ra + 1), 0).xyz, fract(aPlay.x));
        vec3 pb = mix(texelFetch(uVat, ivec2(vid, rb), 0).xyz, texelFetch(uVat, ivec2(vid, rb + 1), 0).xyz, fract(aPlay.y));
        transformed = mix(pa, pb, aPlay.z);
      }
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'vat';
  return m;
}

/**
 * One stretch of a clip: from `start` to `end` seconds of it, at `pace`, maybe stopping a while
 * at `holdAt` (`holdFor` seconds) in whatever pose it is in, as a sheep stands chewing.
 */
interface Stretch {
  clip: string;
  t: number;
  end: number;
  pace: number;
  holdAt: number;
  holdFor: number;
  /** Seconds to hand over to the next stretch. */
  fade: number;
}

/**
 * What every animal is doing: one stretch of a clip after another, each clip picked at random by
 * `weights` (`{ graze: 3, idle: 1 }`), crossfaded. Every stretch starts and ends at random points of
 * its clip, at its own pace, and sometimes stops a while: played whole, start to end, at one pace,
 * a few clips read as a routine the whole herd rehearsed. Writes `play` for the shader.
 */
export class Choreography {
  readonly play: Float32Array;
  private now: Stretch[] = [];
  private next: (Stretch | null)[] = [];
  private mix: number[] = [];
  private rand: () => number;
  private names: string[];
  private total: number;
  private meta: VatMeta;
  private weights: Record<string, number>;

  constructor(count: number, meta: VatMeta, weights: Record<string, number>, seed = 1) {
    this.meta = meta;
    this.weights = weights;
    this.play = new Float32Array(count * 4);
    this.rand = random(seed);
    this.names = Object.keys(weights).filter((n) => meta.clips[n]);
    if (this.names.length === 0) throw new Error(`None of ${Object.keys(weights).join(', ')} is baked`);
    this.total = this.names.reduce((s, n) => s + weights[n], 0);
    for (let i = 0; i < count; i++) {
      this.now.push(this.stretch());
      this.next.push(null);
      this.mix.push(0);
    }
    this.write();
  }

  private pick(): string {
    let r = this.rand() * this.total;
    for (const n of this.names) if ((r -= this.weights[n]) < 0) return n;
    return this.names[this.names.length - 1];
  }

  private length(clip: string): number {
    return this.meta.clips[clip].seconds;
  }

  private stretch(): Stretch {
    const r = this.rand;
    const clip = this.pick();
    const length = this.length(clip);
    const fade = 0.5 + r() * 0.7;
    // At least a second of the clip beyond the hand-over, or all of a short one.
    const least = Math.min(length, fade + 1);
    const start = r() * (length - least);
    const end = start + least + r() * (length - start - least);
    const holds = r() < 0.45;
    return {
      clip,
      t: start,
      end,
      pace: 0.7 + r() * 0.6,
      holdAt: start + r() * Math.max(0, end - fade - start),
      holdFor: holds ? 1.5 + r() * 6 : 0,
      fade,
    };
  }

  /** The texture row of a moment in a clip, kept off its last row so the frame after it is still the clip's. */
  private row({ clip, t }: Stretch): number {
    const c = this.meta.clips[clip];
    const share = Math.min(Math.max(t / c.seconds, 0), 1);
    return c.row + Math.min(share * (c.frames - 1), c.frames - 1.001);
  }

  /** Moves a stretch on by `dt`, or keeps it where it holds. */
  private advance(s: Stretch, dt: number) {
    if (s.holdFor > 0 && s.t >= s.holdAt) s.holdFor -= dt;
    else s.t = Math.min(s.t + dt * s.pace, this.length(s.clip));
  }

  update(dt: number) {
    for (let i = 0; i < this.now.length; i++) {
      const now = this.now[i];
      const next = this.next[i];
      this.advance(now, dt);
      if (!next) {
        if (now.t >= now.end - now.fade) {
          this.next[i] = this.stretch();
          this.mix[i] = 0;
        }
      } else {
        this.advance(next, dt);
        this.mix[i] += dt / now.fade;
        if (this.mix[i] >= 1) {
          this.now[i] = next;
          this.next[i] = null;
          this.mix[i] = 0;
        }
      }
    }
    this.write();
  }

  private write() {
    for (let i = 0; i < this.now.length; i++) {
      const a = this.row(this.now[i]);
      const next = this.next[i];
      const f = this.mix[i];
      this.play[i * 4] = a;
      this.play[i * 4 + 1] = next ? this.row(next) : a;
      this.play[i * 4 + 2] = next ? f * f * (3 - 2 * f) : 0;
    }
  }
}

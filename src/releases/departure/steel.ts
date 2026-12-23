import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noiseGLSL } from '../../engine/atmosphere';
import { useShader } from '../../kit';
import { asPainted, edgeGLSL, unfilmedGLSL } from './paint';

/**
 * The deck's paint: steel in a few flat tones with brushed edges, ink in the seams and around things.
 * Everything inside the ship uses it, so it reads as one painted background. Set by two pictures
 * Gemini painted over the deck and Damir chose (2026-12-23).
 */

/** The light through the window, its colour and strength (`WindowLight` in Deck.tsx sets it): the whole hall answers it. */
export const uWindow = { value: new THREE.Color() };

export const steelGLSL = /* glsl */ `
uniform vec3 uWindow;
${noiseGLSL}
${unfilmedGLSL}
${edgeGLSL}
// Ink: a line where d is 0, w wide, never thinner than about a pixel (f: how much d changes over one).
float line(float d, float w, float f){ return 1. - smoothstep(max(w, f * .55) - f * .5, max(w, f * .55) + f * .5, abs(d)); }
// Long strokes of a wide, dry brush, along x. 0 to 1.
float brush(vec2 p){ return vnoise(vec3(p.x * .55, p.y * 3.4, 3.)) * .6 + vnoise(vec3(p.x * 1.7, p.y * 11., 9.)) * .4; }
// What the window gives the room: more of it when something bright is outside, in its colour.
float roomGlow(){ return smoothstep(0., .5, dot(uWindow, vec3(.3, .6, .1))); }
vec3 roomTint(){ return mix(vec3(.85, .95, 1.), uWindow / max(max(uWindow.r, max(uWindow.g, uWindow.b)), 1e-3), .16 * roomGlow()); }
vec3 inRoom(vec3 c){ return unfilmed(c * roomTint() * (.5 + .55 * roomGlow())); }
`;

const vertexShader = /* glsl */ `
  varying vec3 vWorld, vN;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/**
 * Painted steel. `pattern` is GLSL that may change `c` (the paint, linear), with `n`, `vWorld`, `vUv`
 * and `q` (metres on the surface: across and up) at hand; `ink` (0 to 1) darkens to the line colour.
 */
export function useSteel(color: string, pattern = '', side: THREE.Side = THREE.FrontSide) {
  return useShader(
    () => ({
      side,
      uniforms: { uWindow, uColor: { value: new THREE.Color(color) } },
      vertexShader,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld, vN;
        varying vec2 vUv;
        uniform vec3 uColor;
        ${steelGLSL}
        void main(){
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
          vec3 a = abs(n);
          vec2 q = a.z > max(a.x, a.y) ? vWorld.xy : a.x > a.y ? vWorld.zy : vWorld.xz;
          vec2 f = max(fwidth(q), vec2(1e-5));
          vec3 c = uColor;
          float ink = 0.;
          // Three flat tones: what looks up to the light, what stands across it, what is turned away.
          float lit = dot(n, normalize(vec3(-.4, .8, -.35))) + (brush(q * 1.3) - .5) * .16;
          float tone = mix(mix(.3, .62, edge(-.25, lit)), 1., edge(.42, lit));
          ${pattern}
          c *= tone * (.92 + .16 * brush(q));
          c = mix(c, vec3(.006, .007, .009), ink);
          gl_FragColor = vec4(inRoom(c), 1.);
        }`,
    }),
    [color, pattern, side],
  );
}

/** Tall panels with inked seams, a pale ledge low on the wall. For walls: `q` across and up. */
export const PANELS = /* glsl */ `
  float row = q.y < 3.6 ? -1. : floor((q.y - 4.3) / 8.5);
  float rowAt = q.y < 3.6 ? q.y : q.y - 4.3 - row * 8.5;
  float high = q.y < 3.6 ? 3.6 : 8.5;
  float wide = row < 0. ? 4.6 : 6.4 + 1.8 * hash13(vec3(row + 3., 1., 1.));
  float along = q.x + row * 2.3, cell = floor(along / wide), at = along - cell * wide;
  vec3 id = vec3(cell + 50., row + 3., 4.);
  float each = hash13(id);
  tone *= 1.05 + .6 * each;
  ink = max(ink, line(min(at, wide - at), .05, f.x));
  ink = max(ink, line(min(rowAt, high - rowAt), .05, f.y));
  // A plate set into it, and a few small slots.
  vec2 in_ = min(vec2(at, rowAt), vec2(wide - at, high - rowAt)) - .45;
  float plate = min(in_.x, in_.y);
  ink = max(ink, line(plate, .02, max(f.x, f.y)) * step(.35, hash13(id + 9.)) * .8);
  tone *= 1. + .16 * smoothstep(.0, .5, in_.y) * step(0., plate) * step(.5, each);
  vec2 slot = abs(vec2(at - wide * (.25 + .5 * hash13(id + 5.)), rowAt - high * .82)) - vec2(.5, .07);
  ink = max(ink, step(max(slot.x, slot.y), 0.) * step(.5, hash13(id + 7.)) * .7);
  if (q.y > 3.6 && q.y < 4.3) {
    // The ledge catches the light.
    c = mix(c, vec3(.2, .23, .23), .75);
    tone = mix(.95, 1.5, edge(4.02, q.y));
    ink = max(line(q.y - 3.62, .06, f.y), line(q.y - 4.28, .05, f.y));
  }
`;

/** The line around a thing: the same thing again, a little bigger and inside out. `width` as an angle (0.001 is about a pixel). */
export function useOutline(width = 0.0016) {
  return useShader(() => ({
    side: THREE.BackSide,
    uniforms: { uInk: { value: asPainted('#0b0c11') }, uWide: { value: width } },
    vertexShader: /* glsl */ `
      uniform float uWide;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        w.xyz += normalize(mat3(modelMatrix) * normal) * length(w.xyz - cameraPosition) * uWide;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main(){ gl_FragColor = vec4(uInk, 1.); }`,
  }), [width]);
}

/** A copy whose corners hold together when `useOutline` blows it up: a box's own corners would come apart. */
export function forOutline(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone());
  if (g.index) plain.setIndex(g.index.clone());
  const joined = mergeVertices(plain, 1e-3);
  joined.computeVertexNormals();
  return joined;
}

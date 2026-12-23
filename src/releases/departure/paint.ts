import * as THREE from 'three';

/**
 * Colours that come out on the screen as they were picked. The compositor bends everything through a
 * film curve; these undo it beforehand, so a painted tone stays the tone that was painted.
 */
export const unfilmedGLSL = /* glsl */ `
// The light that the compositor's film curve turns back into this colour.
vec3 unfilmed(vec3 c){
  c = min(c, vec3(.97));
  vec3 a = 2.51 - 2.43 * c, b = .03 - .59 * c;
  return (sqrt(b * b + .56 * a * c) - b) / (2. * a);
}
`;

/** The same for one colour, once: `asPainted('#b8a48e')` is a uniform's value that shows as #b8a48e. */
export function asPainted(hex: string): THREE.Color {
  const c = new THREE.Color(hex);
  const undo = (v: number) => {
    const x = Math.min(v, 0.97);
    const a = 2.51 - 2.43 * x;
    const b = 0.03 - 0.59 * x;
    return (Math.sqrt(b * b + 0.56 * a * x) - b) / (2 * a);
  };
  return c.setRGB(undo(c.r), undo(c.g), undo(c.b), THREE.LinearSRGBColorSpace);
}

/** A hard edge between two tones, one pixel soft: sharp up close, and far away, where a tone is smaller than a pixel, it blends instead of shimmering. */
export const edgeGLSL = /* glsl */ `
float edge(float at, float x){
  float w = clamp(fwidth(x), .002, .4);
  return smoothstep(at - w, at + w, x);
}
`;

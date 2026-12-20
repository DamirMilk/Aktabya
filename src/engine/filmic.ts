/**
 * The compositor's tone mapping, once as GLSL (Stage.tsx) and once in JavaScript (the hue test in
 * test/react.test.ts), side by side so they cannot drift apart. It works per channel, so a brightened
 * colour drifts in hue after it: amber towards yellow.
 */
export const filmicGLSL = /* glsl */ `vec3 filmic(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }`;

export const filmic = (x: number) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));

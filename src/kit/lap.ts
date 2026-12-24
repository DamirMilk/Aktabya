/**
 * Small waves that run into the shore and up it: how high the water stands, how much it slopes for every metre the
 * bed rises, and the foam the last one left. They come in sets and never along the whole shore at once.
 */
export const lapGLSL = /* glsl */ `
vec3 lap(vec2 p, float depth){
  float late = sin(p.x * .31 + p.y * .23) * 1.7 + sin(p.x * -.17 + p.y * .47 + 1.) * 1.3;
  float t = depth * 3.6 + uTime * 1.1 + late;
  float set = .6 + .4 * sin(uTime * .23 + p.x * .06 - p.y * .09);
  float near = smoothstep(1.7, .15, depth) * smoothstep(-.6, -.1, depth) * uWind.z * set;
  float since = fract(t / 6.2832 - .25);
  return vec3(.045 * near * sin(t), .16 * near * cos(t), near * smoothstep(1., .75, since) * exp(-since * 2.6) * smoothstep(.75, .2, depth));
}
`;

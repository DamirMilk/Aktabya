import * as THREE from 'three';
import type { Mood } from './mood';
import { ATTACK, KICK_SLOTS, SWAY_DAMPING, SWAY_HZ, SWAY_SECONDS, type MusicValues } from './music.ts';
import type { Reaction } from './types';

/**
 * The trick that makes a world feel like one place: fog takes its colour from the sky
 * behind it. A far hill fades into exactly the sky it stands in front of, sunlit side included.
 *
 * Three's own fog is one flat colour, so its shader chunks are replaced here, once, for every
 * built-in material. A GLTF model dropped into a scene gets the right haze without any setup.
 */

/** One shared set. Stage fills it just before it renders a world. */
export const atmosphereUniforms = {
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGround: { value: new THREE.Color() },
  uSunColor: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunGlow: { value: 1 },
  uSkyFalloff: { value: 3 },
  uFogDensity: { value: 0 },
  uFogFalloff: { value: 0.025 },
  uFogBase: { value: 0 },
  uFogDrift: { value: 0 },
  uStars: { value: 0 },
  uClouds: { value: 0 },
  uDisc: { value: 1 },
  uTime: { value: 0 },
  /** The song being heard, for the world it belongs to: energy, swell, low, air (0 to 1). Zero elsewhere. */
  uMusic: { value: new THREE.Vector4() },
  /** A hit's rise and fall, 0 to 1. */
  uHit: { value: 0 },
  /** The world's strengths (`Release.react`): fog, motion, unused, unused. 0 with reduced motion. */
  uReact: { value: new THREE.Vector4() },
  /**
   * The kicks, at the world's strengths: how far they push the trees (at the camera), the fog holes'
   * threshold in the noise (0: no holes), where the holes are, how much fog they take away.
   */
  uKick: { value: new THREE.Vector4() },
  /** The last KICK_SLOTS kicks, newest first: seconds since each (99 for none)... */
  uKickAges: { value: new Float32Array(KICK_SLOTS).fill(99) },
  /** ...their strength (at the world's motion strength)... */
  uKickStrengths: { value: new Float32Array(KICK_SLOTS) },
  /** ...their number in the song, so each rings in other places... */
  uKickIds: { value: new Float32Array(KICK_SLOTS) },
  /** ...and 1 for a kick, 0 for a cymbal (the trees answer only kicks). */
  uKickKinds: { value: new Float32Array(KICK_SLOTS) },
};

/**
 * The fog's holes (`haze`, punched by the kicks): the noise's size in the world (1 / metres), the share
 * of the fog they cover when fully open, how soft their edges are, and how much of the fog they take
 * away there at most: 80%, never all of it, even at full velocity. Both the share and the depth follow
 * how much the kicks have cleared (their velocity, in a straight line): a soft kick makes small, faint
 * holes, a hard one large, clear ones.
 */
export const HOLES = { scale: 1 / 40, cover: 0.25, soft: 0.1, depth: 0.8 };

/**
 * The hole noise's value above which 0%, 5%, ... 50% of the fog lies, sampled from the shader's own
 * noise (test/react.test.ts checks it). The holes' threshold comes from here, so the share of the fog
 * they clear follows how open they are, instead of jumping from nothing to a lot near fully open.
 */
export const HOLE_EDGES = [0.966, 0.725, 0.679, 0.646, 0.619, 0.596, 0.575, 0.555, 0.537, 0.518, 0.5];

/** The noise threshold that clears `share` (0 to 0.5) of the fog. */
export function holeEdge(share: number): number {
  const x = Math.min(Math.max(share, 0), 0.5) / 0.05;
  const i = Math.min(Math.floor(x), HOLE_EDGES.length - 2);
  return HOLE_EDGES[i] + (HOLE_EDGES[i + 1] - HOLE_EDGES[i]) * (x - i);
}

/**
 * The music uniforms alone, for vertex shaders that move things with the music (fragment shaders get
 * them with atmosphereGLSL; never include both in one shader stage).
 */
export const musicGLSL = /* glsl */ `
uniform vec4 uMusic, uReact, uKick;
uniform float uHit, uKickAges[${KICK_SLOTS}], uKickStrengths[${KICK_SLOTS}], uKickIds[${KICK_SLOTS}], uKickKinds[${KICK_SLOTS}];
`;

/**
 * For vertex shaders, after musicGLSL: how far the kicks throw a thing `delay` seconds after the
 * camera hears them. The same curve as `swing` in music.ts.
 */
export const kickSwayGLSL = /* glsl */ `
float kickSway(float delay){
  float push = 0.;
  for (int k = 0; k < ${KICK_SLOTS}; k++) {
    float age = uKickAges[k] - delay;
    if (age <= 0. || age >= ${SWAY_SECONDS.toFixed(2)}) continue;
    push += uKickKinds[k] * uKickStrengths[k] * min(1., age / ${ATTACK.toFixed(3)}) * exp(-${(SWAY_DAMPING * 2 * Math.PI * SWAY_HZ).toFixed(4)} * age)
      * cos(${(2 * Math.PI * SWAY_HZ * Math.sqrt(1 - SWAY_DAMPING * SWAY_DAMPING)).toFixed(4)} * age);
  }
  return push;
}
`;

export const noiseGLSL = /* glsl */ `
// One random value per whole-number cell. Integers, because float hashes round differently
// from one cell to the next on some GPUs, which shows up as hard edges in the noise.
float hash13(vec3 p){
  uvec3 q = uvec3(ivec3(floor(p))) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  n = (n ^ (n >> 15)) * 2246822519u;
  return float(n ^ (n >> 13)) / 4294967295.;
}
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(
    mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`;

/** Include this in your own shaders, then call skyColor(direction) or haze(color, worldPosition - cameraPosition). */
export const atmosphereGLSL = /* glsl */ `
uniform vec3 uZenith, uHorizon, uGround, uSunColor, uSunDir;
uniform float uSunGlow, uSkyFalloff, uFogDensity, uFogFalloff, uFogBase, uFogDrift, uTime;
${musicGLSL}
${noiseGLSL}
vec3 skyColor(vec3 d){
  vec3 far = d.y > 0. ? uZenith : uGround;
  vec3 c = mix(uHorizon, far, 1. - exp(-abs(d.y) * uSkyFalloff));
  float s = max(dot(d, uSunDir), 0.);
  return c + uSunColor * uSunGlow * (.22 * pow(s, 5.) + .55 * pow(s, 70.));
}
vec3 haze(vec3 color, vec3 ray){
  float dist = max(length(ray), 1e-3);
  vec3 d = ray / dist;
  // Fog that is dense at its base and thins with height, integrated along the ray.
  float k = d.y * uFogFalloff;
  float path = abs(k * dist) < 1e-3 ? dist : (1. - exp(-k * dist)) / k;
  float amount = uFogDensity * exp(-(cameraPosition.y - uFogBase) * uFogFalloff) * path;
  if (uFogDrift > 0.) {
    vec3 p = (cameraPosition + ray) * .013 + vec3(uTime * .035, 0., uTime * .02);
    float bank = vnoise(p) * .65 + vnoise(p * 2.7) * .35;
    amount *= mix(1., .25 + 3. * bank * bank, uFogDrift);
  }
  // Holes punched by every kick, closing again: the noise's peaks, as large as they are open (uKick.y
  // is the threshold that clears as much fog as they are open, see holeEdge).
  if (uKick.y > 0.) {
    vec3 q = (cameraPosition + ray) * ${HOLES.scale.toFixed(5)} + uKick.z * vec3(7.31, 3.17, 5.13) + vec3(uTime * .02, 0., uTime * .012);
    float n = vnoise(q) * .65 + vnoise(q * 2.3 + 11.) * .35;
    amount *= 1. - uKick.w * smoothstep(uKick.y - ${(HOLES.soft / 2).toFixed(3)}, uKick.y + ${(HOLES.soft / 2).toFixed(3)}, n);
  }
  return mix(color, skyColor(normalize(vec3(d.x, max(d.y, 0.), d.z))), 1. - exp(-amount));
}
`;

let installed = false;

export function installAtmosphere(): void {
  if (installed) return;
  installed = true;

  // Through view space, so it also covers instanced and skinned meshes.
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
    varying vec3 vFogRay;
  #endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
    vFogRay = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;
  #endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    varying vec3 vFogRay;
    uniform float uObjectVeil;
    ${atmosphereGLSL}
  #endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    gl_FragColor.rgb = haze(gl_FragColor.rgb, vFogRay);
    if (uObjectVeil > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(normalize(vec3(vFogRay.x, max(vFogRay.y, 0.), vFogRay.z))), uObjectVeil);
  #endif`;

  // Every material compiles with the shared uniforms. If you write your own
  // onBeforeCompile, start it with Object.assign(shader.uniforms, atmosphereFor(material)).
  THREE.Material.prototype.onBeforeCompile = function (this: THREE.Material, shader) {
    Object.assign(shader.uniforms, atmosphereFor(this));
  };
}

/**
 * How far one material is still hidden in the fog, 0 to 1. `warm` sets it to 1 when something new
 * is ready and lets it fall to 0, so the object comes out of the mist instead of popping up.
 * One per material: a uniform left out of a shader reads 0, which is the safe default.
 */
export const veilOf = (material: THREE.Material): { value: number } => (material.userData.veil ??= { value: 0 });

/** The uniforms a material's shader needs for fog: the shared ones and its own veil. */
export const atmosphereFor = (material: THREE.Material) => ({ ...atmosphereUniforms, uObjectVeil: veilOf(material) });

export function applyAtmosphere(m: Mood, time: number): void {
  const u = atmosphereUniforms;
  u.uZenith.value.fromArray(m.zenith);
  u.uHorizon.value.fromArray(m.horizon);
  u.uGround.value.fromArray(m.ground);
  u.uSkyFalloff.value = m.falloff;
  u.uStars.value = m.stars;
  u.uClouds.value = m.clouds;
  u.uSunColor.value.fromArray(m.sunColor);
  u.uSunDir.value.fromArray(m.sunDirection);
  u.uSunGlow.value = m.glow;
  u.uDisc.value = m.disc;
  u.uFogDensity.value = m.density;
  u.uFogFalloff.value = 1 / m.height;
  u.uFogBase.value = m.base;
  u.uFogDrift.value = m.drift;
  u.uTime.value = time;
}

/**
 * The music for the world about to be drawn: what it hears (SILENT unless the song is its own) at its
 * own strengths. A world without `react` gets nothing. `still` (reduced motion) turns off movement.
 */
export function applyMusic(music: MusicValues, react: Reaction | undefined, still: boolean): void {
  const u = atmosphereUniforms;
  const fog = react && !still ? (react.fog ?? 0) : 0;
  const motion = react && !still ? (react.motion ?? 0) : 0;
  u.uMusic.value.set(music.energy, music.swell, music.low, music.air).multiplyScalar(react ? 1 : 0);
  u.uHit.value = music.hit * motion;
  u.uReact.value.set(fog, motion, 0, 0);
  const open = music.fog * fog;
  u.uKick.value.set(music.sway * motion, open > 0.005 ? holeEdge(open * HOLES.cover) : 0, music.fogSeed, HOLES.depth * Math.min(1, open));
  for (let k = 0; k < KICK_SLOTS; k++) {
    const kick = music.kicks[k];
    u.uKickAges.value[k] = kick && motion ? kick.age : 99;
    u.uKickStrengths.value[k] = kick ? kick.strength * motion : 0;
    u.uKickIds.value[k] = kick ? kick.id : 0;
    u.uKickKinds.value[k] = kick?.kick ? 1 : 0;
  }
}

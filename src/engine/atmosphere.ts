import * as THREE from 'three';
import type { Mood } from './mood';
import { ATTACK, KICK_SLOTS, PUFFS, SWAY_DAMPING, SWAY_HZ, SWAY_SECONDS, type MusicValues } from './music.ts';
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
  /** The kicks, at the world's strengths: how far they push the trees (at the camera), unused, unused, unused. */
  uKick: { value: new THREE.Vector4() },
  /** The puffs in the fog: where each started (x, z), seconds since, strength (0: none). */
  uPuffs: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4()) },
  /** ...how far each reaches (metres), over how many seconds the fog flows back, how much it thins the middle. */
  uPuffShapes: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4(1, 1, 0, 0)) },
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
 * The puffs a kick sets off in the fog (`haze`): it is pushed out from a point in front of the camera,
 * fast at first, then slowing, the middle thinned and the fog bunched into a ring that travels outward,
 * the drifting banks sliding away; then it flows back over the kick's settling time.
 * `radius` is how far the push reaches (metres) and `thin` how much of the fog the middle loses, each
 * from the softest to the hardest strike; both grow with the velocity to the power `steep`, so soft
 * strikes stay small and only the hardest clear a very large part of the valley (80% at most).
 * `ring` is how much denser the pushed fog gets, `push` how far the banks slide (a share of the reach),
 * `distance` how far in front of the camera a puff starts (metres) and `spread` how far to either side.
 */
export const PUFF = { radius: [12, 150], thin: [0.5, 0.8], steep: 4, ring: 0.8, push: 1, distance: [50, 110], spread: 70 };

/** A strike's reach and how much it thins the fog, by its strength (velocity, 0 to 1). */
export function puffShape(strength: number): { radius: number; thin: number } {
  const k = Math.min(1, Math.max(0, strength)) ** PUFF.steep;
  return { radius: PUFF.radius[0] + (PUFF.radius[1] - PUFF.radius[0]) * k, thin: PUFF.thin[0] + (PUFF.thin[1] - PUFF.thin[0]) * k };
}

/**
 * The music uniforms alone, for vertex shaders that move things with the music (fragment shaders get
 * them with atmosphereGLSL; never include both in one shader stage).
 */
export const musicGLSL = /* glsl */ `
uniform vec4 uMusic, uReact, uKick, uPuffs[${PUFFS}], uPuffShapes[${PUFFS}];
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
  vec3 end = cameraPosition + ray;
  // Puffs: a kick pushes the fog out from a point, fast, then slowing; the middle thins, the pushed fog
  // bunches into a ring that travels outward and the banks slide away; then it all flows back.
  float thin = 0., bunched = 0.;
  vec2 pushed = vec2(0.);
  for (int k = 0; k < ${PUFFS}; k++) {
    vec4 puff = uPuffs[k];
    if (puff.w <= 0.) continue;
    vec2 off = end.xz - puff.xy;
    float r = length(off);
    float reach = uPuffShapes[k].x;
    float front = reach * (1. - exp(-puff.z / .25));
    float left = puff.w * (1. - smoothstep(0., uPuffShapes[k].y, puff.z));
    float width = reach * .25 + 3.;
    float ring = exp(-(r - front) * (r - front) / (width * width));
    thin += left * uPuffShapes[k].z * (1. - smoothstep(front * .5, front, r));
    bunched += left * ring;
    pushed += (r > .01 ? off / r : vec2(0.)) * left * front * ${PUFF.push.toFixed(2)} * ring;
  }
  if (uFogDrift > 0.) {
    vec3 p = (end - vec3(pushed.x, 0., pushed.y)) * .013 + vec3(uTime * .035, 0., uTime * .02);
    float bank = vnoise(p) * .65 + vnoise(p * 2.7) * .35;
    amount *= mix(1., .25 + 3. * bank * bank, uFogDrift);
  }
  amount *= (1. - min(thin, ${PUFF.thin[1].toFixed(2)})) * (1. + ${PUFF.ring.toFixed(3)} * min(bunched, 1.5));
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

/** Where each puff started, by the song and kick it belongs to: fixed in the world once it starts. */
const puffCentres = new Map<string, [number, number]>();
const ahead = new THREE.Vector3();

/** A new puff's place: in front of the camera, a little to either side, the same for the same kick. */
function puffCentre(key: string, id: number, camera: THREE.Camera | undefined): [number, number] {
  let centre = puffCentres.get(key);
  if (centre) return centre;
  const a = Math.abs(Math.sin(id * 12.9898) * 43758.5453) % 1;
  const b = Math.abs(Math.sin(id * 78.233) * 24634.6345) % 1;
  if (camera) {
    camera.getWorldDirection(ahead);
    ahead.y = 0;
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
    ahead.normalize();
    const far = PUFF.distance[0] + (PUFF.distance[1] - PUFF.distance[0]) * a;
    const side = (b - 0.5) * PUFF.spread;
    centre = [camera.position.x + ahead.x * far - ahead.z * side, camera.position.z + ahead.z * far + ahead.x * side];
  } else centre = [0, 0];
  if (puffCentres.size > 64) puffCentres.clear();
  puffCentres.set(key, centre);
  return centre;
}

/**
 * The music for the world about to be drawn: what it hears (SILENT unless the song is its own) at its
 * own strengths. A world without `react` gets nothing. `still` (reduced motion) turns off movement.
 * `camera` places new puffs in the fog in front of it.
 */
export function applyMusic(music: MusicValues, react: Reaction | undefined, still: boolean, camera?: THREE.Camera): void {
  const u = atmosphereUniforms;
  const fog = react && !still ? (react.fog ?? 0) : 0;
  const motion = react && !still ? (react.motion ?? 0) : 0;
  u.uMusic.value.set(music.energy, music.swell, music.low, music.air).multiplyScalar(react ? 1 : 0);
  u.uHit.value = music.hit * motion;
  u.uReact.value.set(fog, motion, 0, 0);
  u.uKick.value.set(music.sway * motion, 0, 0, 0);
  for (let k = 0; k < PUFFS; k++) {
    const puff = fog ? music.puffs[k] : undefined;
    if (!puff) {
      u.uPuffs.value[k].set(0, 0, 0, 0);
      continue;
    }
    const [x, z] = puffCentre(`${music.index}:${puff.id}`, puff.id, camera);
    u.uPuffs.value[k].set(x, z, puff.age, puff.strength * fog);
    const shape = puffShape(puff.strength);
    u.uPuffShapes.value[k].set(shape.radius, puff.settle, shape.thin, 0);
  }
  for (let k = 0; k < KICK_SLOTS; k++) {
    const kick = music.kicks[k];
    u.uKickAges.value[k] = kick && motion ? kick.age : 99;
    u.uKickStrengths.value[k] = kick ? kick.strength * motion : 0;
    u.uKickIds.value[k] = kick ? kick.id : 0;
    u.uKickKinds.value[k] = kick?.kick ? 1 : 0;
  }
}

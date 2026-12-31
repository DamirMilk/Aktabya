import * as THREE from 'three';
import type { Mood } from './mood';
import { BLAST, BLAST_SLOTS, FRONT, frontShape, liftAt, LIFTS, placeOf, PUFFS, startAt, SURGE, SURGE_SLOTS, surgeHeight, surgeWidth, SCARE, SCARE_SLOTS, SWAY, swingRates, THROW_SLOTS, WOBBLE, type MusicValues, type Reach, type Stroke } from './music.ts';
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
  /** While the mirror of a lake is drawn (mirror.ts): the water's height, 1. Otherwise the second is 0. */
  uMirrored: { value: new THREE.Vector2(0, 0) },
  /** That picture, for the lakes: the height of the water it is for, where a point of the world is in it, its pixels a radian. */
  tMirror: { value: null as THREE.Texture | null },
  uMirrorLevel: { value: -1e5 },
  uMirrorMatrix: { value: new THREE.Matrix4() },
  uMirrorPixels: { value: 1 },
  /** The song being heard, for the world it belongs to: energy, swell, low, air (0 to 1). Zero elsewhere. */
  uMusic: { value: new THREE.Vector4() },
  /** A hit's rise and fall, 0 to 1. */
  uHit: { value: 0 },
  /** The world's strengths (`Release.react`): fog, motion, unused, unused. 0 with reduced motion. */
  uReact: { value: new THREE.Vector4() },
  /** The walls of fog coming at us: where each started (x, z), seconds since, how dense (0: none). */
  uPuffs: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4()) },
  /** ...how far each comes (metres), over how many seconds the fog flows back, how clear it is behind, its heading (radians). */
  uPuffShapes: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4(1, 1, 0, 0)) },
  /** ...and how many metres each comes until half of it has drowned. */
  uPuffFades: { value: new Float32Array(PUFFS).fill(1) },
  /** How the walls move (`FRONT` in music.ts): metres a second, metres thick, unused, unused. */
  uFront: { value: new THREE.Vector4(1, 1, 0, 0) },
  /** The kicks that clear the fog from above, newest first: how high it is still foggy (metres), how much of what is above that is gone (0: none). */
  uLifts: { value: Array.from({ length: LIFTS }, () => new THREE.Vector2()) },
  /** The gusts through the trees: where each started (x, z), the way it blows (x, z)... */
  uThrowFrom: { value: Array.from({ length: THROW_SLOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
  /** ...how fast, metres a second. */
  uGust: { value: 1 },
  /** The last strokes that throw the trees, newest first: seconds since each (99 for none)... */
  uThrowAges: { value: new Float32Array(THROW_SLOTS).fill(99) },
  /** ...their strength (at the world's motion strength)... */
  uThrowStrengths: { value: new Float32Array(THROW_SLOTS) },
  /** ...their number in the song, so each drifts another way... */
  uThrowIds: { value: new Float32Array(THROW_SLOTS) },
  /** ...and their MIDI notes' lengths, seconds. */
  uThrowLengths: { value: new Float32Array(THROW_SLOTS) },
  /** The waves the ride sends over the water: the point each spreads from (x, z), how far its crest is from there, its height (0: none). */
  uSurges: { value: Array.from({ length: SURGE_SLOTS }, () => new THREE.Vector4()) },
  /** ...and their widths, metres. */
  uSurgeWidths: { value: new Float32Array(SURGE_SLOTS).fill(1) },
  /** The last crashes that scared the birds: seconds since (99 for none), strength, number, seconds until they are back. */
  uScares: { value: Array.from({ length: SCARE_SLOTS }, () => new THREE.Vector4(99, 0, 0, 1)) },
  /** The last crashes' blows on the birds: seconds since (99 for none), strength, number, unused. */
  uBlasts: { value: Array.from({ length: BLAST_SLOTS }, () => new THREE.Vector4(99, 0, 0, 0)) },
  /** How the trees answer (`SWAY` in music.ts): decay, turn (radians a second), attack, hold. */
  uSwing: { value: new THREE.Vector4() },
  /** Lean while held, bend, curve, chaos. */
  uBend: { value: new THREE.Vector4() },
};

/**
 * The music uniforms alone, for vertex shaders that move things with the music (fragment shaders get
 * them with atmosphereGLSL; never include both in one shader stage).
 */
export const musicGLSL = /* glsl */ `
uniform vec4 uMusic, uReact, uSurges[${SURGE_SLOTS}], uPuffs[${PUFFS}], uPuffShapes[${PUFFS}];
uniform float uHit, uSurgeWidths[${SURGE_SLOTS}], uThrowAges[${THROW_SLOTS}], uThrowStrengths[${THROW_SLOTS}], uThrowIds[${THROW_SLOTS}], uThrowLengths[${THROW_SLOTS}];
uniform vec4 uSwing, uBend, uFront, uThrowFrom[${THROW_SLOTS}];
uniform float uGust, uPuffFades[${PUFFS}];
uniform vec2 uLifts[${LIFTS}];
`;

/**
 * The waves the ride sends over the water, for both stages (after musicGLSL or atmosphereGLSL): the
 * height at `p` (x, z), then its slope along x and z. A long crest, a little uneven along its length,
 * steep in front, with one small crest behind it.
 */
export const surgeGLSL = /* glsl */ `
vec3 surge(vec2 p){
  vec3 sum = vec3(0.);
  for (int k = 0; k < ${SURGE_SLOTS}; k++) {
    vec4 wave = uSurges[k];
    if (wave.w <= 0.) continue;
    float width = uSurgeWidths[k];
    vec2 d = p - wave.xy;
    float r = length(d) + 1e-3;
    float uneven = sin(p.x * .043 + p.y * .021 + wave.x) + .6 * sin(p.x * -.027 + p.y * .067 + wave.y);
    float x = (wave.z - r) / width + uneven * .2;
    if (x < -1. || x > 2.5) continue;
    float narrow = x < 0. ? 7. : 1.5;
    float veil = exp(-narrow * x * x);
    float turn = 6.2832 * x;
    float height = wave.w * (1. + .25 * uneven);
    sum += height * vec3(cos(turn) * veil, d / r / width * (6.2832 * sin(turn) + 2. * narrow * x * cos(turn)) * veil);
  }
  return sum;
}
`;

/** The same height as `surge` in the shader, for what floats: keep the two alike. */
export function surgeAt(x: number, z: number): number {
  let sum = 0;
  atmosphereUniforms.uSurges.value.forEach((wave, k) => {
    if (wave.w <= 0) return;
    const uneven = Math.sin(x * 0.043 + z * 0.021 + wave.x) + 0.6 * Math.sin(x * -0.027 + z * 0.067 + wave.y);
    const a = (wave.z - Math.hypot(x - wave.x, z - wave.y)) / atmosphereUniforms.uSurgeWidths.value[k] + uneven * 0.2;
    if (a < -1 || a > 2.5) return;
    sum += wave.w * (1 + 0.25 * uneven) * Math.cos(Math.PI * 2 * a) * Math.exp(-(a < 0 ? 7 : 1.5) * a * a);
  });
  return sum;
}

/** For water, after atmosphereGLSL: the sky mirrored by a rough surface, the glow around the sun spread as wide as it spreads it. */
export const roughSkyGLSL = /* glsl */ `
vec3 roughSky(vec3 d, float rough){
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-max(d.y, 0.) * uSkyFalloff));
  float s = max(dot(d, uSunDir), 1e-4);
  float tight = 1. / (1. / 70. + 4. * rough);
  return c + uSunColor * uSunGlow * (.22 * pow(s, 5.) + .55 * tight / 70. * pow(s, tight));
}
// How much rough water mirrors, against letting light through.
float roughFresnel(float cosine, float spread){
  return .02 + .98 * pow(1. - clamp(cosine, 0., 1.), 5. * exp(-2.69 * spread)) / (1. + 22.7 * pow(spread, 1.5));
}
`;

/**
 * For vertex shaders, after musicGLSL: how far (x, z) the song bends a tree `height` metres tall that stands
 * at `root`, with two random numbers of its own. Each stroke is a gust that starts somewhere in front of the
 * camera and comes at us: a tree is hit when it gets there and bends the way it blows, along the same curve
 * as `swing` in music.ts, and sideways, which starts from nothing and is another for every stroke.
 */
export const treeSwayGLSL = /* glsl */ `
vec3 treeOwn(float height, vec2 own){
  float chaos = uBend.w;
  return vec3(1. + (sqrt(12. / clamp(height, 6., 24.)) * (.5 + own.x) - 1.) * chaos, 1. + (own.y - .5) * 1.2 * chaos,
    (fract(own.x * 7.31 + own.y * 3.17) - .5) * .7 * chaos);
}
vec2 treeSway(vec2 root, float height, vec2 own){
  vec3 tree = treeOwn(height, own);
  float turn = uSwing.y * tree.x, decay = uSwing.x * tree.y;
  vec2 push = vec2(0.);
  for (int k = 0; k < ${THROW_SLOTS}; k++) {
    if (uThrowAges[k] > 90. || uThrowStrengths[k] <= 0.) continue;
    vec2 d = root - uThrowFrom[k].xy, blow = uThrowFrom[k].zw;
    float across = dot(d, vec2(-blow.y, blow.x));
    float age = uThrowAges[k] - max(dot(d, blow) + across * across / 640., 0.) / uGust - own.x * .015;
    if (age <= 0.) continue;
    // It fans out as it comes, and every tree gives way a little differently: one that bends straight at
    // the camera hardly seems to move.
    float off = atan(across / 38.) * .9 + (own.y - .5) * 1.1 * uBend.w;
    blow = blow * cos(off) + vec2(-blow.y, blow.x) * sin(off);
    float held = uThrowLengths[k] * uSwing.w;
    float hard = pow(uThrowStrengths[k], uBend.z);
    float struck = exp(-decay * age) * cos(turn * age);
    float free = max(age - held, 0.);
    float die = exp(-decay * free);
    float along = hard * (min(1., age / uSwing.z) * mix(struck, die * cos(turn * free), uBend.x) + tree.z * die * sin(turn * ${WOBBLE.toFixed(2)} * free));
    float aside = fract(sin(uThrowIds[k] * 12.9898 + own.x * 78.233 + own.y * 37.719) * 43758.5453) * 2. - 1.;
    push += blow * along + vec2(-blow.y, blow.x) * hard * aside * uBend.w * die * sin(turn * .8 * free);
  }
  return push;
}
`;

/**
 * For vertex shaders: where a scared bird is, against its place in the flock, `ahead` seconds from now.
 * Each crash sends every bird its own way, outward and up: off within a few hundredths of a second, slowing
 * down, then drifting back. `own` are two random numbers of its own. `panic` is how hard it beats its wings
 * (0 to 1) and `beats` the extra wing beats so far (radians, whole beats in the end, so the wings never jump).
 */
export const scareGLSL = /* glsl */ `
uniform vec4 uScares[${SCARE_SLOTS}], uBlasts[${BLAST_SLOTS}];
float scareRandom(float id, vec2 own, float n){ return fract(sin(id * 12.9898 + own.x * 78.233 + own.y * 37.719 + n * 4.1414) * 43758.5453); }
vec3 scared(float ahead, vec2 own, out float panic, out float beats){
  vec3 away = vec3(0.);
  panic = 0.; beats = 0.;
  for (int k = 0; k < ${SCARE_SLOTS}; k++) {
    vec4 s = uScares[k];
    if (s.x > 90.) continue;
    float age = s.x + ahead;
    float angle = scareRandom(s.z, own, 0.) * 6.2832;
    float off = (1. - (1. + age / .2) * exp(-age / .2)) * (1. - smoothstep(.3 * s.w, s.w, age));
    away += s.y * ${SCARE.reach.toFixed(1)} * (.6 + .8 * scareRandom(s.z, own, 1.)) * off * vec3(cos(angle), .1 + .4 * scareRandom(s.z, own, 2.), sin(angle));
    panic += s.y * exp(-age / 1.5);
    beats += 25.13274 * (1. - exp(-age / 1.2));
  }
  panic = min(panic * 1.5, 1.);
  return away / (1. + length(away) / 70.);
}
// How far the crashes have blown a bird at from its course right now: away from the listener, like the
// trees, at once, and then it works its way back. It does not turn into it: it is shoved, not flying there.
// scatter: 1 to be thrown any way at all instead, each bird its own.
// spin: how far it is thrown over (roll, pitch, yaw, radians); jolt: how much its wings are, 0 to 1.
vec3 blown(vec3 at, vec2 own, float scatter, out vec3 spin, out float jolt){
  spin = vec3(0.); jolt = 0.;
  vec3 shove = vec3(0.);
  if (uBlasts[0].x > 90.) return shove;
  vec3 d = at - cameraPosition;
  d.y = 0.;
  float dist = max(length(d), 1.);
  vec3 ahead = -vec3(viewMatrix[0][2], 0., viewMatrix[2][2]);
  ahead = length(ahead) > 1e-4 ? normalize(ahead) : vec3(0., 0., -1.);
  vec3 away = normalize((d - ahead * dot(d, ahead)) / dist + ahead * .3);
  for (int k = 0; k < ${BLAST_SLOTS}; k++) {
    vec4 s = uBlasts[k];
    if (s.x > 90.) continue;
    float age = s.x;
    vec3 r = vec3(scareRandom(s.z, own, 5.), scareRandom(s.z, own, 6.), scareRandom(s.z, own, 7.));
    float out1 = (1. - (1. + age / .04) * exp(-age / .04)) * exp(-age * age / 1.2);
    shove += s.y * ${BLAST.reach.toFixed(1)} * (.6 + .8 * r.x) / (1. + dist / 90.) * out1 * (mix(away, vec3(sin(r.y * 6.2832), 0., cos(r.y * 6.2832)), scatter) + vec3(r.y - .5, .2 + .6 * r.z, r.x - .5) * (1. - scatter * vec3(1., 0., 1.)));
    vec3 over = vec3((r.x > .5 ? 1. : -1.) * (1.8 + 1.4 * r.y), (r.z - .5) * 3., (r.y - .5) * 2.4);
    spin += s.y * exp(-age / .55) * over * sin(age * vec3(8., 7., 6.));
    jolt = max(jolt, s.y * (1. - exp(-age / .02)) * exp(-age / .3));
  }
  return shove;
}
vec3 thrown(vec3 p, vec3 spin){
  vec3 c = cos(spin), s = sin(spin);
  p.xy = vec2(p.x * c.x - p.y * s.x, p.x * s.x + p.y * c.x);
  p.yz = vec2(p.y * c.y - p.z * s.y, p.y * s.y + p.z * c.y);
  p.xz = vec2(p.x * c.z + p.z * s.z, p.z * c.z - p.x * s.z);
  return p;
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
uniform vec2 uMirrored;
${musicGLSL}
${noiseGLSL}
vec3 skyColor(vec3 d){
  vec3 far = d.y > 0. ? uZenith : uGround;
  vec3 c = mix(uHorizon, far, 1. - exp(-abs(d.y) * uSkyFalloff));
  float s = max(dot(d, uSunDir), 0.);
  return c + uSunColor * uSunGlow * (.22 * pow(s, 5.) + .55 * pow(s, 70.));
}
vec3 haze(vec3 color, vec3 ray){
  vec3 eye = cameraPosition;
  // Taken first: at the water line nothing is left of the ray, and a direction of nothing spoils the picture.
  vec3 d = ray / max(length(ray), 1e-3);
  if (uMirrored.y > 0.) {
    // Mirrored in water: only the fog from the water on. The way to the water gets its fog with the water.
    float under = clamp((uMirrored.x - eye.y) / max(ray.y, 1e-3), 0., 1.);
    eye += ray * under;
    ray *= 1. - under;
  }
  float dist = max(length(ray), 1e-3);
  // Fog that is dense at its base and thins with height, integrated along the ray.
  float k = d.y * uFogFalloff;
  float path = abs(k * dist) < 1e-3 ? dist : (1. - exp(-k * dist)) / k;
  // Cleared from above: what is over the falling ceiling is gone, what is under it is still there. The
  // ceiling is soft, a fifth of the fog's height each way, or it is a line across the picture at eye level.
  if (uLifts[0].y > 0.) {
    float soft = .2 / uFogFalloff, tall = max(abs(ray.y), .1), rest = exp(-tall * uFogFalloff);
    for (int j = 0; j < ${LIFTS}; j++) {
      if (uLifts[j].y <= 0.) break;
      // Two heights over the ray's lowest point; between them the thinning of the fog, averaged.
      vec2 h = uLifts[j].x - eye.y - min(ray.y, 0.) + vec2(soft, -soft);
      vec2 q = min(h, 0.) + (1. - exp(-clamp(h, 0., tall) * uFogFalloff)) / uFogFalloff + rest * max(h - tall, 0.);
      float under = (1. - (q.x - q.y) / (2. * soft)) / (1. - rest);
      path *= 1. - uLifts[j].y * (1. - clamp(under, 0., 1.));
    }
  }
  float amount = uFogDensity * exp(-(eye.y - uFogBase) * uFogFalloff) * path;
  vec3 end = eye + ray;
  // Walls: each kick drives one at us from somewhere ahead, straight along its heading with a slight bow. What is
  // behind it is seen through it; where it has been the fog is thin, and flows back. It is strongest where it
  // starts, on the beat, and drowns in the fog as it comes: thinner, wider and softer the nearer it gets.
  float thin = 0., bunched = 0., wall = 0.;
  vec2 pushed = vec2(0.);
  for (int k = 0; k < ${PUFFS}; k++) {
    vec4 puff = uPuffs[k];
    if (puff.w <= 0.) continue;
    vec4 shape = uPuffShapes[k];
    vec2 go = vec2(cos(shape.w), sin(shape.w)), side = vec2(-go.y, go.x);
    vec2 to = end.xz - puff.xy, from = eye.xz - puff.xy;
    float across = dot(to, side);
    float uneven = sin(across * .07 + shape.w * 9. + puff.z) + .6 * sin(across * .17 - puff.z * 1.7);
    float come = puff.z * uFront.x, fade = uPuffFades[k], thick = uFront.y * (1. + .5 * come / fade);
    float front = come + uneven * uFront.y * .25;
    float there = dot(to, go) + across * across / 640., here = dot(from, go);
    float alive = exp2(-come / fade) * (1. - smoothstep(shape.x * .6, shape.x, come));
    // Where the ray meets the wall: only what is behind it, and only while it is still in front of us.
    float meet = clamp((here - front) / max(here - there, 1.), 0., 1.);
    float high = eye.y + ray.y * meet - uFogBase;
    float wide = dot(from + ray.xz * meet, side) / (shape.x * .7);
    wall += puff.w * alive * smoothstep(-.5, .5, (front - there) / thick) * smoothstep(-.3, .7, (here - front) / thick)
      * exp(-max(high, 0.) * uFogFalloff * 1.5 - wide * wide);
    float past = front - there;
    float swept = exp2(-max(there, 0.) / fade) * smoothstep(0., thick, past) * (1. - smoothstep(0., shape.y, past / uFront.x)) * smoothstep(-40., 0., there)
      * (1. - smoothstep(shape.x * .6, shape.x, there)) * exp(-across * across / (shape.x * shape.x));
    thin += swept * shape.z;
    float edge = exp(-past * past / (thick * thick)) * alive;
    bunched += edge * puff.w;
    pushed += go * edge * uFront.y * 2.;
  }
  if (uFogDrift > 0.) {
    vec3 p = (end - vec3(pushed.x, 0., pushed.y)) * .013 + vec3(uTime * .035, 0., uTime * .02);
    float bank = vnoise(p) * .65 + vnoise(p * 2.7) * .35;
    amount *= mix(1., .25 + 3. * bank * bank, uFogDrift);
  }
  amount = amount * (1. - min(thin, .95)) * (1. + .6 * min(bunched, 2.)) + min(wall, 3.);
  vec3 far = skyColor(normalize(vec3(d.x, max(d.y, 0.), d.z) + vec3(0., 1e-5, 0.)));
  vec3 c = mix(color, far, 1. - exp(-amount));
  // Not a number, or endless: the picture is blurred afterwards, and one such pixel would black out a whole block.
  return dot(c, c) < 1e8 ? c : far;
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
    if (uObjectVeil > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(normalize(vec3(vFogRay.x, max(vFogRay.y, 0.), vFogRay.z))), uObjectVeil * smoothstep(60., 160., length(vFogRay)));
  #endif`;

  // Every material compiles with the shared uniforms. If you write your own
  // onBeforeCompile, start it with Object.assign(shader.uniforms, atmosphereFor(material)).
  THREE.Material.prototype.onBeforeCompile = function (this: THREE.Material, shader) {
    Object.assign(shader.uniforms, atmosphereFor(this));
  };
}

/**
 * How far one material is still hidden in the fog, 0 to 1. `warm` sets it to 1 when something new
 * is ready and lets it fall to 0, so the object comes out of the mist instead of popping up. Only from
 * 60 m on: nearer there is no fog to come out of, and it would stand there white.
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

const ahead = new THREE.Vector3();
interface Start {
  x: number;
  z: number;
  /** The way the camera looked, on the ground. */
  ax: number;
  az: number;
  /** How far ahead of there it starts, metres. */
  far: number;
  age: number;
}
const starts = new Map<string, Start>();
/** Where the last strike of each drum started, between near and far. */
const places = new Map<Reach, number>();

/**
 * Where the camera stood and looked when a stroke was first heard, and how far ahead of there it starts
 * (`reach`: another distance each time). Whatever the stroke sends at us comes from there, and keeps its
 * way through the world however the camera moves on.
 */
function startOf(index: number, { id, age }: Stroke, reach: Reach, camera?: THREE.Camera): Start {
  const key = `${index}:${id}`;
  const known = starts.get(key);
  // Younger than last time: the same stroke heard again, so it starts anew.
  if (known && age >= known.age - 0.05) {
    known.age = age;
    return known;
  }
  ahead.set(0, 0, -1);
  if (camera) camera.getWorldDirection(ahead);
  ahead.y = 0;
  if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
  ahead.normalize();
  const place = placeOf(id, places.get(reach));
  places.set(reach, place);
  const start = { x: camera?.position.x ?? 0, z: camera?.position.z ?? 0, ax: ahead.x, az: ahead.z, far: startAt(place, reach), age };
  starts.delete(key);
  starts.set(key, start);
  // The oldest goes; far fewer than this are ever under way.
  if (starts.size > 96) starts.delete(starts.keys().next().value!);
  return start;
}

/** Metres from the point a wave spreads from to where it starts: far, so its crest is a long, slight bow. */
const SURGE_BOW = 320;

/**
 * The music for the world about to be drawn: what it hears (SILENT unless the song is its own) at its
 * own strengths. A world without `react` gets nothing. `still` (reduced motion) turns off movement.
 * `camera` is where new strokes start from: whatever they send comes at it from ahead.
 */
export function applyMusic(music: MusicValues, react: Reaction | undefined, still: boolean, camera?: THREE.Camera): void {
  const u = atmosphereUniforms;
  const fog = react && !still ? (react.fog ?? 0) : 0;
  const motion = react && !still ? (react.motion ?? 0) : 0;
  u.uMusic.value.set(music.energy, music.swell, music.low, music.air).multiplyScalar(react ? 1 : 0);
  u.uHit.value = music.hit * motion;
  u.uReact.value.set(fog, motion, 0, 0);
  for (let k = 0; k < PUFFS; k++) {
    const puff = fog ? music.puffs[k] : undefined;
    if (!puff) {
      u.uPuffs.value[k].set(0, 0, 0, 0);
      continue;
    }
    const s = startOf(music.index, puff, FRONT, camera);
    const shape = frontShape(puff.strength, s.far);
    u.uPuffs.value[k].set(s.x + s.ax * s.far, s.z + s.az * s.far, puff.age, shape.wall * fog);
    u.uPuffShapes.value[k].set(shape.reach, puff.settle, shape.clear * fog, Math.atan2(-s.az, -s.ax));
    u.uPuffFades.value[k] = shape.fade;
  }
  u.uLifts.value.forEach((to, k) => {
    const lift = fog ? music.lifts[k] : undefined;
    if (!lift) return void to.set(0, 0);
    const { ceiling, open } = liftAt(lift.age, lift.settle);
    to.set((camera?.position.y ?? 0) + ceiling / u.uFogFalloff.value, Math.min(1, open * lift.strength * fog));
  });
  u.uFront.value.set(FRONT.speed, FRONT.thick, 0, 0);
  u.uGust.value = SWAY.speed;
  for (let k = 0; k < THROW_SLOTS; k++) {
    const stroke = motion ? music.throws[k] : undefined;
    u.uThrowAges.value[k] = stroke?.age ?? 99;
    u.uThrowStrengths.value[k] = (stroke?.strength ?? 0) * motion;
    u.uThrowIds.value[k] = stroke?.id ?? 0;
    u.uThrowLengths.value[k] = stroke?.length ?? 0;
    if (!stroke) continue;
    const s = startOf(music.index, stroke, SWAY, camera);
    u.uThrowFrom.value[k].set(s.x + s.ax * s.far, s.z + s.az * s.far, -s.ax, -s.az);
  }
  const put = (to: THREE.Vector4, stroke: Stroke | undefined) =>
    stroke && motion ? to.set(stroke.age, stroke.strength * motion, stroke.id, stroke.settle) : to.set(99, 0, 0, 1);
  u.uSurges.value.forEach((to, k) => {
    const stroke = motion ? music.surges[k] : undefined;
    if (!stroke) return void to.set(0, 0, 0, 0);
    const s = startOf(music.index, stroke, SURGE, camera);
    const far = s.far + SURGE_BOW;
    to.set(s.x + s.ax * far, s.z + s.az * far, SURGE_BOW + stroke.age * SURGE.speed, surgeHeight(stroke.age, stroke.strength, s.far) * motion);
    u.uSurgeWidths.value[k] = surgeWidth(stroke.length);
  });
  u.uScares.value.forEach((to, k) => put(to, music.scares[k]));
  u.uBlasts.value.forEach((to, k) => put(to, music.blasts[k]));
  const { decay, turn } = swingRates(SWAY);
  u.uSwing.value.set(decay, turn, SWAY.attack, SWAY.hold);
  u.uBend.value.set(SWAY.lean, SWAY.bend, SWAY.curve, SWAY.chaos);
}

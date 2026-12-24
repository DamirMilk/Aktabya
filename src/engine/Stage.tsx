import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import releaseModels from 'virtual:release-models';
import { isBuilding } from '../kit/buildQueue';
import { applyAtmosphere, applyMusic, noiseGLSL } from './atmosphere';
import { drawMirror } from './mirror';
import { sampleCamera } from './cameraPath';
import { freeCamera } from './freeCamera';
import { journey, useJourney, type LiveWorld } from './journey';
import { SILENT } from './music';
import { loadMusic } from './musicFiles';
import { clamp } from './route';
import { sound } from './sound';
import { transitions } from './transitions';
import { keepModels } from './modelFiles';
import { lightWorld, World } from './World';
import { prepare, uploadNext } from './warm';
import type { Stop } from './types';

/** Renders the one or two visible worlds to textures and combines them into the final picture. */

const MAX_DPR = 1.75;
/** The paint's brush at strength 1: its radius as a share of the picture's height. */
const PAINT_BRUSH = 0.008;

const vertexShader = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const fragmentShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrom, tTo;
uniform vec2 uSize;
uniform float uMix, uClock, uDefocus, uExposure, uGrain;
uniform float uStreak, uDetail, uSoftness, uVeil, uRim, uBrush;
uniform vec3 uVeilColor, uRimColor;
uniform vec2 uPaintFrom, uPaintTo;
${noiseGLSL}

// The picture as a painting: a generalised Kuwahara filter, eight sectors with polynomial weights
// (Kyprianidis et al. 2010). Each sector's mean and spread are measured; the calmest sectors win, so
// flat areas become even patches and edges stay sharp. \`paint\`: strength, and its share on near things,
// which write alpha 1 (the sky and what is drawn into it leave alpha 0). Measured on colours squeezed
// into 0-1 (c / (1 + c)), so a bright sun does not outweigh everything around it.
// How sharply the calmest sector wins: higher gives flatter patches and harder edges, lower a blur.
const float PAINT_HARD = 3000.;
vec3 painted(sampler2D t, vec2 uv, vec2 paint){
  vec4 here = textureLod(t, uv, 0.);
  float radius = uBrush * paint.x * mix(1., paint.y, clamp(here.a, 0., 1.));
  if (radius < 1.) return here.rgb;
  const int R = 4;
  float stride = radius / float(R);
  float lod = max(0., log2(stride) - .5);
  vec2 texel = stride / uSize;
  vec4 m[8];
  vec3 s[8];
  for (int k = 0; k < 8; k++) { m[k] = vec4(0.); s[k] = vec3(0.); }
  const float zeta = .3;
  const float zeroCross = .58;
  float eta = (zeta + cos(zeroCross)) / (sin(zeroCross) * sin(zeroCross));
  for (int j = -R; j <= R; j++) {
    for (int i = -R; i <= R; i++) {
      vec2 v = vec2(float(i), float(j)) / float(R);
      if (dot(v, v) > 1.) continue;
      vec3 c = textureLod(t, uv + vec2(float(i), float(j)) * texel, lod).rgb;
      c = c / (1. + c);
      float w[8];
      float sum = 0.;
      vec2 r = v;
      for (int h = 0; h < 2; h++) {
        float vxx = zeta - eta * r.x * r.x, vyy = zeta - eta * r.y * r.y, z;
        z = max(0., r.y + vxx); w[h] = z * z;
        z = max(0., -r.x + vyy); w[h + 2] = z * z;
        z = max(0., -r.y + vxx); w[h + 4] = z * z;
        z = max(0., r.x + vyy); w[h + 6] = z * z;
        r = .70710678 * vec2(v.x - v.y, v.x + v.y);
      }
      for (int k = 0; k < 8; k++) sum += w[k];
      float g = exp(-3.125 * dot(v, v)) / max(sum, 1e-6);
      for (int k = 0; k < 8; k++) {
        float wk = w[k] * g;
        m[k] += vec4(c * wk, wk);
        s[k] += c * c * wk;
      }
    }
  }
  vec4 o = vec4(0.);
  vec3 plain = vec3(0.);
  for (int k = 0; k < 8; k++) {
    vec3 mean = m[k].rgb / max(m[k].w, 1e-6);
    vec3 spread = abs(s[k] / max(m[k].w, 1e-6) - mean * mean);
    float w = 1. / (1. + pow(PAINT_HARD * (spread.r + spread.g + spread.b), 4.));
    o += vec4(mean * w, w);
    plain += mean;
  }
  vec3 c = o.w > 1e-6 ? o.rgb / o.w : plain / 8.;
  c = min(c, vec3(.999));
  return c / (1. - c);
}

// Smooth lookup in a small mip level; plain bilinear shows blocks.
vec3 soft(sampler2D t, vec2 uv, float lod){
  vec2 size = uSize / exp2(lod);
  vec2 p = uv * size - .5, i = floor(p), f = fract(p);
  vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4. - 6.*f*f + 3.*f*f*f)/6.;
  vec2 w3 = f*f*f/6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - .5 + w1/g0) / size, b = (i + 1.5 + w3/g1) / size;
  return g0.y * (g0.x * textureLod(t, a, lod).rgb + g1.x * textureLod(t, vec2(b.x, a.y), lod).rgb)
       + g1.y * (g0.x * textureLod(t, vec2(a.x, b.y), lod).rgb + g1.x * textureLod(t, b, lod).rgb);
}

vec3 world(sampler2D t, vec2 uv, float streak, vec2 paint){
  vec3 c;
  if (streak > .004) {
    c = vec3(0.);
    float j = hash13(vec3(gl_FragCoord.xy, uClock * 60.));
    for (int i = 0; i < 12; i++) {
      float s = 1. - streak * (float(i) + j) / 12.;
      c += textureLod(t, .5 + (uv - .5) * s, streak * 3.).rgb;
    }
    c /= 12.;
  } else if (uDefocus > .01) {
    c = soft(t, uv, uDefocus * 4.2);
  } else {
    c = textureLod(t, uv, 0.).rgb;
  }
  // Painted as the streak of a jump dies away, so the paint does not pop in after it.
  if (paint.x > 0. && streak < .06 && uDefocus <= .01) c = mix(c, painted(t, uv, paint), 1. - streak / .06);
  // Light spilling out of bright areas.
  vec3 glow = soft(t, uv, 3.) * .4 + soft(t, uv, 5.) * .6;
  // Cut by its brightest channel, not each by itself: a warm light would spill nothing but red.
  float bright = max(glow.r, max(glow.g, glow.b));
  return c + glow * max(bright - .6, 0.) / max(bright, .6) * .3;
}

vec3 filmic(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }

void main(){
  vec3 col;
  vec2 c = (vUv - .5) * vec2(uSize.x / uSize.y, 1.);
  if (uMix <= 0.) {
    col = world(tFrom, vUv, 0., uPaintFrom);
  } else {
    float hump = 4. * uMix * (1. - uMix);
    vec3 a = world(tFrom, vUv, uStreak * .5 * smoothstep(0., .8, uMix), uPaintFrom);
    vec3 b = world(tTo, vUv, uStreak * .5 * smoothstep(1., .2, uMix), uPaintTo);
    // The next world opens from the middle, along a cloud-shaped edge that flies past you.
    float n = fbm(vec3(c * uDetail * (1.6 - uMix), uClock * .05 + uMix * .8));
    float edge = length(c) * .45 + (n - .5) * 1.3 + .3;
    float front = mix(-.5 - uSoftness, 1.6 + uSoftness, uMix);
    float open = smoothstep(-uSoftness, uSoftness, front - edge);
    col = mix(a, b, open);
    col = mix(col, uVeilColor, uVeil * hump * hump * (.55 + .45 * smoothstep(.25, .7, n)));
    col += uRimColor * uRim * hump * pow(4. * open * (1. - open), 3.);
  }
  col *= uExposure * (1. - .38 * smoothstep(.35, 1.15, length(c)));
  col = filmic(col);
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(.0031308)), vec3(1./2.4)) - .055, step(.0031308, col));
  col += (hash13(vec3(gl_FragCoord.xy, uClock * 60.)) - .5) * uGrain;
  gl_FragColor = vec4(col, 1.);
}`;

const createTarget = () =>
  new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });

const look = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * `side` is only given while a world jumps back into itself (repeating an album): the same world is
 * then drawn twice, once where the camera left ('from') and once where it arrives ('to').
 */
function placeCamera({ camera }: LiveWorld, index: number, aspect: number, side: 'from' | 'to' | null = null) {
  camera.aspect = aspect;
  if (freeCamera.active && index === journey.route.active) {
    freeCamera.apply(camera);
    return;
  }

  const self = journey.selfJump;
  const shot = sampleCamera(journey.shots[index], journey.cameraAtSide(index, side));
  const still = journey.reducedMotion;
  const { from, to, mix } = journey.route;

  // Zoom with the lens instead of stretching pixels: leaving narrows it, arriving opens wide and settles.
  let lens = 1;
  if ((from !== to || self) && !still) {
    const { zoom } = transitions[journey.stops[to].arrival ?? 'mist'];
    const leaving = side ? side === 'from' : index === from;
    lens = leaving ? 1 - zoom * 0.75 * mix * mix : 1 + zoom * 0.7 * (1 - mix) * (1 - mix);
  }
  // Narrow screens get a wider lens, or a phone would only see a slit.
  const portrait = clamp(Math.pow(1.3 / aspect, 0.6), 1, 1.6);
  const half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) * lens * portrait;
  camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(half)), 5, 125);
  camera.updateProjectionMatrix();

  look.set(...shot.target);
  camera.position.set(...shot.position);
  camera.lookAt(look);
  if (!still) {
    // Follow the mouse a little, and never hold completely still.
    const reach = Math.min(camera.position.distanceTo(look), 120);
    const { sx, sy } = journey.pointer;
    camera.translateX((sx * 0.02 + Math.sin(journey.time * 0.23) * 0.004) * reach);
    camera.translateY((sy * 0.012 + Math.sin(journey.time * 0.31) * 0.003) * reach);
    camera.lookAt(look);
  }
  // Turned by the visitor dragging, around the camera itself.
  const { yaw, pitch } = journey.look;
  if (yaw || pitch) {
    camera.rotateOnWorldAxis(UP, yaw);
    camera.rotateX(pitch);
  }
  if (shot.roll) camera.rotateZ(THREE.MathUtils.degToRad(shot.roll));
  camera.updateMatrixWorld();
}

/** Drops resolution, in steps, on machines that cannot keep up. Never goes back up, so it cannot flicker. */
function useAdaptiveResolution() {
  const setDpr = useThree((s) => s.setDpr);
  const state = useRef({ scale: 1, sum: 0, frames: 0, warmup: 90 });
  return (dt: number) => {
    const s = state.current;
    if (dt > 0.25 || s.warmup-- > 0) return; // A background tab or a world still loading says nothing.
    s.warmup = 0;
    s.sum += dt;
    if (++s.frames < 60) return;
    const average = s.sum / s.frames;
    s.sum = s.frames = 0;
    if (average > 1 / 42 && s.scale > 0.5) {
      s.scale = Math.max(0.5, s.scale * 0.82);
      s.warmup = 30;
      setDpr(Math.min(devicePixelRatio, MAX_DPR) * s.scale);
    }
  };
}

function Compositor() {
  const gl = useThree((s) => s.gl);
  const adapt = useAdaptiveResolution();

  const rig = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFrom: { value: null },
        tTo: { value: null },
        uSize: { value: new THREE.Vector2(1, 1) },
        uMix: { value: 0 },
        uClock: { value: 0 },
        uDefocus: { value: 1 },
        uExposure: { value: 1 },
        uGrain: { value: 0.05 },
        uStreak: { value: 0 },
        uDetail: { value: 2 },
        uSoftness: { value: 0.5 },
        uVeil: { value: 0 },
        uRim: { value: 0 },
        uVeilColor: { value: new THREE.Color() },
        uRimColor: { value: new THREE.Color() },
        uBrush: { value: 0 },
        uPaintFrom: { value: new THREE.Vector2() },
        uPaintTo: { value: new THREE.Vector2() },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { material, scene, camera: new THREE.Camera(), from: createTarget(), to: createTarget(), tint: new THREE.Color() };
  }, []);

  // Cameras move first, so the scenes' own useWorldFrame callbacks read this frame's position.
  useFrame(({ size }, dt) => {
    journey.update(Math.min(dt, 0.1));
    const { from, to } = journey.route;
    for (const index of new Set([from, to])) {
      const world = journey.worlds.get(index);
      if (world) placeCamera(world, index, size.width / size.height);
    }
    sound.update(journey);
  }, -1);

  // A priority above 0 takes over rendering from React Three Fiber.
  useFrame((state, dt) => {
    adapt(dt);
    const { from, to, mix } = journey.route;
    const self = journey.selfJump;
    const blending = from !== to || !!self;
    const u = rig.material.uniforms;
    const size = gl.getDrawingBufferSize(u.uSize.value as THREE.Vector2);
    const aspect = state.size.width / state.size.height;

    const draw = (index: number, into: THREE.WebGLRenderTarget, side: 'from' | 'to' | null) => {
      const world = journey.worlds.get(index);
      const strengths = world?.stop.react;
      // Only the world whose song is heard answers it, at its own strengths.
      const heard = journey.music.index === index ? journey.music : SILENT;
      const mood = journey.moodAt(index, journey.cameraAtSide(index, side));
      into.setSize(size.x, size.y);
      gl.setRenderTarget(into);
      if (world) {
        if (side) placeCamera(world, index, aspect, side);
        applyAtmosphere(mood, journey.time);
        applyMusic(heard, strengths, journey.reducedMotion, world.camera);
        if (journey.moods[index].length > 1) lightWorld(world, mood);
        drawMirror(gl, world.scene, world.camera, size);
        gl.render(world.scene, world.camera);
      } else {
        gl.clear();
      }
      return mood;
    };

    // Repeating an album draws its world twice: as the camera left it and as it arrives again.
    const a = draw(from, rig.from, self ? 'from' : null);
    const b = blending ? draw(to, rig.to, self ? 'to' : null) : a;
    gl.setRenderTarget(null);

    const blend = (x: number, y: number) => x + (y - x) * mix;
    u.tFrom.value = rig.from.texture;
    u.tTo.value = rig.to.texture;
    u.uMix.value = blending ? Math.max(mix, 1e-4) : 0;
    u.uClock.value = journey.time;
    u.uDefocus.value = journey.defocus;
    u.uExposure.value = blend(a.exposure, b.exposure);
    u.uGrain.value = blend(a.grain, b.grain);
    u.uBrush.value = PAINT_BRUSH * size.y;
    (u.uPaintFrom.value as THREE.Vector2).set(a.paint, a.paintNear);
    (u.uPaintTo.value as THREE.Vector2).set(b.paint, b.paintNear);
    if (blending) {
      const t = transitions[journey.stops[to].arrival ?? 'mist'];
      const still = journey.reducedMotion;
      u.uStreak.value = still ? 0 : t.streak;
      u.uDetail.value = t.detail;
      u.uSoftness.value = t.softness;
      u.uVeil.value = still ? 0 : t.veil;
      u.uRim.value = still ? 0 : t.rim;
      u.uRimColor.value.set(t.rimColor);
      if (t.veilColor) u.uVeilColor.value.set(t.veilColor);
      else u.uVeilColor.value.fromArray(a.horizon).lerp(rig.tint.fromArray(b.horizon), mix);
    }
    gl.render(rig.scene, rig.camera);
  }, 1);

  return null;
}

/**
 * Gets the neighbours ready while the visitor is still reading, so arriving does not stutter: their
 * shaders compiled and their textures uploaded. Their scenes load late, so it keeps looking.
 */
function Precompile({ indexes }: { indexes: string }) {
  useFrame(({ gl }) => {
    uploadNext(gl);
    // Walking a whole scene every frame costs about a millisecond; a few times a second is enough.
    if (isBuilding() || gl.info.render.frame % 20 !== 0) return;
    for (const i of indexes.split(',').map(Number)) if (i !== journey.route.active) prepare(gl, i);
  });
  return null;
}

/** Keeps the current release, its neighbours and the one being left loaded. The rest is unmounted. */
export function Stage({ stops }: { stops: Stop[] }) {
  const { active, leaving } = useJourney();
  // By slug, not index: when the list changes (one release, or all), the deferred value is one render
  // behind and its indexes would point at other releases.
  const wanted = stops.filter((_, i) => Math.abs(i - active) <= 1 || i === leaving).map((s) => s.slug);
  // Building a landscape takes a moment. Deferred, React does it in pieces between frames. Nothing on
  // the very first render: a link into the site has not moved the journey to its world yet.
  const slugs = useDeferredValue(wanted.join(), '');
  const live = stops.flatMap((s, i) => (slugs.split(',').includes(s.slug) ? [i] : []));
  const indexes = live.join();
  // Their model files come down now, the current world's first, so a zone does not wait for the network.
  useEffect(() => {
    const order = [active, ...live.filter((i) => i !== active)];
    keepModels(order.flatMap((i) => releaseModels[stops[i]?.slug] ?? []));
    loadMusic(live.map((i) => stops[i].slug));
  }, [indexes, stops]);
  return (
    <>
      {live.map((i) => (
        <World key={stops[i].slug} stop={stops[i]} index={i} />
      ))}
      <Precompile indexes={indexes} />
      <Compositor />
    </>
  );
}

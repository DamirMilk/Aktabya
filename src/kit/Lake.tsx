import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, musicGLSL, roughSkyGLSL, surgeGLSL } from '../engine/atmosphere';
import { addLake, SAME_LEVEL } from '../engine/mirror';
import { lapGLSL } from './lap';
import { rippleTexture } from './ripples';
import type { Height } from './Terrain';
import { useBuiltGeometry } from './buildQueue';
import { CELL } from './chunk';
import { current, type Flow, type Obstacle } from './current';
import { foamTexture } from './foam';
import { useShader } from './useShader';

interface Props {
  deep: string;
  shallow?: string;
  level: number;
  center: [x: number, z: number];
  /** Width and depth of the sheet of water around `center`; the ground hides what lies under the banks. */
  area: [width: number, depth: number];
  /** The ground under the water. */
  bed: Height;
  /** How hard the wind blows: 0 a mirror, 1 dark with ripples. */
  wind?: number;
  /** Where the ripples travel to. */
  heading?: [x: number, z: number];
  /** Its current. Without one it stands still, and only laps at its shores. */
  flow?: Flow;
  /** What stands in it: the current parts round it and trails foam. Keep it the same list between renders. */
  obstacles?: Obstacle[];
  foam?: string;
}

/** Metres between two points of the current. */
const FINE = 0.5;

interface Sheet {
  level: number;
  center: [x: number, z: number];
  area: [width: number, depth: number];
  bed: Height;
  flow?: Flow;
  obstacles?: Obstacle[];
}

/**
 * A flat sheet that knows how deep it is, and in `userData.current` how it runs. Its points are those of the
 * ground (chunk.ts), as far as `center` and `area` fall on them, so the depth is exact where the two meet.
 */
function* sheet({ level, center, area, bed, flow, obstacles }: Sheet) {
  const [cols, rows] = [Math.round(area[0] / CELL), Math.round(area[1] / CELL)];
  const g = new THREE.PlaneGeometry(area[0], area[1], cols, rows);
  g.rotateX(-Math.PI / 2);
  g.translate(center[0], level, center[1]);
  const pos = g.attributes.position;
  const depth = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    depth[i] = level - bed(pos.getX(i), pos.getZ(i));
    if (i % 200 === 0) yield;
  }
  g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));

  const from: [number, number] = [center[0] - area[0] / 2, center[1] - area[1] / 2];
  const between = (x: number, z: number) => {
    const u = Math.min(cols - 1e-3, Math.max(0, ((x - from[0]) / area[0]) * cols));
    const v = Math.min(rows - 1e-3, Math.max(0, ((z - from[1]) / area[1]) * rows));
    const [i, k] = [Math.floor(u), Math.floor(v)];
    const n = k * (cols + 1) + i;
    const near = depth[n] + (depth[n + 1] - depth[n]) * (u - i);
    const next = depth[n + cols + 1] + (depth[n + cols + 2] - depth[n + cols + 1]) * (u - i);
    return near + (next - near) * (v - k);
  };
  const { data, width, height } = yield* current({ from, size: area, step: FINE, depth: between, flow, obstacles });
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    if (i % 40000 === 0) yield;
  }
  const texture = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  g.userData.current = texture;
  g.addEventListener('dispose', () => texture.dispose());
  return g;
}

/**
 * Inland water, a lake or a river, as in a photograph: fine ripples in trains that cross, rough and calm
 * patches where gusts touch it, nearly black below you and as bright as the sky far off, with the world on
 * its banks mirrored and smeared by the ripples. Small waves break on its banks, and a current foams round what
 * stands in it (current.ts). For a sea to the horizon there is `Water`.
 */
export function Lake({ deep, shallow = deep, level, center, area, bed, wind = 0.6, heading = [0.35, 1], flow, obstacles, foam = '#dfe5e2' }: Props) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useBuiltGeometry(() => sheet({ level, center, area, bed, flow, obstacles }), [bed, level, center[0], center[1], area[0], area[1], flow, obstacles]);
  useEffect(() => (mesh.current ? addLake(mesh.current, level) : undefined), [geometry, level]);

  const material = useShader(
    () => ({
      transparent: true,
      uniforms: {
        uDeep: { value: new THREE.Color(deep) },
        uShallow: { value: new THREE.Color(shallow) },
        uWind: { value: new THREE.Vector3(...new THREE.Vector2(...heading).normalize().toArray(), wind) },
        uLevel: { value: level },
        tRipples: { value: rippleTexture() },
        tFoam: { value: foamTexture() },
        uFoam: { value: new THREE.Color(foam) },
        uArea: { value: new THREE.Vector4(center[0] - area[0] / 2, center[1] - area[1] / 2, area[0], area[1]) },
        tCurrent: { value: null as THREE.Texture | null },
      },
      vertexShader: /* glsl */ `
        attribute float depth;
        varying vec3 vWorld; varying float vDepth;
        uniform float uTime; uniform vec3 uWind;
        ${musicGLSL}
        ${surgeGLSL}
        ${lapGLSL}
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          w.y += surge(w.xz).x * smoothstep(0., 1.5, depth) + lap(w.xz, depth).x;
          vWorld = w.xyz; vDepth = depth;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld; varying float vDepth;
        uniform vec3 uDeep, uShallow, uWind;
        uniform float uLevel, uMirrorLevel, uMirrorPixels;
        uniform sampler2D tRipples, tMirror, tFoam, tCurrent;
        uniform vec3 uFoam; uniform vec4 uArea;
        uniform mat4 uMirrorMatrix;
        ${atmosphereGLSL}
        ${surgeGLSL}
        ${roughSkyGLSL}
        ${lapGLSL}

        // One train of ripples: a repeat every tile metres, turned off the wind, gliding along. Adds its slope,
        // and how much slope there is that the pixel cannot show.
        void train(vec2 p, float turn, float tile, float speed, float steep, inout vec2 slope, inout float hidden){
          vec2 way = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * uWind.xy, side = vec2(-way.y, way.x);
          vec4 t = texture2D(tRipples, vec2(dot(p, way) - uTime * speed, dot(p, side)) / tile);
          slope += steep * (way * t.x + side * t.y);
          hidden += steep * steep * max(t.z + t.w - dot(t.xy, t.xy), 0.) * .5;
        }

        void main(){
          vec3 ray = vWorld - cameraPosition;
          float dist = length(ray);
          vec3 v = -ray / dist;
          vec2 p = vWorld.xz;

          // Gusts: ruffled patches and slicks, longer across the wind, drifting with it.
          vec2 g = vec2(dot(p, uWind.xy) - uTime * 1.1, dot(p, vec2(-uWind.y, uWind.x)) * .45);
          float gust = vnoise(vec3(g * .045, uTime * .03)) * .65 + vnoise(vec3(g * .16, uTime * .05 + 9.)) * .35;
          float ruffle = uWind.z * mix(.22, 1.25, smoothstep(.3, .68, gust));

          // How the water runs here, and the foam the current carries. Behind a rock the eddies swing from side to side.
          vec2 cell = (p - uArea.xy) / uArea.zw;
          vec4 now = texture2D(tCurrent, cell);
          float speed = length(now.xy);
          vec2 down = now.xy / max(speed, .05);
          float along = dot(p, uWind.xy);
          float swing = sin(along * 1.1 - uTime * 1.7) + .6 * sin(along * 2.3 - uTime * 2.9 + 2.);
          now = texture2D(tCurrent, cell + vec2(-down.y, down.x) * swing * .22 * now.z / uArea.zw);
          float churned = now.z;

          // Waves running up the shore, the way the bed rises.
          vec2 e = vec2(.6, 0.);
          vec2 uphill = -vec2(texture2D(tCurrent, cell + e.xy / uArea.zw).w - texture2D(tCurrent, cell - e.xy / uArea.zw).w,
                              texture2D(tCurrent, cell + e.yx / uArea.zw).w - texture2D(tCurrent, cell - e.yx / uArea.zw).w) / 1.2;
          float ragged = vnoise(vec3(p * .8, uTime * .12));
          // Shallow is also what is close to a rock.
          float close = min(vDepth, texture2D(tCurrent, cell).w);
          vec3 lapping = lap(p, close);
          float shallow = max(close + lapping.x + (ragged - .5) * .07, 0.);

          vec2 slope = vec2(0.);
          float hidden = 1e-5;
          // Bent a little, or the repeats would show from high up.
          vec2 bent = p + 1.6 * vec2(vnoise(vec3(p * .05, 3.)), vnoise(vec3(p * .05, 7.)));
          train(bent, .0, 17., .75, .07 * ruffle, slope, hidden);
          train(bent, .62, 7.3, .5, .06 * ruffle, slope, hidden);
          train(bent, -.4, 53., 1.3, .035 * (.25 * uWind.z + ruffle), slope, hidden);

          slope += lapping.y * -uphill;
          // Broken water: small steep ripples that go with the current. Two copies take turns, each carried along for
          // a while and put back while the other one shows.
          vec2 turns = fract(uTime / 2.6 + vnoise(vec3(p * .35, 1.)) * 1.5 + vec2(0., .5));
          float first = 1. - abs(turns.x * 2. - 1.);
          vec2 pa = p - now.xy * (turns.x - .5) * 2.6, pb = p - now.xy * (turns.y - .5) * 2.6 + 3.7;
          float broken = clamp(churned * .8 + speed * .12 + .15 * smoothstep(.7, .1, shallow) * uWind.z, 0., 1.);
          vec4 ta = texture2D(tRipples, pa / 4.3), tb = texture2D(tRipples, pb.yx / 4.3), tt = mix(tb.yxwz, ta, first);
          slope += .16 * broken * tt.xy;
          hidden += .0128 * broken * broken * max(tt.z + tt.w - dot(tt.xy, tt.xy), 0.);

          // The wave of the song's ride; it dies on the shore, and roughens the water it lifts.
          vec3 wave = surge(p) * smoothstep(0., 1.5, vDepth);
          slope = slope * (1. + max(wave.x, 0.)) + wave.yz;

          // Seen flat, the sides of the ripples turned towards us hide the others.
          vec2 ahead = normalize(ray.xz + 1e-5);
          float spread = sqrt(hidden);
          slope += ahead * spread * .8 * spread / (spread + max(v.y, .01));
          vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
          float fresnel = roughFresnel(dot(n, v), spread);

          vec3 r = reflect(-v, n); r.y = abs(r.y) + 1e-3;
          vec3 above = roughSky(r, hidden);
          float same = 1. - smoothstep(${(SAME_LEVEL * 0.75).toFixed(2)}, ${SAME_LEVEL.toFixed(2)}, abs(uLevel - uMirrorLevel));
          if (same > 0.) {
            // The mirror, along the ray itself and above and below it as far as the hidden ripples throw it:
            // that draws the far shore out into the streaks real water has.
            vec3 eye = vec3(cameraPosition.x, 2. * uLevel - cameraPosition.y, cameraPosition.z);
            float lod = log2(max(1., uMirrorPixels * spread * 1.1));
            vec3 sum = vec3(0.); float all = 0.;
            for (int i = -2; i <= 2; i++) {
              float off = float(i) * .85, weight = exp(-.5 * off * off);
              vec3 ni = normalize(vec3(n.x - ahead.x * spread * off * n.y, n.y, n.z - ahead.y * spread * off * n.y));
              vec3 ri = reflect(-v, ni); ri.y = abs(ri.y);
              vec4 q = uMirrorMatrix * vec4(eye + ri * dist, 1.);
              vec2 uv = q.w > .01 ? q.xy / q.w : vec2(-1.);
              vec2 rim = smoothstep(vec2(0.), vec2(.04), uv) * (1. - smoothstep(vec2(.96), vec2(1.), uv));
              sum += weight * mix(roughSky(ri, hidden), textureLod(tMirror, clamp(uv, .002, .998), min(lod, 5.)).rgb, rim.x * rim.y);
              all += weight;
            }
            above = mix(above, sum / all, same);
          }

          // Sparks: ripples that happen to turn the sun itself at us, dimmed where the shore stands before it.
          vec3 h = normalize(v + uSunDir);
          vec2 need = -h.xz / max(h.y, .05) - slope;
          float narrow = hidden + .0006;
          float sparks = exp(-.5 * dot(need, need) / narrow) / (6.2832 * narrow) * fresnel / (4. * pow(max(h.y, .1), 4.) * max(v.y, .12));
          vec3 open = roughSky(r, hidden);
          float clearSky = smoothstep(.45, .95, dot(above, vec3(1.)) / max(dot(open, vec3(1.)), 1e-3));
          above += uSunColor * min(sparks * .035, 1.6) * clearSky * step(0., uSunDir.y) / max(fresnel, .05);

          float clear = exp(-max(vDepth, 0.) * .55);
          vec3 body = mix(uDeep, uShallow, clear) * (.25 + .6 * max(uSunDir.y, 0.));
          vec3 c = mix(body, above, fresnel);
          // Clear at the edge, but what it mirrors is as strong there as anywhere.
          // No hard line where it ends: it thins out to a wet film on the ground, and a little against a rock.
          float film = max(vDepth + lapping.x + (ragged - .5) * .07, 0.);
          float alpha = smoothstep(0., .3, film) * max(mix(1., .35, clear), fresnel) * mix(.55, 1., smoothstep(0., .22, shallow));

          // Foam: a web that closes where there is much of it. At the edge, on the waves that break there, in the
          // current's streaks. Out on the water thin threads only; most of it where water hits something (Damir, 2026-12-24).
          float patchy = mix(.5, 1., smoothstep(.25, .7, vnoise(vec3(p * .19, uTime * .06 + 4.))));
          // What the current pushes against something piles up there; the rest of the edge has a thin line, and the waves'.
          float pushed = churned * (.75 + .6 * ragged);
          float edge = smoothstep(.2, .03, shallow) * (.42 + .32 * ragged + .5 * churned) + lapping.z * (.4 + .4 * ragged);
          float much = clamp(max(min(pushed, .34 + .34 * ragged), min(edge * patchy, .85) * min(1., uWind.z * 1.4)), 0., 1.);
          vec2 fa = texture2D(tFoam, pa / 2.2).xy, fb = texture2D(tFoam, pb / 2.2).xy;
          vec2 web = mix(fb, fa, first);
          // Where there is little, the web has fallen apart into scraps.
          web.x *= mix(.72 + .5 * vnoise(vec3(mix(pb, pa, first) * 2.3, uTime * .2)), 1., much);
          float white = smoothstep(1.02 - much * .85, 1.32 - much * .85, web.x + .12 * web.y) * smoothstep(0., .12, much);
          // Far away the web is smaller than a pixel: there it is only paler water.
          white = mix(white, much * smoothstep(.1, .8, much) * .5, smoothstep(45., 160., dist));
          vec3 foamed = uFoam * (uHorizon * .78 + uSunColor * .16) * (.72 + .33 * web.y);
          // Thinner towards the land, so that it does not end in a line either.
          white *= smoothstep(0., .09, film);
          c = mix(c, foamed, white * .8);
          alpha = max(alpha, white * .8 * smoothstep(0., .13, film));
          gl_FragColor = vec4(haze(c, ray), alpha);
        }`,
    }),
    [deep, shallow, foam, level, wind, heading[0], heading[1], center[0], center[1], area[0], area[1]],
  );
  if (geometry) material.uniforms.tCurrent.value = geometry.userData.current;

  return geometry && <mesh ref={mesh} geometry={geometry} material={material} />;
}

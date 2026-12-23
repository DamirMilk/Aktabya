import { useMemo } from 'react';
import * as THREE from 'three';
import { smoothstep, useGeometry, useShader, useWorldFrame } from '../../kit';
import { Astronaut } from './Astronaut';
import { outside, paintingsGLSL, TURN } from './Outside';
import { People } from './People';
import { ringed } from './ringed';
import { forOutline, PANELS, steelGLSL, useOutline, useSteel, uWindow } from './steel';
import { Tower } from './Tower';
import { WINDOW } from './window';

/**
 * The observation deck at the bow, where the camera stays for the whole album: at the
 * height of the middle of one huge round window (48 m across), close enough that the window fills the
 * picture and its frame shows at the sides. Dark steel, a steel frame with bolts. Far below, all over
 * the main floor, people stand, talk and walk (People.tsx): only seen when the visitor drags the view,
 * to show how big it is. Metres; the window is in the wall z = 0.
 *
 * Greys only (see "Colour" in content-model.md): the colours are outside. Painted like an anime
 * background (steel.ts): flat tones, brushed edges, ink in the seams, lit by what is outside.
 */

/** The frame's width around the glass, and how deep the window's barrel runs into the wall. */
const FRAME = 4;
const BARREL = 5;
/** Half the hall's width, its depth behind the window, its height. */
const HALL = { half: 64, back: 90, height: 62 };

/** White, a little brighter than the paint around it. */
function useLight(strength: number) {
  return useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#eef2ff').multiplyScalar(strength) }), [strength]);
}

/**
 * The window's frame: plates around it with inked joints and rivets, and the light lying on it in
 * patches, brightest low on the left. `ACROSS` is the plates' other direction: outward or into the wall.
 */
const FRAME_PLATES = (across: string, wide: number, plates: number, more = '') => /* glsl */ `
  vec2 rel = vWorld.xy - vec2(0., ${WINDOW.middle.toFixed(1)});
  float r = length(rel), turn = atan(rel.y, rel.x);
  float across = ${across}, fa = max(fwidth(across), 1e-4);
  float part = turn / 6.2831853 * ${plates.toFixed(1)}, cell = floor(part);
  float metres = 6.2831853 * r / ${plates.toFixed(1)}, at = (part - cell) * metres;
  float ft = max(length(vec2(dFdx(vWorld.x), dFdy(vWorld.x))) + length(vec2(dFdx(vWorld.y), dFdy(vWorld.y))), 1e-4) * .7;
  float each = hash13(vec3(cell + 60., ${plates.toFixed(1)}, 2.));
  float side = min(at, metres - at);
  // Light: a broad pool low on the left, one at the foot, a cold one on the right, in hard-edged patches.
  float low = exp(-pow((turn + 2.25) / .38, 2.)), foot = exp(-pow((turn + 1.55) / .5, 2.)), cold = exp(-pow((turn + .55) / .22, 2.)), top = exp(-pow((turn - 2.2) / .5, 2.));
  float patches = vnoise(vec3(turn * 24., 2., 1.)) * .6 + vnoise(vec3(turn * 75., 4., 5.)) * .4;
  float glow = .2 + .75 * low + .46 * foot + .32 * cold + .16 * top + (patches - .5) * .3 + (each - .5) * .1 + (brush(vec2(turn * 30., across)) - .5) * .06;
  tone = mix(.2, .42, smoothstep(.16, .3, glow));
  tone = mix(tone, .85, smoothstep(.42, .66, glow));
  tone = mix(tone, 1.55, smoothstep(.76, 1.12, glow));
  ${more}
  c = mix(c, c * vec3(1.12, 1.02, .82), low * roomGlow());
  c = mix(c, c * vec3(.88, .97, 1.1), cold);
  // Joints, a rim on both edges, rivets by the joints, a small hatch here and there.
  ink = max(ink, line(side, .035, ft));
  float rim = min(across, ${wide.toFixed(2)} - across);
  ink = max(ink, line(rim - .22, .02, fa) * .8);
  tone *= 1. + .3 * step(rim, .2);
  vec2 rivet = abs(vec2(side - .42, rim - .5)) - .075;
  ink = max(ink, line(max(rivet.x, rivet.y), .022, max(ft, fa)));
  vec2 hatch = abs(vec2(at - metres * (.3 + .4 * each), across - ${(wide / 2).toFixed(2)})) - vec2(.55, .1);
  ink = max(ink, line(max(hatch.x, hatch.y), .018, max(ft, fa)) * step(.6, hash13(vec3(cell + 60., 7., 7.))));
`;

/** A flat ring, `depth` deep, facing +z. */
function ring(outer: number, inner: number, depth: number, bevel: number) {
  const s = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2, false);
  s.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 96 });
}

/** The wall around the window, the steel frame with its bolts, the barrel, and the glass. */
function Window() {
  const { radius: r, middle } = WINDOW;
  const wall = useGeometry(() => {
    const s = new THREE.Shape();
    s.moveTo(-HALL.half, 0);
    s.lineTo(HALL.half, 0);
    s.lineTo(HALL.half, HALL.height);
    s.lineTo(-HALL.half, HALL.height);
    s.lineTo(-HALL.half, 0);
    s.holes.push(new THREE.Path().absarc(0, middle, r + FRAME, 0, Math.PI * 2, true));
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 48 });
  });
  const outerRing = useGeometry(() => ring(r + FRAME, r + 1.6, 1.4, 0.3));
  const innerRing = useGeometry(() => ring(r + 1.8, r, 2.2, 0.25));
  const barrel = useGeometry(() => new THREE.CylinderGeometry(r, r, BARREL, 96, 1, true).rotateX(Math.PI / 2));
  const bolt = useGeometry(() => new THREE.CylinderGeometry(0.45, 0.5, 0.7, 12).rotateX(Math.PI / 2));
  const boltHull = useGeometry(() => forOutline(bolt), [bolt]);
  const bolts = useMemo(() => {
    const n = 48;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * (r + 2.8), middle + Math.sin(a) * (r + 2.8)] as const;
    });
  }, [r, middle]);

  const wallMaterial = useSteel('#343d3f', PANELS);
  const steel = useSteel('#aeb3b0', FRAME_PLATES(`r - ${r.toFixed(1)}`, 1.8, 36, 'tone *= mix(1.25, .8, across / 1.8);'));
  const steelDark = useSteel('#6f7778', FRAME_PLATES(`r - ${(r + 1.6).toFixed(1)}`, 2.4, 36, 'tone *= .4;'));
  const barrelMaterial = useSteel('#838a8a', FRAME_PLATES(`-vWorld.z`, BARREL, 24, BARREL_STEPS), THREE.BackSide);
  const boltMaterial = useSteel('#5c6568');
  const boltInk = useOutline(0.0018);

  const glass = useShader(() => ({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main(){
        // Faint arcs following the rim, as painted glass has, brightest on the upper left.
        vec2 p = vUv * 2. - 1.;
        float r = length(p);
        float side = smoothstep(.2, -.8, p.x - p.y);
        float arcs = smoothstep(.012, 0., abs(r - .9)) * .05 + smoothstep(.006, 0., abs(r - .84)) * .03;
        gl_FragColor = vec4(vec3(.8, .88, 1.), arcs * side * step(r, 1.));
      }`,
  }));

  return (
    <group>
      <mesh geometry={wall} material={wallMaterial} position={[0, 0, -1]} />
      <mesh geometry={barrel} material={barrelMaterial} position={[0, middle, -BARREL / 2]} />
      <mesh geometry={outerRing} material={steelDark} position={[0, middle, 0]} />
      <mesh geometry={innerRing} material={steel} position={[0, middle, 0.2]} />
      {bolts.map(([x, y], i) => (
        <group key={i} position={[x, y, 1.9]}>
          <mesh geometry={bolt} material={boltMaterial} />
          <mesh geometry={boltHull} material={boltInk} />
        </group>
      ))}
      <mesh material={glass} position={[0, middle, -BARREL + 0.5]}>
        <planeGeometry args={[r * 2, r * 2]} />
      </mesh>
    </group>
  );
}

/** The barrel, from the hall to the glass: a dark groove, plates in half shade, and a bright lip that holds the glass. */
const BARREL_STEPS = /* glsl */ `
  tone *= .8;
  tone *= mix(1., .22, smoothstep(.02, 0., abs(across - .55) - .32));
  tone = mix(tone, tone * 2. + .12, edge(4.2, across));
  ink = max(ink, max(line(across - .22, .03, fa), max(line(across - .88, .03, fa), max(line(across - 4.2, .03, fa), line(across - 4.6, .02, fa)))));
`;

/**
 * The main floor: big polished plates with ink in the seams. The window's light lies on it as a pool
 * with a painted edge, blue dusk around it, and what is outside is faintly mirrored, blurred, where
 * the mirrored ray meets the window. Not a true mirror: a second picture would cost a draw.
 */
function Floor() {
  const material = useShader(() => ({
    uniforms: { ...outside, uWindow },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      ${steelGLSL}
      ${paintingsGLSL}
      void main(){
        vec2 p = vWorld.xz, f = max(fwidth(p), vec2(1e-5));
        vec2 cell = floor(p / 4.), at = p - cell * 4.;
        float each = hash13(vec3(cell + 40., 3.));
        float strokes = brush(p);

        // The pool of light: the round window lying on the floor.
        float pool = 1. - length((p - vec2(0., 35.)) / vec2(36., 35.5)) + (strokes - .5) * .035;
        float inside = smoothstep(-.012, .012, pool);
        // Its brightness: strongest under the window, falling off in broad steps.
        float glow = exp(-dot((p - vec2(0., 5.)) / vec2(15., 19.), (p - vec2(0., 5.)) / vec2(15., 19.)));
        // Sheen: tall soft reflections, broken from plate to plate.
        float sheen = smoothstep(.4, .75, vnoise(vec3(p.x * .2 + each * .5, p.y * .06, 2.))) * .8 + (each - .5) * .5 - .15;
        float column = vnoise(vec3(p.x * .55 + each * .4, p.y * .035, 11.)) * .6 + vnoise(vec3(p.x * 1.4, p.y * .06, 17.)) * .4;
        float k = .04 + .8 * glow + .2 * sheen + (column - .5) * .34 + (strokes - .5) * .06;
        k = mix(k, floor(k * 11. + .5) / 11., .5);
        vec3 lit = mix(vec3(.072, .092, .125), vec3(.68, .67, .58), clamp(k, 0., 1.) * clamp(k + .3, 0., 1.));
        vec3 dusk = mix(vec3(.022, .031, .055), vec3(.062, .083, .13), clamp(.35 + sheen + (strokes - .5) * .5, 0., 1.));
        vec3 c = mix(dusk, lit, inside);
        // Far from the window the pool runs out into the dusk.
        c = mix(c, dusk, max(smoothstep(20., 60., p.y), smoothstep(12., 34., abs(p.x))) * .7);
        // A warm fringe where the light ends.
        c = mix(c, vec3(.3, .17, .1), smoothstep(.028, 0., abs(pool)) * .45 * roomGlow() * smoothstep(40., 8., p.y));

        // Seams: ink, with a worn bright edge beside it. Scuffs along the strokes.
        vec2 near = min(at, 4. - at);
        float seam = max(line(near.x, .035, f.x), line(near.y, .035, f.y));
        float worn = max(line(at.x - .11, .02, f.x), line(at.y - .11, .02, f.y));
        c *= 1. + .35 * worn * inside;
        float scuff = step(.8, vnoise(vec3(p.x * .8, p.y * 7., 21.))) * step(.62, vnoise(vec3(p * .35, 5.)));
        c *= 1. - .16 * scuff;
        c = mix(c, vec3(.008, .009, .014), seam * .92);
        c = c * roomTint() * (.42 + .62 * roomGlow());

        vec3 v = normalize(vWorld - cameraPosition);
        vec3 m = vec3(v.x, -v.y, v.z);
        vec3 mirrored = vec3(0.);
        if (m.z < -.01) {
          vec3 hit = vWorld + m * (-vWorld.z / m.z);
          float seen_ = smoothstep(${WINDOW.radius.toFixed(1)}, ${(WINDOW.radius - 3).toFixed(1)}, length(hit.xy - vec2(0., ${WINDOW.middle.toFixed(1)})));
          vec3 seen = normalize(hit - cameraPosition);
          vec4 earth = earthAt(seen, 5.), nebula = nebulaAt(seen, 5.);
          mirrored = mix(earth.rgb * earth.a, nebula.rgb, nebula.a) * seen_ * (.16 + .4 * pow(1. - abs(v.y), 3.)) * exp(-vWorld.z / 40.) * (1. - seam * .8);
        }
        gl_FragColor = vec4(unfilmed(c) + mirrored, 1.);
      }`,
  }));
  return (
    <mesh material={material} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, HALL.back / 2]}>
      <planeGeometry args={[HALL.half * 2, HALL.back]} />
    </mesh>
  );
}

/** Small lights along the foot of the window, white, for the people to stand against. */
function BaseLights() {
  const geometry = useGeometry(() => new THREE.BoxGeometry(0.9, 0.08, 0.25));
  const material = useLight(1.6);
  const xs = useMemo(() => Array.from({ length: 23 }, (_, i) => -22 + i * 2), []);
  return (
    <group>
      {xs.map((x) => (
        <mesh key={x} geometry={geometry} material={material} position={[x, 0.05, 2.4]} />
      ))}
    </group>
  );
}

/** Side walls in tall dark panels with ribs, the ceiling with beams, the back wall. */
function Hall() {
  const wall = useSteel('#343d3f', PANELS);
  const dark = useSteel('#1d2224');
  const rib = useSteel('#4a5355');
  const ribs = useMemo(() => Array.from({ length: 9 }, (_, i) => 6 + i * 10), []);
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh material={wall} rotation={[0, -side * (Math.PI / 2), 0]} position={[side * HALL.half, HALL.height / 2, HALL.back / 2]}>
            <planeGeometry args={[HALL.back, HALL.height]} />
          </mesh>
          {ribs.map((z) => (
            <mesh key={z} material={rib} position={[side * (HALL.half - 1), HALL.height / 2, z]}>
              <boxGeometry args={[2, HALL.height, 1.4]} />
            </mesh>
          ))}
          {[14, 34, 50].map((y) => (
            <mesh key={y} material={dark} position={[side * (HALL.half - 0.4), y, HALL.back / 2]}>
              <boxGeometry args={[0.8, 0.6, HALL.back]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh material={dark} rotation={[Math.PI / 2, 0, 0]} position={[0, HALL.height, HALL.back / 2]}>
        <planeGeometry args={[HALL.half * 2, HALL.back]} />
      </mesh>
      {ribs.map((z) => (
        <mesh key={z} material={rib} position={[0, HALL.height - 1.2, z]}>
          <boxGeometry args={[HALL.half * 2, 2.4, 1.4]} />
        </mesh>
      ))}
      <mesh material={wall} rotation={[0, Math.PI, 0]} position={[0, HALL.height / 2, HALL.back]}>
        <planeGeometry args={[HALL.half * 2, HALL.height]} />
      </mesh>
    </group>
  );
}

/** What lights the hall through the window: Earth's blue, the ringed planet's sand, or the nebula's ember. */
const EARTH_LIGHT = new THREE.Color('#9fbcf0');
const RINGED_LIGHT = new THREE.Color('#e6c9a0');
const NEBULA_LIGHT = new THREE.Color('#f0b088');

/** Works out the window's light (`uWindow`) from what is outside. All paint in the hall reads it. */
function WindowLight() {
  useWorldFrame(() => {
    const earth = 1 - smoothstep(0.15, 0.6, outside.uTurn.value / TURN);
    const nebula = outside.uNebula.value.x * Math.min(outside.uNebula.value.y, 1);
    uWindow.value.copy(EARTH_LIGHT).multiplyScalar(earth);
    const sand = ringed.uShow.value * 0.45;
    uWindow.value.r += RINGED_LIGHT.r * sand;
    uWindow.value.g += RINGED_LIGHT.g * sand;
    uWindow.value.b += RINGED_LIGHT.b * sand;
    uWindow.value.r += NEBULA_LIGHT.r * nebula * 0.8;
    uWindow.value.g += NEBULA_LIGHT.g * nebula * 0.8;
    uWindow.value.b += NEBULA_LIGHT.b * nebula * 0.8;
  });
  return null;
}

export function Deck() {
  return (
    <group>
      <WindowLight />
      <Floor />
      <BaseLights />
      <Hall />
      <Window />
      <People />
      <Tower />
      <Astronaut />
    </group>
  );
}

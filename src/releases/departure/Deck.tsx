import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { smoothstep, useGeometry, useShader, useWorldFrame } from '../../kit';
import { outside, paintingsGLSL, TURN } from './Outside';
import { People } from './People';
import { ringed } from './RingedWorld';
import { WINDOW } from './window';

/**
 * The observation deck at the bow, where the camera stays for the whole album: at the
 * height of the middle of one huge round window (48 m across), close enough that the window fills the
 * picture and its frame shows at the sides. Dark steel, a steel frame with bolts; nothing in front of
 * the window. Far below, all over the main floor, people stand, talk and walk (People.tsx): only seen
 * when the visitor drags the view, to show how big it is. Metres; the window is in the wall z = 0.
 *
 * Greys only (see "Colour" in content-model.md): the colours are outside. Lit in the anime way, flat
 * toon bands, by the sun from above the ship and by the light of what is outside the window.
 */

/** The frame's width around the glass, and how deep the window's barrel runs into the wall. */
const FRAME = 4;
const BARREL = 5;
/** Half the hall's width, its depth behind the window, its height. */
const HALL = { half: 64, back: 90, height: 62 };

const STEEL = '#9ba3ae';
const STEEL_DARK = '#5b626c';
const WALL = '#262a31';
const WALL_DARK = '#16191e';
const LIGHT = new THREE.Color('#dfe9ff');

/** Three flat bands of light, the anime way. */
function useBands() {
  return useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array([60, 60, 60, 255, 150, 150, 150, 255, 255, 255, 255, 255]), 3, 1);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  }, []);
}

function useToon(color: string, side: THREE.Side = THREE.FrontSide) {
  const bands = useBands();
  const material = useMemo(() => new THREE.MeshToonMaterial({ color, gradientMap: bands, side }), [color, side, bands]);
  // The ringed planet's sun is strong and comes from the side: the steel takes less of it, to stay dark.
  useWorldFrame(() => {
    material.color.set(color).multiplyScalar(1 - 0.72 * ringed.uShow.value);
  });
  return material;
}

function useLight(strength: number) {
  return useMemo(() => new THREE.MeshBasicMaterial({ color: LIGHT.clone().multiplyScalar(strength) }), [strength]);
}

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
  const bolts = useMemo(() => {
    const n = 48;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * (r + 2.8), middle + Math.sin(a) * (r + 2.8)] as const;
    });
  }, [r, middle]);

  const wallMaterial = useToon(WALL);
  const steel = useToon(STEEL);
  const steelDark = useToon(STEEL_DARK);
  const barrelMaterial = useToon(STEEL_DARK, THREE.BackSide);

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
        <mesh key={i} geometry={bolt} material={steel} position={[x, y, 1.9]} />
      ))}
      <mesh material={glass} position={[0, middle, -BARREL + 0.5]}>
        <planeGeometry args={[r * 2, r * 2]} />
      </mesh>
    </group>
  );
}

/**
 * The main floor: dark, polished, what is outside mirrored in it, blurred, where the mirrored ray
 * meets the window, strongest near the window. Not a true mirror: a second picture would cost a draw.
 */
function Floor() {
  const material = useShader(() => ({
    uniforms: { ...outside, uWindow },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      uniform vec3 uWindow;
      ${paintingsGLSL}
      void main(){
        vec2 cell = abs(fract(vWorld.xz / 4.) - .5);
        float seam = smoothstep(.485, .495, max(cell.x, cell.y));
        vec3 col = mix(vec3(.045, .05, .06), vec3(.02, .022, .028), seam);
        // The window's light lying on the floor in front of it.
        float near = exp(-vWorld.z / 22.) * smoothstep(${(WINDOW.radius + 8).toFixed(1)}, 0., abs(vWorld.x));
        col += uWindow * .16 * near;
        vec3 v = normalize(vWorld - cameraPosition);
        vec3 m = vec3(v.x, -v.y, v.z);
        if (m.z < -.01) {
          vec3 hit = vWorld + m * (-vWorld.z / m.z);
          float inside = smoothstep(${WINDOW.radius.toFixed(1)}, ${(WINDOW.radius - 3).toFixed(1)}, length(hit.xy - vec2(0., ${WINDOW.middle.toFixed(1)})));
          vec3 seen = normalize(hit - cameraPosition);
          vec4 earth = earthAt(seen, 5.), nebula = nebulaAt(seen, 5.);
          vec3 outside = mix(earth.rgb * earth.a, nebula.rgb, nebula.a);
          float polish = (.25 + .45 * pow(1. - abs(v.y), 3.)) * exp(-vWorld.z / 40.);
          col += outside * inside * polish * (1. - seam * .6);
        }
        gl_FragColor = vec4(col, 1.);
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
  const wall = useToon(WALL);
  const dark = useToon(WALL_DARK);
  const rib = useToon(STEEL_DARK);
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

/** The light through the window, its colour and strength: Earth's blue, the ringed planet's sand, or the nebula's ember. The floor takes it too. */
const uWindow = { value: new THREE.Color() };
const EARTH_LIGHT = new THREE.Color('#9fbcf0');
const RINGED_LIGHT = new THREE.Color('#e6c9a0');
const NEBULA_LIGHT = new THREE.Color('#f0b088');

/** The window's light on the hall, from below the middle: the barrel and the bevels catch it. */
function WindowLight() {
  const light = useRef<THREE.DirectionalLight>(null!);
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
    light.current.color.copy(uWindow.value);
  });
  return <directionalLight ref={light} position={[0, -0.45, -1]} intensity={1.4} />;
}

export function Deck() {
  return (
    <group>
      <WindowLight />
      <Floor />
      <BaseLights />
      <Hall />
      <Window />
      <People light={uWindow} />
    </group>
  );
}

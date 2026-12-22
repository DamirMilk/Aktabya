import { useEffect } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, useShader } from '../../kit';

/**
 * What is outside the window, drawn into the sky (always infinitely far, like `Sky`): paintings
 * (`public/pictures/departure/`, made by Damir) that move, and live stars around them.
 *
 * A painting is laid flat across the window, `half` wide to each side (a tangent: 1 is 45 degrees).
 * Its map (`tools/pictures/bake.py`) says which way each spot flows and how near it is: the picture
 * is pushed along the flow, in two overlapping turns that fade into each other so it never jumps
 * back, and near parts grow faster than far ones as the ship flies in.
 *
 * `outside`'s numbers come from where the camera is along the songs (Scene.tsx).
 */

/** The numbers the scene moves. Shared by every material that shows the outside. */
export const outside = {
  /** Seconds the paintings have been flowing. */
  uLife: { value: 0 },
  /** Radians the ship has pitched up, away from Earth. */
  uTurn: { value: 0 },
  /** Earth's size: 1 as painted. */
  uEarth: { value: 1 },
  /** The nebula: how much it shows (0 to 1), its size, and how much faster its near parts grow. */
  uNebula: { value: new THREE.Vector3(0, 1, 0) },
  /** 0 still, 1 cruising. */
  uSpeed: { value: 0 },
  /** How far the stars have streamed, added up from the speed, so a change of speed never jumps. */
  uFlow: { value: 0 },
  tEarth: { value: null as THREE.Texture | null },
  tEarthMap: { value: null as THREE.Texture | null },
  tNebula: { value: null as THREE.Texture | null },
  tNebulaMap: { value: null as THREE.Texture | null },
};

/** How far the ship pitches up, radians: Earth sinks out of the window entirely. Up, because the painting has an edge at its sides but only dark sky at its top. */
export const TURN = 1.5;

/** Fetches the paintings while the scene is there, and frees them after. */
function usePaintings() {
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const load = (slot: { value: THREE.Texture | null }, file: string, colour: boolean) => {
      const t = loader.load(`/pictures/departure/${file}`);
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      slot.value = t;
      return () => {
        t.dispose();
        if (slot.value === t) slot.value = null;
      };
    };
    const free = [
      load(outside.tEarth, 'earth.webp', true),
      load(outside.tEarthMap, 'earth-map.png', false),
      load(outside.tNebula, 'gargantuan-nebula.webp', true),
      load(outside.tNebulaMap, 'gargantuan-nebula-map.png', false),
    ];
    return () => free.forEach((f) => f());
  }, []);
}

/**
 * For every shader that shows the outside (the deck's floor mirrors it): `earthAt` and `nebulaAt`
 * give a direction's colour and how much of it the painting covers. `blur` is a mip level.
 */
export const paintingsGLSL = /* glsl */ `
uniform float uLife, uTurn, uEarth;
uniform vec3 uNebula;
uniform sampler2D tEarth, tEarthMap, tNebula, tNebulaMap;

// A direction on the ship, in space: the ship pitched up by uTurn.
vec3 toSpace(vec3 d){
  float c = cos(uTurn), s = sin(uTurn);
  return vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z);
}

// The light that the compositor's film curve turns back into this colour, so a painting comes out as painted.
vec3 unfilmed(vec3 c){
  c = min(c, vec3(.97));
  vec3 a = 2.51 - 2.43 * c, b = .03 - .59 * c;
  return (sqrt(b * b + .56 * a * c) - b) / (2. * a);
}

// A painting pushed along its map's flow, \`reach\` of its width over \`period\` seconds, and by \`push\`.
vec3 flowing(sampler2D picture, sampler2D map, vec2 uv, float reach, float period, float blur, vec2 push){
  vec2 flow = (textureLod(map, uv, 0.).rg * 255. - 128.) / 127. * reach + push;
  float t = uLife / period;
  float a = fract(t), b = fract(t + .5);
  vec3 one = textureLod(picture, uv - flow * (a - .5), blur).rgb;
  vec3 two = textureLod(picture, uv - flow * (b - .5), blur).rgb;
  return mix(one, two, abs(1. - 2. * a));
}

vec4 earthAt(vec3 ship, float blur){
  vec3 d = toSpace(ship);
  if (d.z > -.05) return vec4(0.);
  // It shrinks towards a point just under the horizon, so the horizon stays in the window when near.
  vec2 uv = vec2(.5, .6) + (d.xy / -d.z / (2. * .88) - vec2(0., .1)) / uEarth;
  float cover = smoothstep(1., .9, uv.y) * step(0., uv.y);
  if (cover <= 0.) return vec4(0.);
  // Its face keeps drawing together towards the horizon, without end: the ship is always backing
  // off, also when the painting itself has little room left to shrink. The horizon stays put.
  vec2 away = (vec2(.5, .6) - uv) * .2 * smoothstep(.62, .4, uv.y);
  return vec4(unfilmed(flowing(tEarth, tEarthMap, uv, .02, 14., blur, away)), cover);
}

// Where nebulaAt last looked: on the window, rolled with the ship, and on the painting (-1 to 1).
vec2 nebulaP, nebulaQ;

vec4 nebulaAt(vec3 ship, float blur){
  if (uNebula.x <= 0. || ship.z > -.05) return vec4(0.);
  float roll = uLife * .022, c = cos(roll), s = sin(roll);
  nebulaP = mat2(c, s, -s, c) * ship.xy / -ship.z / .95;
  vec2 p = nebulaP / uNebula.y;
  // Near parts are bigger than far ones: found by looking again where the last guess landed.
  vec2 q = p;
  for (int i = 0; i < 3; i++) q = p / (1. + uNebula.z * textureLod(tNebulaMap, .5 + .5 * q, 2.).b);
  // Far off, its edge melts into the dark; filling the window, it covers all of it.
  nebulaQ = q;
  float cover = smoothstep(1., mix(.3, .8, smoothstep(.3, 1., uNebula.y)), length(q)) * uNebula.x;
  if (cover <= 0.) return vec4(0.);
  float lod = blur + max(0., -log2(uNebula.y));
  return vec4(unfilmed(flowing(tNebula, tNebulaMap, .5 + .5 * q, .075, 11., lod, vec2(0.))), cover);
}
`;

export function Outside() {
  usePaintings();
  const material = useShader(
    () => ({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...outside },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform float uSpeed, uFlow;
        ${atmosphereGLSL}
        ${paintingsGLSL}
        const vec3 STAR = vec3(.8, .88, 1.);

        // Still stars, fixed in space: they swing past as the ship turns.
        float stars(vec3 d, float scale, float amount){
          vec3 p = d * scale, i = floor(p), f = fract(p) - .5;
          float h = hash13(i);
          vec3 o = vec3(hash13(i + 7.1), hash13(i + 13.7), hash13(i + 29.3)) - .5;
          return step(1. - amount, h) * smoothstep(.16, 0., length(f - o * .6)) * (.35 + .65 * hash13(i + 3.3));
        }

        // Stars streaming out of the point the ship flies towards (-z on the ship). Laid out on a grid
        // around that point, in angle and in the log of the distance from it, which moves outward
        // with the flow: far stars creep near the middle and rush past at the edges, as in flight.
        // Each is drawn back towards the middle by its streak, longer the faster the ship goes.
        vec3 streaming(vec3 d){
          float c = -d.z;
          if (c < .02) return vec3(0.);
          float theta = acos(min(c, 1.));
          float u = log(tan(theta * .5) + 1e-5);
          float phi = atan(d.y, d.x);
          vec3 col = vec3(0.);
          for (int l = 0; l < 2; l++) {
            float layer = float(l);
            float columns = l == 0 ? 150. : 70.;
            float rows = l == 0 ? 7. : 3.5;
            vec2 g = vec2(phi / 6.2831853 * columns, u * rows - uFlow * rows * (l == 0 ? .7 : 1.));
            vec2 cell = floor(g), f = fract(g);
            if (hash13(vec3(cell, layer)) < .74) continue;
            vec2 o = vec2(.2 + .6 * hash13(vec3(cell, layer + 7.)), .3 + .6 * hash13(vec3(cell, layer + 13.)));
            float len = min(uSpeed * (.35 + .5 * hash13(vec3(cell, layer + 3.))), o.y - .05);
            float along = clamp(f.y - o.y, -len, 0.);
            float across = sin(theta) * length(vec2((f.x - o.x) * 6.2831853 / columns, (f.y - o.y - along) / rows));
            float tail = len > 0. ? 1. + along / len * .8 : 1.;
            float b = smoothstep(.0032, .0006, across) * tail * (.4 + .6 * hash13(vec3(cell, layer + 5.)));
            col += STAR * b * smoothstep(-3.2, -1., u) * (l == 0 ? 1.1 : 1.8);
          }
          // Faint gas flowing past, only at speed and where no painting is.
          if (uNebula.x < 1.) {
            float gas = fbm(vec3(cos(phi) * 1.6, sin(phi) * 1.6, u * 1.3 - uFlow * .9));
            col += vec3(.03, .07, .22) * smoothstep(.55, .8, gas) * min(uSpeed, 1.) * smoothstep(-3.5, -.8, u) * (1. - uNebula.x);
          }
          return col;
        }

        // What makes the nebula live, once the ship is in it: light wandering through the gas, flashes
        // deep inside it, and banks of gas cut from the same painting, coming out of the gap and
        // rushing past, each turned its own way.
        vec3 alive(vec3 col){
          float in_ = smoothstep(.45, 1., uNebula.y);
          float lit = smoothstep(.02, .25, dot(col, vec3(.3, .6, .1)));
          float wander = fbm(vec3(nebulaQ * 2.6 - normalize(nebulaQ + 1e-4) * uLife * .12, uLife * .16));
          col *= mix(1., mix(.45, 2.1, smoothstep(.32, .66, wander)), lit * in_);

          for (int i = 0; i < 2; i++) {
            float t = uLife / (i == 0 ? 2.3 : 3.7) + float(i) * .4, id = floor(t), f = fract(t);
            vec3 key = vec3(id, float(i), 5.);
            if (id < 1. || hash13(key) < .35) continue;
            float a = 6.2831853 * hash13(key + 11.);
            vec2 at = vec2(cos(a), sin(a)) * mix(.35, .75, hash13(key + 23.));
            float flicker = exp(-f * 6.) + .7 * exp(-abs(f - .22) * 26.);
            col *= 1. + 5. * flicker * exp(-dot(nebulaQ - at, nebulaQ - at) / .05) * in_;
          }

          for (int i = 0; i < 4; i++) {
            float t = uLife / 9. + float(i) * .25, id = floor(t), f = fract(t);
            float size = .55 * exp(2.6 * f);
            float a = 6.2831853 * hash13(vec3(id, float(i), 41.)), c = cos(a), s = sin(a);
            vec2 q = mat2(c, s, -s, c) * nebulaP / size;
            vec2 uv = .5 + .5 * (vec2(c, s) * .45 + q * .5);
            vec3 bank = unfilmed(textureLod(tNebula, uv, 1. + 1.5 * f).rgb);
            float thick = smoothstep(.03, .3, dot(bank, vec3(.3, .6, .1)));
            float way = smoothstep(.1, .5, length(nebulaP));
            float shape = smoothstep(1.5, .7, length(q));
            col = mix(col, bank * 1.15, thick * way * shape * smoothstep(0., .3, f) * smoothstep(1., .6, f) * .75 * in_);
          }
          return col;
        }

        void main(){
          vec3 ship = normalize(vDir);
          vec4 earth = earthAt(ship, 0.);
          vec4 nebula = nebulaAt(ship, 0.);
          if (nebula.a > 0. && uLife > 0. && uNebula.y > .45) nebula.rgb = alive(nebula.rgb);

          vec3 col = vec3(0.);
          float still = 1. - smoothstep(.1, .6, uSpeed);
          if (still > 0. && earth.a < 1.) {
            vec3 space = toSpace(ship);
            col += STAR * (stars(space, 90., .03) * 1.6 + stars(space, 170., .035) * .8) * still;
          }
          vec3 flying = uSpeed > 0. ? streaming(ship) * smoothstep(0., .25, uSpeed) : vec3(0.);
          col = mix(col, earth.rgb, earth.a);
          col = mix(col + flying, nebula.rgb, nebula.a);
          // Inside the nebula the stars pass in front of its dark parts, not of its lit gas.
          col += flying * mix(1., .3, smoothstep(.5, 1., uNebula.y)) * nebula.a * smoothstep(.16, .02, dot(nebula.rgb, vec3(.3, .6, .1)));
          gl_FragColor = vec4(col, 1.);
        }`,
    }),
    [],
  );

  return (
    <mesh material={material} frustumCulled={false} renderOrder={-900}>
      <sphereGeometry args={[1, 64, 32]} />
    </mesh>
  );
}

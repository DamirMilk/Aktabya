import { useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, useGeometry, useShader, useWorldFrame } from '../../kit';
import { edgeGLSL, unfilmedGLSL } from './paint';

/**
 * The ringed planet and its moon as an anime background painter would do them: flat bands of paint
 * with hard, brushed edges, and a night side in warm brown where the bands still show. The kit's
 * `Planet` is the photographic one; this one is Departure's own, so other worlds keep theirs.
 */

const RING = { inner: 1.35, outer: 2.35 };
const TILT: [number, number, number] = [0.42, 0, -0.32];

const ballVertex = /* glsl */ `
  varying vec3 vLocal, vNormalW, vRay;
  void main(){
    vLocal = normalize(position);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.);
    vRay = w.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

export function PaintedPlanet({ radius }: { radius: number }) {
  const ball = useRef<THREE.Mesh>(null!);

  const paint = useShader(() => ({
    uniforms: {
      uBrown: { value: new THREE.Color('#6b3c1b') },
      uOchre: { value: new THREE.Color('#a86d30') },
      uSand: { value: new THREE.Color('#cfa262') },
      uCream: { value: new THREE.Color('#e8cd9c') },
      uWhite: { value: new THREE.Color('#f3e5c8') },
    },
    vertexShader: ballVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal, vNormalW, vRay;
      uniform vec3 uBrown, uOchre, uSand, uCream, uWhite;
      ${atmosphereGLSL}
      ${unfilmedGLSL}
      ${edgeGLSL}
      void main(){
        vec3 p = vLocal, n = normalize(vNormalW), d = normalize(vRay);
        // Where the bands run, bent by slow storms; and the brush's hairs, long along the bands.
        float storm = fbm(vec3(p.x * 2.1, p.y * 5.5, p.z * 2.1) + 3. + uTime * .004);
        float y = p.y + (storm - .48) * .2;
        float hairs = vnoise(vec3(p.x * 4.5, y * 58., p.z * 4.5)) * .6 + vnoise(vec3(p.x * 11., y * 130., p.z * 11.)) * .4;
        float t = vnoise(vec3(2.7, y * 6.5, 1.3)) * .55 + vnoise(vec3(7.1, y * 15., 4.2)) * .45;
        t += (hairs - .5) * .24 + (storm - .48) * .34 + .12 * smoothstep(-.35, .45, p.y);

        // Laid on in flat coats, each with a dry edge.
        vec3 c = mix(uBrown, uOchre, smoothstep(.2, .25, t));
        c = mix(c, uSand, smoothstep(.31, .37, t));
        c = mix(c, uCream, smoothstep(.41, .48, t));
        c = mix(c, uWhite, smoothstep(.6, .68, t));
        c *= .93 + .12 * hairs;

        // Day into night in two brushed steps; the night is warm, its bands still there.
        float sun = dot(n, uSunDir) + (hairs - .5) * .035 + (storm - .48) * .16;
        vec3 night = c * c * vec3(.05, .042, .042) + vec3(.004, .003, .0035);
        vec3 dusk = c * vec3(.42, .27, .2);
        c = mix(night, dusk, smoothstep(.0, .09, sun));
        c = mix(c, c / vec3(.42, .27, .2), smoothstep(.08, .24, sun));

        // Air: a thin pale rim on the sunlit side.
        float rim = pow(1. - max(dot(n, -d), 0.), 3.5);
        c = mix(c, vec3(.93, .8, .74), rim * .7 * smoothstep(-.1, .5, dot(n, uSunDir)));
        gl_FragColor = vec4(unfilmed(c), 1.);
      }`,
  }));

  const halo = useShader(() => ({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: ballVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal, vNormalW, vRay; uniform vec3 uSunDir;
      void main(){
        vec3 n = normalize(vNormalW);
        float rim = pow(clamp(dot(n, normalize(vRay)) * 2.4, 0., 1.), 3.);
        gl_FragColor = vec4(vec3(.85, .5, .42) * rim * smoothstep(-.3, .7, dot(n, uSunDir)), 1.);
      }`,
  }));

  const ringShape = useGeometry(() => new THREE.RingGeometry(RING.inner, RING.outer, 180, 1));
  const ring = useShader(() => ({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color('#e2cfa9') }, uRadius: { value: radius } },
    vertexShader: /* glsl */ `
      varying vec3 vLocal, vWorld, vCenter;
      void main(){
        vLocal = position;
        vCenter = modelMatrix[3].xyz;
        vec4 w = modelMatrix * vec4(position, 1.);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal, vWorld, vCenter;
      uniform vec3 uColor; uniform float uRadius;
      ${atmosphereGLSL}
      ${unfilmedGLSL}
      void main(){
        float r = length(vLocal.xy);
        float k = (r - ${RING.inner.toFixed(2)}) / ${(RING.outer - RING.inner).toFixed(2)};
        vec2 way = vLocal.xy / r;
        // Strokes that run along the ring and thin out here and there, as the brush ran dry.
        float wander = (vnoise(vec3(way * 2.2, k * 5.)) - .5) * .012;
        float wide = vnoise(vec3((k + wander) * 24., 1.5, 0.));
        float hairs = vnoise(vec3((k + wander) * 105., way * 1.7));
        float a = .62 + .38 * wide * (.6 + .4 * hairs);
        // The gap, drawn a little unevenly.
        a *= 1. - .88 * smoothstep(.028, .008, abs(k + wander - .62));
        a *= smoothstep(0., .05, k) * smoothstep(1., .93, k);
        vec3 c = uColor * (.74 + .24 * wide + .07 * step(.55, hairs));
        // The planet's shadow across it: warm and dark, not black.
        vec3 rel = vWorld - vCenter;
        float along = dot(rel, uSunDir);
        float off = length(rel - uSunDir * along);
        float lit = along > 0. ? 1. : smoothstep(uRadius * .985, uRadius * 1.015, off + (hairs - .5) * uRadius * .05);
        c *= mix(vec3(.09, .065, .055), vec3(1.), lit);
        gl_FragColor = vec4(unfilmed(c), a);
      }`,
  }));

  useWorldFrame(({ dt }) => {
    ball.current.rotation.y += dt * 0.006;
  });

  return (
    <group rotation={TILT}>
      <mesh ref={ball} material={paint}>
        <sphereGeometry args={[radius, 128, 96]} />
      </mesh>
      <mesh material={halo}>
        <sphereGeometry args={[radius * 1.09, 96, 64]} />
      </mesh>
      <mesh geometry={ringShape} material={ring} rotation={[Math.PI / 2, 0, 0]} scale={radius} />
    </group>
  );
}

/** Its moon: blue-grey, craters as round dabs with a lit lip, the dark side still visible. */
export function PaintedMoon({ position, radius }: { position: [number, number, number]; radius: number }) {
  const paint = useShader(() => ({
    vertexShader: ballVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal, vNormalW, vRay;
      ${atmosphereGLSL}
      ${unfilmedGLSL}
      ${edgeGLSL}
      void main(){
        vec3 p = vLocal, n = normalize(vNormalW);
        float tone = edge(.5, vnoise(p * 2.4 + 8.) * .8 + vnoise(p * 6. + 3.) * .2);
        vec3 c = mix(vec3(.3, .35, .45), vec3(.46, .51, .6), tone);
        for (int l = 0; l < 2; l++) {
          float scale = l == 0 ? 1.9 : 4.;
          vec3 q = p * scale + float(l) * 19.;
          vec3 cell = floor(q);
          for (int i = 0; i < 27; i++) {
            vec3 at = cell + vec3(i % 3, (i / 3) % 3, i / 9) - 1.;
            vec3 o = q - at - vec3(hash13(at), hash13(at + 57.), hash13(at + 113.));
            float size = .1 + .24 * hash13(at + 7.);
            float r = length(o) / size;
            if (r > 1.25) continue;
            c = mix(c, vec3(.62, .69, .78), (1. - edge(1.16, r)) * edge(.95, r) * .8);
            c = mix(c, vec3(.17, .2, .28), (1. - edge(.95, r)) * .7);
          }
        }
        float sun = dot(n, uSunDir) + (vnoise(p * 9.) - .5) * .14;
        c *= mix(vec3(.11, .12, .2), vec3(1.3), edge(.12, sun));
        gl_FragColor = vec4(unfilmed(c), 1.);
      }`,
  }));
  return (
    <mesh material={paint} position={position}>
      <sphereGeometry args={[radius, 48, 32]} />
    </mesh>
  );
}

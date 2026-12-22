import { useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useWorldFrame } from '../engine/World';
import { useGeometry, useShader } from './useShader';

interface Props {
  position: [number, number, number];
  radius: number;
  /** From dark to light. */
  colors: [string, string, string];
  /** 'gas' has bands and storms, 'rock' has continents and craters of light and dark. */
  surface?: 'gas' | 'rock';
  /** Thin glow of air around the edge. */
  air?: string;
  ring?: { color: string; inner: number; outer: number };
  tilt?: [number, number, number];
  /** How much of the sky lies in front of it: 0 in space, about 0.5 for a moon seen by day. */
  veil?: number;
  seed?: number;
}

/** A planet or moon, lit by the sun of the release. Not affected by fog. */
export function Planet({ position, radius, colors, surface = 'gas', air, ring, tilt = [0, 0, 0], veil = 0, seed = 0 }: Props) {
  const ball = useRef<THREE.Mesh>(null!);

  const material = useShader(
    () => ({
      uniforms: {
        uA: { value: new THREE.Color(colors[0]) },
        uB: { value: new THREE.Color(colors[1]) },
        uC: { value: new THREE.Color(colors[2]) },
        uAir: { value: new THREE.Color(air ?? '#000000') },
        uGas: { value: surface === 'gas' },
        uVeil: { value: veil },
        uSeed: { value: seed },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocal, vNormalW, vRay;
        void main(){
          vLocal = normalize(position);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 w = modelMatrix * vec4(position, 1.);
          vRay = w.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLocal, vNormalW, vRay;
        uniform vec3 uA, uB, uC, uAir; uniform bool uGas; uniform float uVeil, uSeed;
        ${atmosphereGLSL}
        void main(){
          vec3 p = vLocal, n = normalize(vNormalW), d = normalize(vRay);
          float t;
          if (uGas) {
            vec3 q = vec3(p.x, p.y * 3.5, p.z) * 2.2 + uSeed;
            float swirl = fbm(q + fbm(q * 1.8 + uTime * .004) * 1.1);
            t = fbm(vec3(p.y * 7. + swirl * 1.3, uSeed, swirl * .7)) * 1.25 + (swirl - .5) * .35;
          } else {
            float land = fbm(p * 2.3 + uSeed);
            t = smoothstep(.36, .62, land) * .6 + fbm(p * 9. + uSeed) * .55 - .08;
          }
          vec3 c = mix(uA, uB, smoothstep(.2, .55, t));
          c = mix(c, uC, smoothstep(.52, .85, t));
          float sun = dot(n, uSunDir);
          float day = smoothstep(-.12, .55, sun);
          c *= uSunColor * day * 1.9 + .006;
          float edge = pow(1. - max(dot(n, -d), 0.), 2.6);
          c += uAir * edge * (smoothstep(-.35, .5, sun) * 1.6);
          c = mix(c, skyColor(normalize(vec3(d.x, max(d.y, 0.), d.z))) + c * .55, uVeil);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
    [surface, air, veil, seed, ...colors],
  );

  const halo = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uAir: { value: new THREE.Color(air ?? '#000000') }, uVeil: { value: veil } },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW, vRay;
        void main(){
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 w = modelMatrix * vec4(position, 1.);
          vRay = w.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vNormalW, vRay; uniform vec3 uAir, uSunDir; uniform float uVeil;
        void main(){
          vec3 n = normalize(vNormalW);
          float rim = pow(clamp(dot(n, normalize(vRay)) * 2.4, 0., 1.), 3.);
          gl_FragColor = vec4(uAir * rim * smoothstep(-.5, .6, dot(n, uSunDir)) * (1. - uVeil), 1.);
        }`,
    }),
    [air, veil],
  );

  const ringGeometry = useGeometry(() => new THREE.RingGeometry(ring?.inner ?? 1, ring?.outer ?? 2, 180, 1), [ring?.inner, ring?.outer]);
  const ringMaterial = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(ring?.color ?? '#ffffff') },
        uInner: { value: ring?.inner ?? 1 },
        uOuter: { value: ring?.outer ?? 2 },
        uRadius: { value: radius },
        uVeil: { value: veil },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocal, vWorld, vCenter;
        void main(){
          vLocal = position;
          // From the matrix, so the shadow is right for a planet that moves too.
          vCenter = modelMatrix[3].xyz;
          vec4 w = modelMatrix * vec4(position, 1.);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLocal, vWorld, vCenter;
        uniform vec3 uColor; uniform float uInner, uOuter, uRadius, uVeil;
        ${atmosphereGLSL}
        void main(){
          float k = (length(vLocal.xy) - uInner) / (uOuter - uInner);
          float bands = .35 + .65 * vnoise(vec3(k * 26., 1.5, 0.)) * (.55 + .45 * vnoise(vec3(k * 110., 7., 0.)));
          bands *= 1. - .85 * smoothstep(.03, .0, abs(k - .62));
          float a = bands * smoothstep(0., .06, k) * smoothstep(1., .9, k);
          // Shadow of the planet on its ring.
          vec3 rel = vWorld - vCenter;
          float along = dot(rel, uSunDir);
          float off = length(rel - uSunDir * along);
          float lit = along > 0. ? 1. : smoothstep(uRadius * .97, uRadius * 1.03, off);
          gl_FragColor = vec4(uColor * uSunColor * (lit * 1.1 + .01), a * (1. - uVeil * .6));
        }`,
    }),
    [ring?.color, ring?.inner, ring?.outer, radius, veil],
  );

  useWorldFrame(({ dt }) => {
    ball.current.rotation.y += dt * 0.006;
  });

  return (
    <group position={position} rotation={tilt}>
      <mesh ref={ball} material={material}>
        <sphereGeometry args={[radius, 128, 96]} />
      </mesh>
      {air && (
        <mesh material={halo}>
          <sphereGeometry args={[radius * 1.09, 96, 64]} />
        </mesh>
      )}
      {ring && <mesh geometry={ringGeometry} material={ringMaterial} rotation={[Math.PI / 2, 0, 0]} scale={radius} />}
    </group>
  );
}

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useWorldFrame } from '../engine/World';
import { useShader } from './useShader';

interface Props {
  /** Centre and size of each bank. */
  banks: { position: [number, number, number]; size: [width: number, height: number] }[];
  opacity?: number;
}

/** Soft layers of mist you fly through. They take the colour of the sky behind them. */
export function Mist({ banks, opacity = 0.5 }: Props) {
  const group = useRef<THREE.Group>(null!);
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uOpacity: { value: opacity } },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vRay; varying float vSeed;
        void main(){
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.);
          vSeed = modelMatrix[3].z * .37 + modelMatrix[3].x * .11;
          vRay = w.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vRay; varying float vSeed;
        uniform float uOpacity;
        ${atmosphereGLSL}
        void main(){
          vec2 p = vUv - .5;
          float shape = smoothstep(.5, .08, length(p));
          float n = fbm(vec3(vUv * vec2(4.5, 2.2) + vec2(uTime * .025, 0.), vSeed + uTime * .03));
          float a = shape * smoothstep(.22, .72, n) * uOpacity;
          // Thin out right in front of the lens, so flying through one is soft.
          float dist = length(vRay);
          a *= smoothstep(4., 45., dist);
          vec3 d = vRay / dist;
          gl_FragColor = vec4(skyColor(normalize(vec3(d.x, max(d.y, 0.), d.z))), a);
        }`,
    }),
    [opacity],
  );
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  useWorldFrame(({ camera }) => {
    for (const bank of group.current.children) {
      bank.rotation.y = Math.atan2(camera.position.x - bank.position.x, camera.position.z - bank.position.z);
    }
  });

  return (
    <group ref={group}>
      {banks.map((b, i) => (
        <mesh key={i} position={b.position} scale={[b.size[0], b.size[1], 1]} geometry={geometry} material={material} />
      ))}
    </group>
  );
}

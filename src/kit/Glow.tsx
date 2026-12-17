import { useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { useGeometry, useShader } from './useShader';

interface Props {
  position: [number, number, number];
  color?: string;
  /** A window of this width and height. Without it, a round lamp. */
  pane?: [width: number, height: number];
  /** Which way the window looks, in radians around the vertical. 0 is towards +z. */
  heading?: number;
  /** Size of the soft light around it, in metres. */
  halo?: number;
  strength?: number;
  /** 0 is electric, 1 an open fire. */
  flicker?: number;
}

/**
 * A lit window or a lamp. Not a real light, so it costs almost nothing and may live in a Zone
 * (see Zone for why real lights may not).
 */
export function Glow({ position, color = '#ffb45e', pane, heading = 0, halo = 5, strength = 1, flicker = 0.3 }: Props) {
  const plane = useGeometry(() => new THREE.PlaneGeometry(2, 2));
  const lamp = useGeometry(() => new THREE.SphereGeometry(0.14, 14, 10));
  const bright = useMemo(() => new THREE.Color(color).multiplyScalar(4.5 * strength), [color, strength]);
  const uniforms = () => ({
    uColor: { value: new THREE.Color(color) },
    uHalo: { value: halo },
    uStrength: { value: strength },
    uFlicker: { value: flicker },
    uFace: { value: new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)) },
    uPane: { value: pane ? 1 : 0 },
  });
  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: uniforms(),
      vertexShader: /* glsl */ `
        uniform float uHalo;
        varying vec2 vAt; varying vec3 vRay;
        void main(){
          vAt = position.xy;
          vec4 mv = viewMatrix * vec4(modelMatrix[3].xyz, 1.);
          vRay = (vec4(mv.xyz, 0.) * viewMatrix).xyz;
          // Towards the camera, so the wall around the window does not cut it in half.
          mv.xyz *= 1. - min(.5, uHalo * .5 / max(1., length(mv.xyz)));
          mv.xy += position.xy * uHalo * .5 * (length(mv.xyz) / max(1., length(vRay)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vRay;
        uniform vec3 uColor, uFace; uniform float uStrength, uFlicker, uPane;
        ${atmosphereGLSL}
        void main(){
          float r = length(vAt), dist = length(vRay);
          float a = exp(-r * r * 9.) * .5 + exp(-r * 3.4) * .3;
          a *= smoothstep(1., .5, r);
          a *= 1. + uFlicker * (vnoise(vec3(uTime * 2.2, vRay.x * 0., 3.)) - .5);
          // A window shines forwards only.
          a *= mix(1., smoothstep(-.1, .35, dot(uFace, -vRay / dist)), uPane);
          gl_FragColor = vec4(uColor * a * uStrength * exp(-dist * uFogDensity * .5), 1.);
        }`,
    }),
    [color, halo, strength, flicker, heading, !!pane],
  );
  return (
    <group position={position}>
      {pane ? (
        <mesh geometry={plane} rotation={[0, heading, 0]} scale={[pane[0] / 2, pane[1] / 2, 1]}>
          <meshBasicMaterial color={bright} />
        </mesh>
      ) : (
        <mesh geometry={lamp}>
          <meshBasicMaterial color={bright} />
        </mesh>
      )}
      <mesh geometry={plane} material={material} frustumCulled={false} />
    </group>
  );
}

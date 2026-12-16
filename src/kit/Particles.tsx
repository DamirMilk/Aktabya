import * as THREE from 'three';
import { random } from './noise';
import { useGeometry, useShader } from './useShader';

interface Props {
  count?: number;
  /** Size of the box they float in. It travels with the camera, so there is always some around. */
  box?: [number, number, number];
  color: string;
  /** Size in metres. */
  size?: number;
  /** Metres per second. [0, -1, 0] is snow, [3, 0, 0] is blowing dust. */
  drift?: [number, number, number];
  opacity?: number;
  /** Adds light instead of covering, for sparks, fireflies and stars. */
  glow?: boolean;
}

/** Dust, snow, sparks, fireflies: the small stuff that gives air some depth. */
export function Particles({
  count = 600,
  box = [80, 40, 80],
  color,
  size = 0.12,
  drift = [0.4, 0.1, 0],
  opacity = 0.7,
  glow = false,
}: Props) {
  const geometry = useGeometry(() => {
    const rand = random(count + 17);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).map(() => rand()), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(count).map(() => rand()), 1));
    return g;
  }, [count]);

  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uBox: { value: new THREE.Vector3(...box) },
        uDrift: { value: new THREE.Vector3(...drift) },
        uColor: { value: new THREE.Color(color) },
        uPointSize: { value: size },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform vec3 uBox, uDrift; uniform float uPointSize, uTime;
        varying float vFade;
        void main(){
          vec3 p = position * uBox + uDrift * uTime * (.6 + .8 * seed);
          p += vec3(sin(uTime * .5 + seed * 60.), sin(uTime * .37 + seed * 90.), cos(uTime * .43 + seed * 30.)) * .6;
          p = mod(p - cameraPosition, uBox) - uBox * .5;
          float d = length(p);
          vFade = smoothstep(.5, .3, max(max(abs(p.x) / uBox.x, abs(p.y) / uBox.y), abs(p.z) / uBox.z)) * smoothstep(.5, 4., d);
          vFade *= .5 + .5 * sin(uTime * (.6 + seed) + seed * 50.);
          vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uPointSize * (.5 + seed) * projectionMatrix[1][1] * 500. / -mv.z, 1., 40.);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uOpacity; varying float vFade;
        void main(){
          float a = smoothstep(.5, 0., length(gl_PointCoord - .5));
          gl_FragColor = vec4(uColor, a * a * vFade * uOpacity);
        }`,
    }),
    [color, size, opacity, glow, ...box, ...drift],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

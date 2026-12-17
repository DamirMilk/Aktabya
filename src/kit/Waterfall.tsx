import * as THREE from 'three';
import { atmosphereGLSL } from '../engine/atmosphere';
import { Smoke } from './Smoke';
import { useGeometry, useShader } from './useShader';

interface Props {
  /** Middle of the edge it falls from. */
  position: [number, number, number];
  /** Metres it falls. */
  height: number;
  /** Width at the top. It spreads out a little on the way down. */
  width: number;
  /** Which way it falls, in radians around the vertical. 0 is towards +z. */
  heading?: number;
  /** How far from the foot of the edge it lands. */
  reach?: number;
  color?: string;
  /** 1 is how fast water really falls. A little less looks bigger. */
  speed?: number;
  /** How much spray hangs around the foot, 0 to 1. */
  spray?: number;
}

const SHEETS = 3;

/** Water falling down a cliff: a few thin sheets behind each other that tear into threads, and spray. */
export function Waterfall({ position, height, width, heading = 0, reach = height * 0.12, color = '#cdd6d4', speed = 0.75, spray = 1 }: Props) {
  const geometry = useGeometry(() => {
    const across = 18;
    const down = 40;
    const v: number[] = [];
    const at: number[] = [];
    const index: number[] = [];
    for (let sheet = 0; sheet < SHEETS; sheet++) {
      for (let i = 0; i <= down; i++) {
        // `k` is falling time: 0 at the edge, 1 at the bottom. The first bit runs level, over the edge.
        const k = i / down;
        for (let j = 0; j <= across; j++) {
          const u = (j / across - 0.5) * 2;
          const wide = (width / 2) * (1 - sheet * 0.13) * (1 + 0.45 * k * k);
          v.push(u * wide, -height * k * k, (reach * (1 - sheet * 0.2)) * k - 0.9 * Math.max(0, 1 - k * 12) + (1 - u * u) * width * 0.06 * k);
          at.push(u, k, sheet);
        }
      }
      const first = sheet * (down + 1) * (across + 1);
      for (let i = 0; i < down; i++) {
        for (let j = 0; j < across; j++) {
          const a = first + i * (across + 1) + j;
          index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    return g;
  }, [height, width, reach]);

  const material = useShader(
    () => ({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        // Seconds from the edge to the bottom.
        uFall: { value: Math.sqrt((2 * height) / 9.81) / speed },
        uWide: { value: width },
      },
      vertexShader: /* glsl */ `
        attribute vec3 at; varying vec3 vAt; varying vec3 vRay;
        uniform float uTime;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.);
          // The lower part sways with the air it drags along.
          w.xz += vec2(sin(uTime * .5 + at.y * 4. + at.z), cos(uTime * .43 + at.y * 3.)) * .5 * at.y * at.y;
          vAt = at; vRay = w.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vAt; varying vec3 vRay;
        uniform vec3 uColor; uniform float uFall, uWide;
        ${atmosphereGLSL}
        void main(){
          float u = vAt.x, k = vAt.y, sheet = vAt.z;
          // Measured in falling time, one drop keeps its place in the noise while it speeds up,
          // so the threads stretch on the way down like real ones.
          float t = (k * uFall - uTime) * 1.15 + sheet * 7.3;
          float x = u * uWide * .5;
          float threads = vnoise(vec3(x * 1.5, t * .9, sheet * 5.)) * .45
                        + vnoise(vec3(x * 4.2, t * 1.5, sheet * 9.)) * .33
                        + vnoise(vec3(x * 10., t * 2.6, sheet)) * .22;
          // Now and then a heavier pulse of water comes over the edge.
          float pulse = vnoise(vec3(x * .5, t * .5, 20. + sheet));
          float body = smoothstep(.2 + .24 * k, .66 + .1 * k, threads * .75 + pulse * .34);
          float edge = smoothstep(1., .55, abs(u) + (pulse - .5) * .5);
          float a = body * edge * smoothstep(0., .03, k) * mix(.95, .6, k);
          a *= smoothstep(1., .86, k); // Lost in its own spray.
          vec3 light = uHorizon * .8 + uSunColor * .2;
          vec3 c = uColor * light * (.62 + .6 * threads);
          gl_FragColor = vec4(haze(c, vRay), a);
        }`,
    }),
    [color, height, width, speed],
  );

  const [x, y, z] = position;
  const foot: [number, number, number] = [x + Math.sin(heading) * reach * 0.9, y - height, z + Math.cos(heading) * reach * 0.9];
  return (
    <>
      <mesh geometry={geometry} material={material} position={position} rotation={[0, heading, 0]} />
      {spray > 0 && (
        <>
          <Smoke position={foot} color={color} opacity={0.3 * spray} count={22} life={7} from={width * 0.5} to={width * 1.9} spread={[width, 1, width * 0.6]} drift={[Math.sin(heading) * width, height * 0.16, Math.cos(heading) * width]} />
          <Smoke position={foot} color={color} opacity={0.13 * spray} count={14} life={22} from={width} to={width * 4.5} spread={[width * 1.6, 2, width]} drift={[Math.sin(heading) * width * 3, height * 0.42, Math.cos(heading) * width * 3]} />
        </>
      )}
    </>
  );
}

import { useRef } from 'react';
import * as THREE from 'three';
import { atmosphereGLSL, smoothstep, useShader, useWorldFrame } from '../../kit';
import { Belt } from './Belt';
import { PaintedMoon, PaintedPlanet } from './PaintedPlanet';
import { ringed } from './ringed';
import { WINDOW } from './window';

/**
 * The album's first world, from before the deck, now seen through the window: a ringed planet with its
 * moon, gas clouds behind it and an asteroid belt the ship flies through. Real 3D, drawn the way an
 * anime background is painted: flat tones with hard edges, warm shadows instead of black, ink around
 * the rocks. The look was set by a picture Damir had painted over a screenshot (2026-12-23).
 * The planet comes nearer for the whole song and slips past on the left as it ends; the rocks stream
 * past the hull all the time.
 */

/** Glowing gas clouds, infinitely far. */
function Clouds() {
  const ref = useRef<THREE.Mesh>(null!);
  const material = useShader(() => ({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: { uShow: ringed.uShow },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uShow;
      ${atmosphereGLSL}
      // A few bright stars with four points, as painters put them in. Where: x, y on a plane ahead, and size.
      const vec3 GLINTS[7] = vec3[7](vec3(-.2, .56, 1.), vec3(.3, -.17, .7), vec3(.43, -.18, .85), vec3(.33, -.29, 1.), vec3(-.08, -.46, .6), vec3(.56, .27, .6), vec3(.12, .47, .5));
      vec3 glints(vec3 d){
        if (d.z > -.2) return vec3(0.);
        vec2 at = d.xy / -d.z;
        float sum = 0.;
        for (int i = 0; i < 7; i++) {
          vec2 o = abs(at - GLINTS[i].xy) / (GLINTS[i].z * (.85 + .15 * sin(uTime * .9 + float(i) * 2.4)));
          if (max(o.x, o.y) > .05) continue;
          sum += 1.6 * exp(-dot(o, o) / 5e-6) + exp(-o.x / .006 - o.y / .0009) + exp(-o.y / .006 - o.x / .0009) + .12 * exp(-length(o) / .006);
        }
        return vec3(.62, .8, 1.) * sum;
      }
      void main(){
        vec3 d = normalize(vDir);
        vec3 q = d * 2.1 + vec3(4., 0., 2.);
        float warp = fbm(q * 1.3 + uTime * .006);
        // Brushed: the gas is dragged along its own bends, in strokes.
        q += (vnoise(vec3(d.x * 9. + warp * 7., d.y * 30. + warp * 16., d.z * 9.)) - .5) * .09;
        float n = fbm(q + warp * 1.5);
        float lanes = fbm(q * 2.6 + warp * 2.);
        // A band across the sky, broken up by dark dust.
        float band = exp(-pow(dot(d, normalize(vec3(.35, .85, .25))) * 2.1, 2.));
        float gas = smoothstep(.5, .95, n + band * .12) * band;
        vec3 c = mix(vec3(.05, .12, .42), vec3(.62, .16, .38), smoothstep(.4, .65, warp));
        c = mix(c, vec3(1., .62, .38), pow(gas, 2.) * .5);
        c *= gas * 1.15 * smoothstep(.75, .35, lanes);
        // Its heart is nearly white.
        c += vec3(.2, .17, .22) * smoothstep(.62, .95, gas) * smoothstep(.7, .4, lanes);
        gl_FragColor = vec4((c + glints(d)) * uShow, 1.);
      }`,
  }));
  useWorldFrame(() => {
    ref.current.visible = ringed.uShow.value > 0;
  });
  return (
    <mesh ref={ref} material={material} frustumCulled={false} renderOrder={-890}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}

export function RingedWorld() {
  const planet = useRef<THREE.Group>(null!);
  useWorldFrame(() => {
    const { at } = ringed;
    planet.current.visible = ringed.uShow.value > 0;
    // Its distance shrinks by the same share every second, so it grows evenly to the eye.
    const come = smoothstep(-0.12, 0, at);
    const through = Math.min(Math.max(at, 0), 1);
    const gone = smoothstep(0.84, 0.95, at);
    const distance = Math.exp(Math.log(9000) * (1 - come) + Math.log(1050) * come - 0.85 * through);
    // Leaving, the ship passes it: out to the left, never through the hall.
    planet.current.position.set(-330 - 1100 * gone, WINDOW.middle + 25, -distance);
  });
  return (
    <>
      <Clouds />
      <group ref={planet}>
        <PaintedPlanet radius={150} />
        <PaintedMoon position={[390, 80, 130]} radius={13} />
      </group>
      <Belt />
    </>
  );
}

import * as THREE from 'three';
import { atmosphereGLSL, useGeometry, useShader } from '../../../kit';
import { fromGrave, ground, OPEN } from '../graves';

/** Metres down to the bottom. */
const DEEP = 1.7;

/**
 * The open grave: a hole in ground that has none. It is one flat piece lying over the mud, and for each of
 * its pixels the shader follows the eye on down into the pit, to the side or the bottom it would meet.
 */
export function OpenGrave({ earth }: { earth: string }) {
  const [a, b] = OPEN.half;
  const geometry = useGeometry(() => {
    const g = new THREE.PlaneGeometry(2 * a, 2 * b, 10, 5).rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const own = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const [along, across] = [pos.getX(i), pos.getZ(i)];
      own.set([along, across], i * 2);
      const [x, z] = fromGrave(OPEN, along, across);
      // Over the terrain, and just under the trodden earth around it.
      pos.setXYZ(i, x, ground(x, z) + 0.15, z);
    }
    g.setAttribute('own', new THREE.BufferAttribute(own, 2));
    g.computeVertexNormals();
    return g;
  }, []);

  const material = useShader(() => ({
    uniforms: {
      uEarth: { value: new THREE.Color(earth) },
      uHalf: { value: new THREE.Vector3(a, DEEP, b) },
      uTurn: { value: new THREE.Vector2(Math.cos(OPEN.turn), Math.sin(OPEN.turn)) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 own;
      varying vec2 vOwn; varying vec3 vRay;
      void main(){
        vOwn = own;
        vec4 w = modelMatrix * vec4(position, 1.);
        vRay = w.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vOwn; varying vec3 vRay;
      uniform vec3 uEarth, uHalf; uniform vec2 uTurn;
      ${atmosphereGLSL}
      void main(){
        // Its edge has crumbled.
        vec2 rim = uHalf.xz - abs(vOwn) - .09 * vnoise(vec3(vOwn * 7., 3.));
        if (min(rim.x, rim.y) < 0.) discard;
        // The way we look, along the grave and across it.
        vec3 d = normalize(vec3(vRay.x * uTurn.x - vRay.z * uTurn.y, min(vRay.y, -1e-3), vRay.x * uTurn.y + vRay.z * uTurn.x));
        vec3 p = vec3(vOwn.x, 0., vOwn.y);
        vec3 far = vec3((sign(d.x) * uHalf.x - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), uHalf.y / -d.y, (sign(d.z) * uHalf.z - p.z) / (abs(d.z) < 1e-4 ? 1e-4 : d.z));
        float t = max(min(far.y, min(abs(far.x), abs(far.z))), 0.);
        p += d * t;
        float down = -p.y / uHalf.y;
        // Cut with a spade: streaks down the sides, layers across them.
        float g = fbm(vec3(p.x * 5., p.y * 2.2, p.z * 5.)) * .7 + fbm(vec3(p.x, p.y * 9., p.z)) * .5;
        vec3 light = mix(uHorizon, uZenith, .5) * .5 + uSunColor * .12;
        vec3 c = uEarth * light * (.3 + .9 * g) * exp(-down * 7.);
        gl_FragColor = vec4(haze(c, vRay), 1.);
      }`,
  }));
  return <mesh geometry={geometry} material={material} />;
}

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereFor } from '../engine/atmosphere';

export interface Weathered {
  color: string;
  /** Pale spots on what faces the sky, and how much of it they cover (0 to 1). */
  lichen?: string;
  lichens?: number;
  /** Moss in soft patches, thickest on top, and how much (0 to 1). */
  moss?: string;
  mosses?: number;
  /** Size of the grain along each of its own axes: higher is finer. [16, 1.4, 16] is wood standing up. */
  grain?: [number, number, number];
  bump?: number;
  /** Metres from its own foot (y = 0) up to which it is dark with damp. */
  damp?: number;
  /** How much darker what does not face the sky is (0 to 1): the gaps between stones laid on each other. */
  sides?: number;
  /**
   * How worn its edges are: 0 for faces that are flat to their hard edges (hewn wood, a cut slab), towards 1 the light
   * goes round them (stones out of a field). Flat faces of one even tone each look like metal or glass, however matt.
   */
  soft?: number;
}

/**
 * Old stone or wood for `Scatter`: grain, spots of lichen and moss worked out in the shader, so no textures,
 * and no two copies alike. Everything stays the material's own few colours.
 */
export function useWeathered({
  color,
  lichen = '#9a9d96',
  lichens = 0,
  moss = '#363b2f',
  mosses = 0,
  grain = [5, 5, 5],
  bump = 0.5,
  damp = 0,
  sides = 0,
  soft = 0,
}: Weathered): THREE.MeshStandardMaterial {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: soft === 0 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereFor(m), {
        uLichen: { value: new THREE.Color(lichen) },
        uMoss: { value: new THREE.Color(moss) },
        uGrain: { value: new THREE.Vector3(...grain) },
        uSides: { value: sides },
        uSoft: { value: soft },
        uWear: { value: new THREE.Vector4(lichens, mosses, bump, damp) },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vPlace; varying float vTint;')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          {
            mat4 place = modelMatrix;
            #ifdef USE_INSTANCING
              place = modelMatrix * instanceMatrix;
            #endif
            // In metres along its own axes, so the grain turns with it and does not stretch.
            vOwn = position * vec3(length(place[0].xyz), length(place[1].xyz), length(place[2].xyz));
            vPlace = (place * vec4(position, 1.)).xyz;
            vTint = fract(sin(dot(place[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vPlace; varying float vTint;\nuniform vec3 uLichen, uMoss, uGrain; uniform vec4 uWear; uniform float uSides, uSoft;')
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          {
            float far = length(vViewPosition);
            // The finest of it goes before it can shimmer.
            float fine = exp(-far * .022);
            vec3 q = vOwn + vTint * 37.;
            // Few layers of noise: stones laid on each other are drawn over each other many times.
            vec3 at = q * uGrain;
            float g = vnoise(at) * .55 + vnoise(at * 2.1 + 17.) * .3 + vnoise(at * 4.7 + 5.) * .15;

            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            if (uSoft > 0.) {
              vec3 face = cross(sx, sy);
              if (dot(face, face) > 1e-20) normal = normalize(mix(normalize(face), normal, uSoft));
            }
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            vec3 slope = sign(det) * (dFdx(g) * r1 + dFdy(g) * r2) * uWear.z * .12 * fine;
            vec3 bumped = abs(det) * normal - slope;
            // On an edge seen side on there is nothing to measure: the plain face then.
            if (dot(bumped, bumped) > 1e-20) normal = normalize(bumped);

            // After the bumps, so what grows on it and what is dark follow them and not whole faces.
            float up = inverseTransformDirection(normal, viewMatrix).y;
            diffuseColor.rgb *= (.72 + .56 * vTint) * mix(1., .45 + 1.1 * g, .35 + .65 * fine) * (1. - uSides * (1. - smoothstep(-.2, .85, up)));
            if (uWear.w > 0.) diffuseColor.rgb *= mix(.45, 1., smoothstep(0., uWear.w, vOwn.y + (g - .5) * uWear.w));
            float mossy = 0.;
            if (uWear.y > 0.) {
              float patches = vnoise(vPlace * 1.7 + 5.) * .7 + g * .3;
              mossy = uWear.y * smoothstep(.72 - .3 * uWear.y, .95 - .3 * uWear.y, patches + .16 * up);
              diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (.55 + .9 * g), mossy);
            }
            // Only where the sky is seen, and near enough to be spots.
            if (uWear.x > 0. && up > -.3 && far < 60.) {
              float spots = vnoise(q * 9.) * .5 + vnoise(q * 31.) * .5;
              float pale = uWear.x * smoothstep(.62 - .2 * uWear.x, .8 - .2 * uWear.x, spots) * smoothstep(-.3, .7, up) * (1. - mossy) * (1. - smoothstep(35., 60., far));
              diffuseColor.rgb = mix(diffuseColor.rgb, uLichen * (.6 + .6 * g), pale * .6);
            }
          }`,
        );
    };
    return m;
  }, [color, lichen, lichens, moss, mosses, grain.join(), bump, damp, sides, soft]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

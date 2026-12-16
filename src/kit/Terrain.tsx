import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereUniforms } from '../engine/atmosphere';
import { useBuiltGeometry } from './buildQueue';

export type Height = (x: number, z: number) => number;

interface Props {
  /** Ground height at a point. Reuse the same function to put trees and rocks on the ground. */
  height: Height;
  size?: [width: number, depth: number];
  segments?: [x: number, z: number];
  center?: [x: number, z: number];
  /** Colour on flat ground and on steep slopes. */
  flat: string;
  steep: string;
  /** Change the colour per point, for beaches, snow caps and so on. `slope` is 0 flat, 1 vertical. */
  paint?: (color: THREE.Color, x: number, y: number, z: number, slope: number) => void;
  /** Size of the surface grain: higher is finer. */
  grain?: number;
  bump?: number;
}

/** Ground from a height function. */
export function Terrain({
  height,
  size = [400, 400],
  segments = [200, 200],
  center = [0, 0],
  flat,
  steep,
  paint,
  grain = 0.6,
  bump = 0.5,
}: Props) {
  const geometry = useBuiltGeometry(function* () {
    const row = segments[0] + 1;
    const g = new THREE.PlaneGeometry(size[0], size[1], segments[0], segments[1]);
    g.rotateX(-Math.PI / 2);
    g.translate(center[0], 0, center[1]);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, height(pos.getX(i), pos.getZ(i)));
      if (i % row === 0) yield;
    }
    g.computeVertexNormals();
    yield;

    const normal = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const a = new THREE.Color(flat);
    const b = new THREE.Color(steep);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const slope = 1 - normal.getY(i);
      c.copy(a).lerp(b, THREE.MathUtils.smoothstep(slope, 0.08, 0.4));
      paint?.(c, pos.getX(i), pos.getY(i), pos.getZ(i), slope);
      c.toArray(colors, i * 3);
      if (i % row === 0) yield;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [height, flat, steep, paint]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereUniforms, { uGrainScale: { value: grain }, uBump: { value: bump } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGround;\nuniform float uGrainScale, uBump;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float groundNoise = fbm(vGround * uGrainScale);
          diffuseColor.rgb *= .55 + .9 * groundNoise;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            // Bumps from the same noise, faded out before they turn into shimmer.
            float strength = uBump * exp(-length(vViewPosition) * .02);
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            vec3 slope = sign(det) * (dFdx(groundNoise) * r1 + dFdy(groundNoise) * r2) * strength;
            normal = normalize(abs(det) * normal - slope);
          }`,
        );
    };
    return m;
  }, [grain, bump]);
  useEffect(() => () => material.dispose(), [material]);

  return geometry && <mesh geometry={geometry} material={material} />;
}

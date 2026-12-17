import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereUniforms } from '../engine/atmosphere';

/**
 * An ordinary material for plants that stand on y = 0 and bend in the wind: the higher up, the
 * further. `amount` is how far the top of a plant of 1 unit moves. Every copy bends at its own time.
 */
export function useSway(color: string, amount: number): THREE.MeshStandardMaterial {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereUniforms, { uSway: { value: amount } });
      shader.vertexShader = `uniform float uTime, uSway;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 root = instanceMatrix[3].xz;
        #else
          vec2 root = modelMatrix[3].xz;
        #endif
        // A slow gust that crosses the field, and a small shiver of the plant's own.
        float gust = sin(uTime * .55 - dot(root, vec2(.11, .07))) * .6 + .4;
        float shiver = sin(uTime * 1.3 + dot(root, vec2(3.1, 5.3)) + position.x * 2.);
        transformed.xz += vec2(.9, .45) * (gust + shiver * .3) * uSway * position.y * abs(position.y);`,
      );
    };
    return m;
  }, [color, amount]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** Turns the normals of thin leaves mostly upwards, so a plant is lit as one thing and does not sparkle. */
export function softLight(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const normals = g.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i);
    n.multiplyScalar(n.y < 0 ? -0.5 : 0.5).setY(Math.abs(n.y) * 0.5 + 0.8).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

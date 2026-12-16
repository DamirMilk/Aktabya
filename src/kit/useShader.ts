import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** A shader material that is created once and cleaned up with the component. */
export function useShader(params: () => THREE.ShaderMaterialParameters, deps: unknown[] = []): THREE.ShaderMaterial {
  const material = useMemo(() => new THREE.ShaderMaterial(params()), deps);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** Geometry that is computed once and cleaned up with the component. */
export function useGeometry<T extends THREE.BufferGeometry>(create: () => T, deps: unknown[] = []): T {
  const geometry = useMemo(create, deps);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

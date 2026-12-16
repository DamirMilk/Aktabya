import { Suspense, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bake } from './bake';
import { Scatter, type Spot } from './Scatter';

/**
 * Models from public/models, made by `npm run optimize-model` (see ai/skills/meshy-model).
 * They are meshopt-compressed, which the plain GLTFLoader cannot read, so always load them
 * through here. Like everything else they take the world's fog and light by themselves.
 */

type Vec3 = [number, number, number];

const withMeshopt = (loader: GLTFLoader) => void loader.setMeshoptDecoder(MeshoptDecoder);

/** The loaded model. Suspends while loading; prefer <Model> and <ModelScatter>, which handle that. */
export function useModel(url: string) {
  return useLoader(GLTFLoader, url, withMeshopt);
}

/**
 * One flat, rough material instead of the model's own, for far-off or repeated objects where a
 * texture adds nothing. Leave `color` out (the usual case) to keep the model's textures.
 */
const flatMaterial = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });

interface ModelProps {
  url: string;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number | Vec3;
  color?: string;
}

function LoadedModel({ url, position, rotation, scale = 1, color }: ModelProps) {
  const gltf = useModel(url);
  const object = useMemo(() => {
    const copy = gltf.scene.clone(true);
    if (color) {
      const material = flatMaterial(color);
      copy.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = material;
      });
    }
    return copy;
  }, [gltf, color]);
  return <primitive object={object} position={position} rotation={rotation} scale={scale} />;
}

/** One placed model. The rest of the scene does not wait for it to load. */
export function Model(props: ModelProps) {
  return (
    <Suspense fallback={null}>
      <LoadedModel {...props} />
    </Suspense>
  );
}

interface ScatterProps {
  url: string;
  spots: Spot[];
  /**
   * Flat colour for the whole model, or one per part in the order the model lists its meshes.
   * Leave it out to keep the model's own materials and textures.
   */
  color?: string | string[];
}

function LoadedScatter({ url, spots, color }: ScatterProps) {
  const gltf = useModel(url);
  // Every part of the model becomes one instanced mesh, with its place inside the model baked in.
  const parts = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      list.push({ geometry: bake(mesh.geometry, mesh.matrixWorld), material });
    });
    return list;
  }, [gltf]);
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts]);
  const colors = color === undefined ? null : Array.isArray(color) ? color : [color];
  return (
    <>
      {parts.map(({ geometry, material }, i) => (
        <Scatter key={i} spots={spots} geometry={geometry}>
          {colors ? (
            <meshStandardMaterial color={colors[i] ?? colors[colors.length - 1]} roughness={1} metalness={0} />
          ) : (
            <primitive object={material} attach="material" />
          )}
        </Scatter>
      ))}
    </>
  );
}

/** Many copies of one model (a herd, a row of stones) in one draw call per part. */
export function ModelScatter(props: ScatterProps) {
  return (
    <Suspense fallback={null}>
      <LoadedScatter {...props} />
    </Suspense>
  );
}

import { Suspense, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { atmosphereUniforms } from '../engine/atmosphere';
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
  /** An animal that grazes with its head down and looks up when the camera comes near. */
  graze?: Graze;
}

export interface Graze {
  /** Where the neck bends, as [y, z] in the model's own units. The head is on the +z side of it. */
  neck: [number, number];
  /** How far the head comes up, in radians. */
  lift?: number;
  /** Metres from the camera where they start looking up, and where they all do. */
  from?: number;
  to?: number;
}

/** The model's own material, with the head turned in the vertex shader. Each copy reacts at its own moment. */
function grazing(material: THREE.Material, graze: Graze): THREE.Material {
  const m = material.clone();
  const uniforms = {
    uNeck: { value: new THREE.Vector2(...graze.neck) },
    uLift: { value: graze.lift ?? 0.9 },
    uNear: { value: new THREE.Vector2(graze.to ?? 14, graze.from ?? 34) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmosphereUniforms, uniforms);
    shader.vertexShader = `uniform vec2 uNeck, uNear; uniform float uLift, uTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 home = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float seed = fract(sin(dot(home.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float near = 1. - smoothstep(uNear.x * (.6 + .8 * seed), uNear.y * (.7 + .6 * seed), distance(home, cameraPosition));
        // Now and then one looks up by itself; the rest of the time they nod as they eat.
        float idle = smoothstep(.75, 1., sin(uTime * (.07 + .05 * seed) + seed * 60.));
        float up = max(near * step(.2, seed), idle * .7);
        float angle = -uLift * up + sin(uTime * (1.6 + seed) + seed * 40.) * .06 * (1. - up);
        float head = smoothstep(uNeck.y, uNeck.y + .12, transformed.z);
        vec2 r = transformed.yz - uNeck;
        vec2 turned = uNeck + vec2(r.x * cos(angle) - r.y * sin(angle), r.x * sin(angle) + r.y * cos(angle));
        transformed.yz = mix(transformed.yz, turned, head);
      #endif`,
    );
  };
  m.customProgramCacheKey = () => `graze-${graze.neck.join()}`;
  return m;
}

function LoadedScatter({ url, spots, color, graze }: ScatterProps) {
  const gltf = useModel(url);
  // Every part of the model becomes one instanced mesh, with its place inside the model baked in.
  const parts = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      list.push({ geometry: bake(mesh.geometry, mesh.matrixWorld), material: graze ? grazing(material, graze) : material });
    });
    return list;
  }, [gltf, graze]);
  useEffect(() => () => parts.forEach((p) => (p.geometry.dispose(), graze && p.material.dispose())), [parts]);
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

import { Suspense, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { useWorldFrame } from '../engine/World';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { atmosphereFor } from '../engine/atmosphere';
import { fetchedModel } from '../engine/modelFiles';
import { bake } from './bake';
import { Scatter, type Spot } from './Scatter';
import { animated, Choreography, vatTexture, type VatMeta } from './vat';

/**
 * Models from public/models, made by `npm run optimize-model` (see ai/skills/meshy-model).
 * They are meshopt-compressed, which the plain GLTFLoader cannot read, so always load them
 * through here. Like everything else they take the world's fog and light by themselves.
 */

type Vec3 = [number, number, number];

const withMeshopt = (loader: GLTFLoader) => void loader.setMeshoptDecoder(MeshoptDecoder);

/** A GLTFLoader that takes the fetched bytes when there are any, and the network otherwise. */
class ModelLoader extends GLTFLoader {
  load(url: string, onLoad: (gltf: GLTF) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void) {
    const bytes = fetchedModel(url);
    if (!bytes) return super.load(url, onLoad, onProgress, onError);
    void bytes.then((b) => (b ? this.parse(b.slice(0), THREE.LoaderUtils.extractUrlBase(url), onLoad, onError) : super.load(url, onLoad, onProgress, onError)));
  }
}

/** The loaded model. Suspends while loading; prefer <Model> and <ModelScatter>, which handle that. */
export function useModel(url: string) {
  const gltf = useLoader(ModelLoader, url, withMeshopt);
  useHold(url, gltf.scene);
  return gltf;
}

/**
 * A loaded model stays in the loader's cache, with its textures on the graphics card, for good.
 * So each one counts who uses it, and when nobody has for a while (its zone is gone), it is
 * thrown away. The wait covers a zone flickering at its edge and Repeat coming straight back.
 */
const FREE_AFTER = 15000;
const users = new Map<string, number>();
const timers = new Map<string, number>();

function useHold(url: string, scene: THREE.Object3D) {
  useEffect(() => {
    users.set(url, (users.get(url) ?? 0) + 1);
    clearTimeout(timers.get(url));
    return () => {
      const left = (users.get(url) ?? 1) - 1;
      users.set(url, left);
      if (left === 0) timers.set(url, window.setTimeout(() => free(url, scene), FREE_AFTER));
    };
  }, [url, scene]);
}

function free(url: string, scene: THREE.Object3D) {
  if ((users.get(url) ?? 0) > 0) return;
  timers.delete(url);
  useLoader.clear(ModelLoader, url);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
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
  /**
   * A lighter version of the same model (made with optimize-model from the same file), drawn
   * beyond `distance` metres. For heavy models that are also seen from far away.
   */
  far?: { url: string; distance: number };
}

const copyOf = (scene: THREE.Object3D, color?: string) => {
  const copy = scene.clone(true);
  if (color) {
    const material = flatMaterial(color);
    copy.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = material;
    });
  }
  return copy;
};

function LoadedModel({ url, position, rotation, scale = 1, color }: ModelProps) {
  const gltf = useModel(url);
  const object = useMemo(() => copyOf(gltf.scene, color), [gltf, color]);
  return <primitive object={object} position={position} rotation={rotation} scale={scale} />;
}

function LoadedLevels({ url, far, position, rotation, scale = 1, color }: ModelProps & { far: NonNullable<ModelProps['far']> }) {
  const near = useModel(url);
  const away = useModel(far.url);
  const lod = useMemo(() => {
    const l = new THREE.LOD();
    l.addLevel(copyOf(near.scene, color), 0);
    l.addLevel(copyOf(away.scene, color), far.distance);
    return l;
  }, [near, away, color, far.distance]);
  return <primitive object={lod} position={position} rotation={rotation} scale={scale} />;
}

/** One placed model. The rest of the scene does not wait for it to load. */
export function Model(props: ModelProps) {
  return <Suspense fallback={null}>{props.far ? <LoadedLevels {...props} far={props.far} /> : <LoadedModel {...props} />}</Suspense>;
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
  /**
   * Animals that move: clips baked next to the model by `npm run bake-vat` (`<name>.vat.json` and
   * `.vat.bin`), each animal playing one after another, picked at random by these weights.
   */
  animate?: { clips: Record<string, number>; seed?: number };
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
    Object.assign(shader.uniforms, atmosphereFor(m), uniforms);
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

function AnimatedScatter({ url, spots, animate }: ScatterProps & { animate: NonNullable<ScatterProps['animate']> }) {
  const gltf = useModel(url);
  const base = url.replace(/\.glb$/, '.vat');
  const meta = useLoader(THREE.FileLoader, `${base}.json`, (l) => void l.setResponseType('json')) as unknown as VatMeta;
  const bin = useLoader(THREE.FileLoader, `${base}.bin`, (l) => void l.setResponseType('arraybuffer')) as unknown as ArrayBuffer;
  const texture = useMemo(() => vatTexture(bin, meta), [bin, meta]);
  const herd = useMemo(() => new Choreography(spots.length, meta, animate.clips, animate.seed), [spots.length, meta, animate]);
  const play = useMemo(() => new THREE.InstancedBufferAttribute(herd.play, 4).setUsage(THREE.DynamicDrawUsage), [herd]);
  const parts = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const geometry = bake(mesh.geometry, mesh.matrixWorld);
      if (!geometry.getAttribute('_vatindex')) throw new Error(`${url} has no _VATINDEX: make it with npm run bake-vat`);
      geometry.setAttribute('aPlay', play);
      list.push({ geometry, material: animated(material, texture) });
    });
    return list;
  }, [gltf, texture, play, url]);
  useEffect(() => () => parts.forEach((p) => (p.geometry.dispose(), p.material.dispose())), [parts]);
  useEffect(() => () => texture.dispose(), [texture]);
  useWorldFrame(({ dt }) => {
    herd.update(dt);
    play.needsUpdate = true;
  });
  return (
    <>
      {parts.map(({ geometry, material }, i) => (
        <Scatter key={i} spots={spots} geometry={geometry}>
          <primitive object={material} attach="material" />
        </Scatter>
      ))}
    </>
  );
}

/** Many copies of one model (a herd, a row of stones) in one draw call per part. */
export function ModelScatter(props: ScatterProps) {
  return (
    <Suspense fallback={null}>{props.animate ? <AnimatedScatter {...props} animate={props.animate} /> : <LoadedScatter {...props} />}</Suspense>
  );
}

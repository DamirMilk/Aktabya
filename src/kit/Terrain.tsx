import { useContext, useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import * as THREE from 'three';
import { atmosphereFor } from '../engine/atmosphere';
import { useBuiltGeometry } from './buildQueue';
import { buildChunk, CHUNK, toChunk } from './chunk';
import { journey } from '../engine/journey';
import { useWorldFrame } from '../engine/World';
import { WorldContext } from '../engine/worldContext';
import { useWanted, Zone } from './Zone';

export type Height = (x: number, z: number) => number;

interface Ground {
  /** Ground height at a point. Reuse the same function to put trees and rocks on the ground. */
  height: Height;
  /** Colour on flat ground and on steep slopes. */
  flat: string;
  steep: string;
  /** Change the colour per point, for beaches, snow caps and so on. `slope` is 0 flat, 1 vertical. */
  paint?: (color: THREE.Color, x: number, y: number, z: number, slope: number) => void;
  /** Size of the surface grain: higher is finer. */
  grain?: number;
  bump?: number;
}

interface Props extends Ground {
  size?: [width: number, depth: number];
  segments?: [x: number, z: number];
  center?: [x: number, z: number];
}

/** Colours every point by how steep it is. */
function* colour(g: THREE.BufferGeometry, row: number, { flat, steep, paint }: Pick<Ground, 'flat' | 'steep' | 'paint'>) {
  const pos = g.attributes.position;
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
}

/** Ground from a height function, in one piece. For a world too big for that, see TerrainChunk. */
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

    yield* colour(g, row, { flat, steep, paint });
    return g;
  }, [height, flat, steep, paint]);

  const material = useGroundMaterial(grain, bump);
  return geometry && <mesh geometry={geometry} material={material} />;
}

interface ChunkProps extends Ground {
  /** Which square of the world, counted in CHUNK (400 m) steps: [0, -1] covers x 0 to 400 and z -400 to 0. */
  chunk: [x: number, z: number];
  /** Half the detail, for ground that is only ever seen from far off. */
  coarse?: boolean;
  /** A few points only: the stand-in of a TerrainSquare. */
  rough?: boolean;
  /** Shown at once when it is ready, not out of the fog. */
  steady?: boolean;
  ref?: Ref<THREE.Mesh>;
}

/**
 * One 400 x 400 m square of a big world's ground. Put each one in the Zone that needs it, all with
 * the same height function and colours: their edges and light meet exactly.
 */
export function TerrainChunk({ height, chunk, coarse = false, rough = false, steady = false, ref, flat, steep, paint, grain = 0.6, bump = 0.5 }: ChunkProps) {
  const { index: world } = useContext(WorldContext)!;
  // Nearest first to where the camera is going, rough before fine, and this world before its neighbours.
  const rank = () => {
    const [x, , z] = journey.eyes(world).at(-1)!;
    const away = toChunk(chunk, x, z);
    return (rough ? away * 0.2 : away + 50) + (world === journey.route.active ? 0 : 1000);
  };
  const geometry = useBuiltGeometry(function* () {
    const { position, normal, index, row } = yield* buildChunk(height, chunk, rough ? 4 : coarse ? 2 : 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    yield* colour(g, row, { flat, steep, paint });
    return g;
  }, [height, chunk[0], chunk[1], coarse, rough, flat, steep, paint], rank);
  const material = useGroundMaterial(grain, bump);
  material.userData.steady = steady;
  return geometry && <mesh ref={ref} geometry={geometry} material={material} visible={!rough} />;
}

interface SquareProps extends Omit<ChunkProps, 'rough' | 'steady' | 'ref'> {
  /** Metres from its middle within which a camera wants it built, as in Zone. */
  reach?: number;
  /** What stands on it: comes and goes with the fine ground. */
  children?: ReactNode;
}

/**
 * A TerrainChunk in its own Zone, and a rough copy of it that is made once, early, and stays: shown
 * while the fine one is not there. So there is ground everywhere, also when the camera crosses the whole
 * world in a second (a click on the timeline) and nothing on its way can be built in time.
 */
export function TerrainSquare({ reach = 600, children, ...ground }: SquareProps) {
  const { chunk } = ground;
  const center: [number, number] = [(chunk[0] + 0.5) * CHUNK, (chunk[1] + 0.5) * CHUNK];
  const fine = useRef<THREE.Mesh>(null);
  const rough = useRef<THREE.Mesh>(null);
  const wanted = useWanted({ center, reach });
  useWorldFrame(() => {
    if (rough.current) rough.current.visible = !fine.current?.visible && wanted(true);
  });
  return (
    <>
      <TerrainChunk {...ground} rough ref={rough} />
      <Zone center={center} reach={reach}>
        <TerrainChunk {...ground} steady ref={fine} />
        {children}
      </Zone>
    </>
  );
}

/** The ground's own material, for a patch laid on it that has to look like the same ground. Colours come from the points. */
export function useGroundMaterial(grain: number, bump: number): THREE.Material {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereFor(m), { uGrainScale: { value: grain }, uBump: { value: bump } });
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
  return material;
}

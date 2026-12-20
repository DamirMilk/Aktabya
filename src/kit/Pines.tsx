import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereFor, musicGLSL } from '../engine/atmosphere';
import { random } from './noise';
import { Scatter, type Spot } from './Scatter';
import { useGeometry } from './useShader';

/**
 * A spruce, 1 unit tall: a trunk with rings of drooping, ragged branches.
 * `detail` 1 is for trees near the camera, 0 for the forest behind them.
 */
function createPine(seed: number, detail: 0 | 1): THREE.BufferGeometry {
  const rand = random(seed);
  const v: number[] = [];
  const tri = (...p: number[]) => v.push(...p);

  const sides = detail ? 6 : 3;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const b = ((i + 1) / sides) * Math.PI * 2;
    tri(Math.cos(b) * 0.012, 0, Math.sin(b) * 0.012, Math.cos(a) * 0.012, 0, Math.sin(a) * 0.012, 0, 1, 0);
  }

  const rings = detail ? 24 : 11;
  for (let r = 0; r < rings; r++) {
    const k = r / (rings - 1);
    const y = 0.12 + k * 0.85;
    const reach = (0.2 * Math.pow(1 - k, 0.85) + 0.012) * (0.75 + rand() * 0.5);
    const count = detail ? 7 : 5;
    const turn = rand() * 6.28;
    for (let i = 0; i < count; i++) {
      if (rand() < 0.12) continue; // Real trees have gaps.
      const a = turn + ((i + rand() * 0.5) / count) * Math.PI * 2;
      const len = reach * (0.65 + rand() * 0.6);
      const drop = len * (0.3 + rand() * 0.35) * (1.1 - k * 0.6);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const at = (t: number, side: number, low = 0): [number, number, number] => [
        c * len * t - s * side,
        y - drop * t * t - low + len * 0.12 * Math.sin(t * Math.PI),
        s * len * t + c * side,
      ];
      const w = len * (detail ? 0.1 : 0.3);
      tri(...at(0, -w * 0.4), ...at(0, w * 0.4), ...at(1, 0));
      tri(...at(0.15, 0), ...at(0.6, 0, len * 0.16), ...at(1, 0)); // Hanging needles, seen from the side.
      if (!detail) continue;
      for (let j = 1; j <= 5; j++) {
        const t = j / 6;
        const twig = len * 0.34 * (1.1 - t) * (0.7 + rand() * 0.6);
        const sag = twig * 0.35;
        tri(...at(t - 0.09, 0), ...at(t + 0.05, 0), ...at(t + 0.14, twig, sag));
        tri(...at(t + 0.05, 0), ...at(t - 0.09, 0), ...at(t + 0.14, -twig, sag));
        tri(...at(t - 0.05, 0), ...at(t + 0.06, 0), ...at(t + 0.03, 0, len * 0.2 * (1.1 - t)));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** How far the top of a tree swings at a kick of strength 1, as a share of its height. */
const PINE_SWAY = 0.08;

/**
 * The spruces' material: struck by the song's kicks (uKick.x, see swayAt in engine/music.ts), the
 * higher up, the further, all one way and each tree by a little more or less. Still without a song.
 */
function usePineMaterial(color: string): THREE.MeshStandardMaterial {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereFor(m));
      shader.vertexShader = `${musicGLSL}\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        if (uKick.x != 0.) {
          #ifdef USE_INSTANCING
            mat3 place = mat3(instanceMatrix);
            vec2 root = instanceMatrix[3].xz;
          #else
            mat3 place = mat3(modelMatrix);
            vec2 root = modelMatrix[3].xz;
          #endif
          // The world's direction in the tree's own frame (its rotation undone, its scale kept), so
          // every tree leans the same way, as far as it is tall.
          vec3 away = transpose(place) * vec3(.8, 0., .6) / length(place[0]);
          float give = .75 + .5 * fract(sin(dot(root, vec2(12.9898, 78.233))) * 43758.5453);
          transformed += away * uKick.x * ${PINE_SWAY.toFixed(3)} * give * position.y * position.y;
        }`,
      );
    };
    return m;
  }, [color]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

interface Props {
  spots: Spot[];
  color?: string;
  /** Trees for which this is true get the detailed model. */
  near?: (x: number, z: number) => boolean;
}

/** A forest. Scale of a spot is the tree height. */
export function Pines({ spots, color = '#0d1512', near = () => false }: Props) {
  const close = useGeometry(() => createPine(4, 1));
  const far = useGeometry(() => createPine(9, 0));
  const [nearSpots, farSpots] = useMemo(() => {
    const isNear = (s: Spot) => near(s.position[0], s.position[2]);
    return [spots.filter(isNear), spots.filter((s) => !isNear(s))];
  }, [spots]);
  const material = usePineMaterial(color);
  return (
    <>
      <Scatter spots={nearSpots} geometry={close}>
        <primitive object={material} attach="material" />
      </Scatter>
      <Scatter spots={farSpots} geometry={far}>
        <primitive object={material} attach="material" />
      </Scatter>
    </>
  );
}

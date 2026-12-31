import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereFor, musicGLSL, treeSwayGLSL } from '../engine/atmosphere';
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

/**
 * The spruces' material, struck by the song's snare: a gust that starts somewhere in front of us and comes at us,
 * bending each tree our way as it gets there, the higher up the further, each tree by a little more or
 * less than its neighbours; then each swings back in its own way (`chaos`). Still without a song. How far,
 * how fast and how: `SWAY` in engine/music.ts.
 */
function usePineMaterial(color: string): THREE.MeshStandardMaterial {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereFor(m));
      shader.vertexShader = `${musicGLSL}\n${treeSwayGLSL}\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        if (uReact.y > 0. && uThrowAges[0] < 90.) {
          #ifdef USE_INSTANCING
            mat3 place = mat3(modelMatrix) * mat3(instanceMatrix);
            vec3 root = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
          #else
            mat3 place = mat3(modelMatrix);
            vec3 root = modelMatrix[3].xyz;
          #endif
          float a = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float b = fract(sin(dot(root.xz, vec2(39.3468, 11.135))) * 24634.6345);
          vec2 push = treeSway(root.xz, length(place[0]), vec2(a, b)) * (.6 + .8 * b);
          vec3 moved = vec3(push.x, 0., push.y);
          // That direction in the tree's own frame (its rotation undone, its scale kept), so it bends
          // the right way, as far as it is tall.
          vec3 away = transpose(place) * moved / length(place[0]);
          vec3 bent = away * uBend.y * position.y * position.y;
          // A trunk does not stretch: the further it bends, the lower its top.
          transformed += bent - vec3(0., .67 * dot(bent, bent) / max(position.y, .05), 0.);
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

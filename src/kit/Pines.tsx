import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { atmosphereFor, kickSwayGLSL, musicGLSL } from '../engine/atmosphere';
import { SWAY_SECONDS } from '../engine/music';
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
/** Metres a second the push of a kick rolls out through the forest from the listener. */
const PINE_WAVE = 400;

/**
 * The spruces' material, struck by the song's kicks: the trees part away from the listener, those on
 * the left of the view to the left, those on the right to the right, those straight ahead away, the
 * higher up the further. Each kick rolls out as a wave, near trees first, each tree a little earlier or
 * later and by a little more or less than its neighbours. Still without a song.
 */
function usePineMaterial(color: string): THREE.MeshStandardMaterial {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphereFor(m));
      shader.vertexShader = `${musicGLSL}\n${kickSwayGLSL}\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        if (uReact.y > 0. && uKickAges[0] < ${SWAY_SECONDS.toFixed(2)}) {
          #ifdef USE_INSTANCING
            mat3 place = mat3(modelMatrix) * mat3(instanceMatrix);
            vec3 root = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
          #else
            mat3 place = mat3(modelMatrix);
            vec3 root = modelMatrix[3].xyz;
          #endif
          // Away from the camera's line of sight, on the ground.
          vec3 d = root - cameraPosition;
          d.y = 0.;
          float dist = max(length(d), 1.);
          vec3 ahead = -vec3(viewMatrix[0][2], 0., viewMatrix[2][2]);
          ahead = length(ahead) > 1e-4 ? normalize(ahead) : vec3(0., 0., -1.);
          vec3 side = d - ahead * dot(d, ahead);
          vec3 lean = normalize(side / dist + ahead * .35);
          float a = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float b = fract(sin(dot(root.xz, vec2(39.3468, 11.135))) * 24634.6345);
          float push = kickSway(dist / ${PINE_WAVE.toFixed(1)} + a * .08) * (.7 + .6 * b);
          // That direction in the tree's own frame (its rotation undone, its scale kept), so it bends
          // the right way, as far as it is tall.
          vec3 away = transpose(place) * lean / length(place[0]);
          transformed += away * push * ${PINE_SWAY.toFixed(3)} * position.y * position.y;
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

import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { journey } from '../../engine/journey';
import { useModel, useShader, useWorldFrame } from '../../kit';
import { asPainted } from './paint';
import { steelGLSL, uWindow } from './steel';
import { STAND } from './Tower';
import { TOWER } from './window';

/**
 * She stands at the tower's rail for the whole album and watches what passes: breathing, looking
 * round. Made, rigged and animated by Damir in Meshy; painted here like everything else on the deck,
 * in flat tones from her own colours, with ink around her.
 */
const URL = '/models/departure-astronaut.glb';
const PLACE: [number, number, number] = [0, TOWER.top, STAND];
/** How fast the clip runs: a slow breath. */
const PACE = 0.8;

const skinned = (after: string) => /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec2 vUv;
  varying vec3 vN, vWorld;
  void main(){
    vUv = uv;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vN = normalize(mat3(modelMatrix) * objectNormal);
    vec4 w = modelMatrix * vec4(transformed, 1.);
    ${after}
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

function Standing() {
  const gltf = useModel(URL);
  const { map, body, mixer } = useMemo(() => {
    const body = clone(gltf.scene);
    const mixer = new THREE.AnimationMixer(body);
    let map: THREE.Texture | null = null;
    gltf.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.map) map = m.map;
    });
    return { body, mixer, map: map as THREE.Texture | null };
  }, [gltf]);

  const paint = useShader(
    () => ({
      uniforms: { uWindow, uMap: { value: map } },
      vertexShader: skinned(''),
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN, vWorld;
        uniform sampler2D uMap;
        ${steelGLSL}
        void main(){
          vec3 n = normalize(vN);
          // Her own colours, a little softened: paint, not weave.
          vec3 c = texture2D(uMap, vUv, 1.2).rgb;
          float dark = 1. - smoothstep(.02, .12, dot(c, vec3(.3, .6, .1)));
          float lit = dot(n, normalize(vec3(-.55, .62, .35))) + (vnoise(vWorld * 9.) - .5) * .1;
          vec3 shade = mix(vec3(.3, .34, .47), vec3(.5, .52, .62), dark);
          c = c * mix(shade, vec3(1.02, 1., .97), edge(.08, lit));
          c *= mix(.72, 1., edge(-.42, lit));
          // The window's light along her outline.
          vec3 view = normalize(cameraPosition - vWorld);
          float rim = edge(.62, (1. - max(dot(n, view), 0.)) * smoothstep(-.3, .5, dot(n, vec3(0., .25, -1.)) + .35));
          c += (uWindow * .5 + .04) * rim * mix(.55, .12, dark);
          gl_FragColor = vec4(inRoom(c * .86), 1.);
        }`,
    }),
    [map],
  );
  const line = useShader(() => ({
    side: THREE.BackSide,
    uniforms: { uInk: { value: asPainted('#0b0c11') } },
    vertexShader: skinned('w.xyz += vN * length(w.xyz - cameraPosition) * .0019;'),
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main(){ gl_FragColor = vec4(uInk, 1.); }`,
  }));

  useEffect(() => {
    mixer.clipAction(gltf.animations[0]).reset().play();
    // Not from its first frame, so she also stands naturally where nothing moves (reduced motion).
    mixer.setTime(2);
    const added: THREE.Object3D[] = [];
    body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m.userData.ink) return;
      m.material = paint;
      m.frustumCulled = false;
      const ink = new THREE.SkinnedMesh(m.geometry, line);
      ink.bind(m.skeleton, m.bindMatrix);
      ink.frustumCulled = false;
      ink.userData.ink = true;
      ink.position.copy(m.position);
      ink.quaternion.copy(m.quaternion);
      ink.scale.copy(m.scale);
      added.push(ink);
      m.parent!.add(ink);
    });
    return () => {
      added.forEach((o) => o.removeFromParent());
      mixer.stopAllAction();
    };
  }, [gltf, body, paint, line, mixer]);

  useWorldFrame(({ dt }) => {
    if (!journey.reducedMotion) mixer.update(dt * PACE);
  });

  // She faces the window.
  return <primitive object={body} position={PLACE} rotation={[0, Math.PI, 0]} />;
}

/** The deck does not wait for her to load. */
export function Astronaut() {
  return (
    <Suspense fallback={null}>
      <Standing />
    </Suspense>
  );
}

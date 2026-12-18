// npm run bake-vat -- <name> <fps> <clip.glb> [<clip.glb> ...]
//
// Bakes the animation clips of a rigged model (Meshy's animate_model files, one clip each, all of
// the same rig) into a vertex animation texture, so a whole herd can play them in the vertex shader
// as one instanced mesh: skinned meshes cannot be instanced, and one draw call per animal is far
// over the frame budget. See section 6 of the meshy-model skill.
//
// Writes:
//   public/models/<name>.vat.bin    every vertex's position at every frame, RGBA half floats,
//                                   one row per frame, one texel per vertex, in model space
//   public/models/<name>.vat.json   { vertices, rows, fps, clips: { <clip>: { row, frames } } }
//   assets-src/<name>-vat-source.glb  the first file's textured mesh without its skeleton, each
//                                   vertex numbered in a _VATINDEX attribute (its texel); make the
//                                   site's model from it with optimize-model, which keeps the numbers
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Accessor, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const [name, fpsArg, ...files] = process.argv.slice(2);
const fps = Number(fpsArg);
if (!name || !/^[a-z0-9-]+$/.test(name) || !Number.isFinite(fps) || fps < 5 || files.length === 0) {
  console.error('Usage: npm run bake-vat -- <name> <fps> <clip.glb> [<clip.glb> ...]');
  process.exit(1);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** The file without its textures, which Node cannot decode, parsed by three.js. */
async function parse(file) {
  const doc = await io.read(file);
  for (const texture of doc.getRoot().listTextures()) texture.dispose();
  const bytes = await io.writeBinary(doc);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new Promise((ok, fail) => new GLTFLoader().parse(buffer, '', ok, fail));
}

const half = THREE.DataUtils.toHalfFloat;
const rows = [];
const clips = {};
let vertices = 0;
let bind = null;

for (const file of files) {
  const gltf = await parse(file);
  const clip = gltf.animations[0];
  if (!clip) throw new Error(`${file} has no animation`);
  let mesh = null;
  gltf.scene.traverse((o) => (o.isSkinnedMesh && !mesh ? (mesh = o) : null));
  if (!mesh) throw new Error(`${file} has no skinned mesh`);
  const count = mesh.geometry.getAttribute('position').count;
  if (vertices && count !== vertices) throw new Error(`${file} has ${count} vertices, the first file ${vertices}: not the same rig`);
  vertices = count;

  // Same rig, same mesh: the rest positions must agree, or the texels would belong to other vertices.
  const rest = mesh.geometry.getAttribute('position').array;
  if (!bind) bind = rest;
  else if (rest.some((v, i) => Math.abs(v - bind[i]) > 1e-4)) throw new Error(`${file}: its vertices are not in the first file's order`);

  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(clip).play();
  // A loop's last frame is its first again: frames cover [0, duration] inclusive.
  const frames = Math.max(2, Math.round(clip.duration * fps) + 1);
  const key = basename(file, '.glb').replace(/^.*?-/, '');
  clips[key] = { row: rows.length, frames, seconds: clip.duration };
  const v = new THREE.Vector3();
  for (let f = 0; f < frames; f++) {
    mixer.setTime((f / (frames - 1)) * clip.duration);
    gltf.scene.updateMatrixWorld(true);
    mesh.skeleton.update();
    const row = new Uint16Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Skinned, in the mesh's own space, then into the model's, as ModelScatter bakes the static mesh.
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      row[i * 4] = half(v.x);
      row[i * 4 + 1] = half(v.y);
      row[i * 4 + 2] = half(v.z);
      row[i * 4 + 3] = half(1);
    }
    rows.push(row);
  }
  console.log(`${key.padEnd(12)} ${clip.duration.toFixed(2)} s, ${frames} frames, from ${basename(file)}`);
}

const models = join(import.meta.dirname, '..', 'public', 'models');
mkdirSync(models, { recursive: true });
const bin = new Uint16Array(rows.length * vertices * 4);
rows.forEach((row, r) => bin.set(row, r * vertices * 4));
writeFileSync(join(models, `${name}.vat.bin`), Buffer.from(bin.buffer));
writeFileSync(join(models, `${name}.vat.json`), JSON.stringify({ vertices, rows: rows.length, fps, clips }, null, 2) + '\n');

// The site's model: the first file's mesh and textures, the skeleton gone, every vertex numbered.
const doc = await io.read(files[0]);
const root = doc.getRoot();
for (const node of root.listNodes()) node.setSkin(null);
for (const skin of root.listSkins()) skin.dispose();
for (const animation of root.listAnimations()) animation.dispose();
for (const prim of root.listMeshes().flatMap((m) => m.listPrimitives())) {
  for (const semantic of prim.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(semantic)) prim.setAttribute(semantic, null);
  const n = prim.getAttribute('POSITION').getCount();
  if (n !== vertices) throw new Error(`The mesh to ship has ${n} vertices, the baked one ${vertices}`);
  const index = new Uint16Array(n).map((_, i) => i);
  prim.setAttribute('_VATINDEX', doc.createAccessor().setType(Accessor.Type.SCALAR).setArray(index).setBuffer(root.listBuffers()[0]));
}
// Bone nodes are of no use without the skeleton: drop every node with no mesh under it.
for (let dropped = true; dropped; ) {
  dropped = false;
  for (const node of root.listNodes())
    if (!node.getMesh() && node.listChildren().length === 0) {
      node.dispose();
      dropped = true;
    }
}
const source = join(import.meta.dirname, '..', 'assets-src', `${name}-vat-source.glb`);
await io.write(source, doc);

const kb = (file) => (statSync(file).size / 1024).toFixed(0);
console.log(`public/models/${name}.vat.bin   ${rows.length} rows x ${vertices} vertices, ${kb(join(models, `${name}.vat.bin`))} KB
public/models/${name}.vat.json
assets-src/${name}-vat-source.glb  now: npm run optimize-model -- assets-src/${name}-vat-source.glb ${name} --tris <budget> --texture-size 1024`);

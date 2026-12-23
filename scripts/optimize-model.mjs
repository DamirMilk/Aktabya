// npm run optimize-model -- <source.glb> <name> [--tris 6000] [--texture-size 2048] [--no-textures] [--clip <name>] [--colour-only] [--for-meshy]
//
// Makes a downloaded model (Meshy or anything else) fit for the site and writes it to
// public/models/<name>.glb: merges duplicates, cuts triangles down to --tris if it is over,
// converts textures to webp no larger than --texture-size (default 2048), or drops them with
// --no-textures, then compresses. Fails when the result is over budget, so nothing heavy gets
// committed by accident.
//
// A rigged model keeps its skeleton. --clip keeps one of its animations and drops the others;
// --colour-only keeps the colour texture and drops the normal and metal/rough ones, for painted things
// that do not use them.
//
// --for-meshy: only reduce the shape, and write it uncompressed and without textures to
// assets-src/<name>.upload.glb, for Meshy to texture (create_upload, then texture_model with
// model_upload_id). For shapes made without Meshy's remesh, which fills hollows: see the meshy-model skill.
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const MAX_MB = 4;
const MAX_BYTES = MAX_MB * 1024 * 1024;

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};
const valued = ['--tris', '--texture-size', '--clip'];
const [source, name] = args.filter((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
const budget = option('tris', 6000);
const textureSize = option('texture-size', 2048);
const clip = flag('clip') ? args[args.indexOf('--clip') + 1] : undefined;
const forMeshy = flag('for-meshy');
const keepTextures = !flag('no-textures') && !forMeshy;

const fail = (message) => {
  console.error(message);
  console.error('Usage: npm run optimize-model -- <source.glb> <name> [--tris 6000] [--texture-size 2048] [--no-textures] [--clip <name>] [--colour-only] [--for-meshy]');
  process.exit(1);
};
if (!source || !name) fail('Give the source file and a name for the result.');
if (!/^[a-z0-9-]+$/.test(name)) fail(`"${name}" should be lowercase letters, digits and dashes, like stone-bridge.`);
if (!Number.isFinite(budget) || budget < 100) fail('--tris must be a number of at least 100.');
if (![512, 1024, 2048].includes(textureSize)) fail('--texture-size must be 512, 1024 or 2048.');

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(source);
doc.setLogger(new Logger(Logger.Verbosity.WARN));
const before = triangles(doc);

if (!keepTextures) for (const texture of doc.getRoot().listTextures()) texture.dispose();

if (clip) {
  const clips = doc.getRoot().listAnimations();
  if (!clips.some((a) => a.getName() === clip)) fail(`No clip called "${clip}". It has: ${clips.map((a) => a.getName()).join(', ') || 'none'}.`);
  for (const a of clips) if (a.getName() !== clip) a.dispose();
  await doc.transform(resample());
}
if (flag('colour-only')) {
  for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
}

await doc.transform(dedup(), weld(), prune());
const welded = triangles(doc);
if (welded > budget) {
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / welded, error: 0.02 }), prune());
}
if (forMeshy) {
  const upload = join(import.meta.dirname, '..', 'assets-src', `${name}.upload.glb`);
  await io.write(upload, doc);
  console.log(`assets-src/${name}.upload.glb\n  triangles  ${Math.round(before)} -> ${Math.round(triangles(doc))} (budget ${budget})\n  size       ${(statSync(upload).size / 1024).toFixed(0)} KB, uncompressed, no textures: upload it to Meshy for texturing`);
  process.exit(0);
}
if (keepTextures) {
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize, textureSize] }));
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

const folder = join(import.meta.dirname, '..', 'public', 'models');
mkdirSync(folder, { recursive: true });
const target = join(folder, `${name}.glb`);
await io.write(target, doc);

const after = triangles(doc);
const bytes = statSync(target).size;
console.log(`public/models/${name}.glb
  triangles  ${Math.round(before)} -> ${Math.round(after)} (budget ${budget})
  size       ${(bytes / 1024).toFixed(0)} KB (budget ${MAX_BYTES / 1024} KB)
  textures   ${keepTextures ? `${doc.getRoot().listTextures().length}, webp, at most ${textureSize} px` : 'removed'}`);

// Simplifying stops early on shapes it cannot reduce without tearing them; say so instead of shipping it.
if (after > budget * 1.15) fail(`Still ${Math.round(after)} triangles. Generate it with target_polycount at the budget, or raise --tris if the stop really needs it.`);
// Simplifying a textured model locally can smear its textures at UV seams. Better at the source.
if (keepTextures && welded > budget * 1.15) console.warn('Note: this textured model was simplified here. Check its textures up close; if they smear, regenerate it with target_polycount at the budget so Meshy textures the final mesh.');
if (bytes > MAX_BYTES) fail(`Over ${MAX_MB} MB. Use --texture-size 1024, or lower --tris.`);

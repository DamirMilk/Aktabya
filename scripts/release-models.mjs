// Vite plugin behind `virtual:release-models`: every '/models/<name>.glb' written in an album's
// folder, by album slug, so the site can fetch a world's models before its zones need them.
// Folders starting with _ are skipped, as in src/engine/releases.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const id = 'virtual:release-models';
const resolved = `\0${id}`;
const root = join(import.meta.dirname, '..', 'src', 'releases');

function scan() {
  const models = {};
  for (const slug of readdirSync(root)) {
    if (slug.startsWith('_')) continue;
    const found = new Set();
    for (const file of readdirSync(join(root, slug), { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file)) continue;
      for (const [url] of readFileSync(join(root, slug, file), 'utf8').matchAll(/\/models\/[\w.-]+\.glb/g)) found.add(url);
    }
    if (found.size) models[slug] = [...found].sort();
  }
  return models;
}

/** @returns {import('vite').Plugin} */
export function releaseModels() {
  return {
    name: 'release-models',
    resolveId: (source) => (source === id ? resolved : undefined),
    load: (loaded) => (loaded === resolved ? `export default ${JSON.stringify(scan())};` : undefined),
    handleHotUpdate({ file, server }) {
      const module = server.moduleGraph.getModuleById(resolved);
      if (module && file.includes('/src/releases/')) server.moduleGraph.invalidateModule(module);
    },
  };
}

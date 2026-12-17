/**
 * Model files fetched ahead, by url. A zone's models are otherwise only downloaded when the zone is
 * built, and on a slow connection they then pop up in plain view. The Stage keeps the models of the
 * worlds it has mounted here (`keepModels`); a few MB per world, and only the bytes: unpacking them
 * and the graphics card still wait for the zone.
 */
const fetched = new Map<string, Promise<ArrayBuffer | null>>();
const started = new Set<string>();
let line: Promise<unknown> = Promise.resolve();

/** Fetch these model files, one after the other in this order, and forget any others. */
export function keepModels(urls: string[]): void {
  for (const url of fetched.keys()) if (!urls.includes(url)) forget(url);
  for (const url of urls) {
    if (fetched.has(url)) continue;
    const bytes: Promise<ArrayBuffer | null> = line
      .then(async () => {
        if (fetched.get(url) !== bytes) return null; // No longer wanted while it waited its turn.
        started.add(url);
        const response = await fetch(url, { priority: 'low' });
        return response.ok ? response.arrayBuffer() : null;
      })
      .catch(() => null);
    fetched.set(url, bytes);
    line = bytes;
  }
}

function forget(url: string): void {
  fetched.delete(url);
  started.delete(url);
}

/**
 * The bytes of a model fetched ahead, or nothing if it was not. One still waiting its turn in the
 * line is taken off it: the zone needs it now, so it is loaded straight away instead.
 */
export function fetchedModel(url: string): Promise<ArrayBuffer | null> | undefined {
  if (!started.has(url)) return void forget(url);
  return fetched.get(url);
}

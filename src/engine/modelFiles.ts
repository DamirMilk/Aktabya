import { journey } from './journey';

/**
 * Model files fetched ahead, by url. A zone's models are otherwise only downloaded when the zone is
 * built, and on a slow connection they then pop up in plain view. The Stage keeps the models of the
 * worlds it has mounted here (`keepModels`); a few MB per world, and only the bytes: unpacking them
 * and the graphics card still wait for the zone.
 */
const fetched = new Map<string, Promise<ArrayBuffer | null>>();
const started = new Set<string>();
/**
 * The line starts after the journey's first frames: on the very first render it still stands at
 * the first world, and a link into the site moves it on only then. Its files should not come down.
 */
let line: Promise<unknown> = new Promise((resolve) => {
  // The journey's first update (it counts `time`), then two frames for the Stage to hear where it is.
  let after = 2;
  const tick = () => (journey.time > 0 && --after <= 0 ? resolve(undefined) : requestAnimationFrame(tick));
  requestAnimationFrame(tick);
});

let mounted: string[] = [];
let hinted: string[] = [];

/** The Stage's worlds: fetch these model files, one after the other in this order, and forget any others. */
export function keepModels(urls: string[]): void {
  mounted = urls;
  sync();
}

/** A release the visitor is pointing at on the start page: its files go first. Empty to drop the hint. */
export function hintModels(urls: string[]): void {
  hinted = urls;
  sync();
}

function sync(): void {
  const urls = [...new Set([...hinted, ...mounted])];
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
  if (started.has(url)) return fetched.get(url);
  // Loaded from the network instead; marked as handled, so the line does not fetch it again.
  fetched.set(url, Promise.resolve(null));
  started.add(url);
  return undefined;
}

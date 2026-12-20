import { decode, type Envelope, type MusicFile } from './music';

/**
 * The envelopes of the songs (`songs/<NN-slug>.music.json`, made by `npm run music`, in CI too),
 * each its own small chunk, fetched for the worlds the Stage has mounted. Keyed 'album/song', as the
 * sound keys its channels: the track number is dropped, like the site's links.
 */
const files = import.meta.glob<MusicFile>(
  ['../releases/*/songs/*.music.json', '!../releases/_*/**', '!../releases/*/songs/_*'],
  { import: 'default' },
);

const keyOf = (path: string) => {
  const parts = path.split('/');
  return `${parts.at(-3)}/${parts.at(-1)!.replace(/^\d+-/, '').replace(/\.music\.json$/, '')}`;
};

const loaded = new Map<string, Envelope>();
const asked = new Set<string>();

/** Fetches the envelopes of these worlds' songs, once each. */
export function loadMusic(slugs: string[]): void {
  for (const [path, load] of Object.entries(files)) {
    const key = keyOf(path);
    if (asked.has(key) || !slugs.includes(key.split('/')[0])) continue;
    asked.add(key);
    load().then(
      (file) => loaded.set(key, decode(file)),
      () => asked.delete(key),
    );
  }
}

/** A song's envelope: undefined while it loads, or when the song has none. */
export const musicOf = (key: string): Envelope | undefined => loaded.get(key);

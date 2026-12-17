/**
 * A release's picture on the start page: `cover.jpg` (or .png, .webp) in its folder when the band has
 * artwork, otherwise `snapshot.jpg`, a still of the world that `npm run snapshots` takes. Neither:
 * the start page draws the title on the world's sky.
 */
const files = import.meta.glob<string>('../releases/*/{cover,snapshot}.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
  query: '?url',
});

const find = (slug: string, name: string) =>
  Object.entries(files).find(([path]) => {
    const [folder, file] = path.split('/').slice(-2);
    return folder === slug && file.startsWith(`${name}.`);
  })?.[1];

export interface CoverArt {
  src: string;
  /** The band's own artwork, which carries its own name and title; a snapshot gets them laid over it. */
  artwork: boolean;
}

export function coverOf(slug: string): CoverArt | undefined {
  const artwork = find(slug, 'cover');
  if (artwork) return { src: artwork, artwork: true };
  const snapshot = find(slug, 'snapshot');
  return snapshot ? { src: snapshot, artwork: false } : undefined;
}

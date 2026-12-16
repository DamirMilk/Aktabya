import { band } from '../site.config';
import { fillViews } from './layout';
import type { Release, Song, SongStop, Stop } from './types';

/**
 * Every folder in src/releases with a release.ts is on the site, and every file in its songs/
 * folder is a song in it. There is no list to keep up to date.
 * Folders and song files that start with an underscore are skipped, which is handy for work in progress.
 */
const releases = import.meta.glob<{ default: Release }>(['../releases/*/release.ts', '!../releases/_*/**'], { eager: true });
const songs = import.meta.glob<{ default: Song }>(['../releases/*/songs/*.ts', '!../releases/_*/**', '!../releases/*/songs/_*'], {
  eager: true,
});

/** songs/03-river-mouth.ts is track 3, linked as #album/river-mouth. */
const SONG_FILE = /^(\d+)-(.+)\.ts$/;

function songsOf(slug: string, release: Release): SongStop[] {
  const list = Object.entries(songs)
    .filter(([path]) => path.split('/').at(-3) === slug)
    .map(([path, file]) => {
      const name = path.split('/').at(-1)!;
      const match = SONG_FILE.exec(name);
      if (!match) throw new Error(`Song file "${slug}/songs/${name}" must be named like 03-song-title.ts.`);
      return { ...file.default, number: Number(match[1]), slug: match[2] };
    })
    .sort((a, b) => a.number - b.number);
  const views = fillViews(release.arrive, list, release.leave);
  return list.map((song, i) => ({ ...song, view: views[i] }));
}

export const stops: Stop[] = Object.entries(releases)
  .map(([path, file]) => {
    const slug = path.split('/').at(-2)!;
    return { ...file.default, slug, songs: songsOf(slug, file.default) };
  })
  .sort((a, b) => a.date.localeCompare(b.date) * (band.order === 'newest-first' ? -1 : 1));

/** Where song files live. Locally that is this site; in production a storage account, set at build time. */
export const audioUrl = (path: string) => (import.meta.env.VITE_AUDIO_BASE ?? '').replace(/\/$/, '') + path;

export const isOut = (date: string) => new Date(`${date}T00:00:00`) <= new Date();

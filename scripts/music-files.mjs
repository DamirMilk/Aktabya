// Where the envelopes of `npm run music` live and whether they are current. Shared by scripts/music.mjs
// and test/music.test.ts.
import '../test/ts-imports.ts';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ENVELOPE_VERSION = 4;
export const root = join(import.meta.dirname, '..');
export const analysisFile = join(root, 'scripts', 'music-analysis.mjs');
const releases = join(root, 'src', 'releases');

const sha1 = (data) => createHash('sha1').update(data).digest('hex');

/**
 * The hash of a source file's text with its line endings made `\n`: Git checks it out with CRLF on
 * Windows (core.autocrlf) and LF on the Ubuntu runner, and both must give the same hash, or CI takes
 * every committed envelope for stale.
 */
export const sourceHash = (text) => sha1(text.replace(/\r\n?/g, '\n'));
/** The analysis and the drums file reader together: a change to either makes every envelope again. */
export const analysisHash = () =>
  sourceHash(readFileSync(analysisFile, 'utf8') + readFileSync(join(root, 'scripts', 'midi.mjs'), 'utf8'));
export const fileHash = (path) => sha1(readFileSync(path));

/**
 * Every song with `audio`, as on the site (folders and files starting with _ left out):
 * `key` is 'album/slug' (the track number dropped, as the site links it), `mp3` and `envelope` are paths,
 * `present` says whether the mp3 is in this checkout.
 */
export async function songsWithAudio() {
  const list = [];
  for (const album of readdirSync(releases).filter((a) => !a.startsWith('_') && existsSync(join(releases, a, 'songs')))) {
    for (const file of readdirSync(join(releases, album, 'songs')).filter((f) => /^\d+-.+\.ts$/.test(f))) {
      const song = (await import(pathToFileURL(join(releases, album, 'songs', file)).href)).default;
      if (!song.audio) continue;
      const name = file.replace(/\.ts$/, '');
      const mp3 = join(root, 'public', song.audio);
      list.push({
        album,
        name,
        key: `${album}/${name.replace(/^\d+-/, '')}`,
        song,
        mp3,
        present: existsSync(mp3),
        envelope: join(releases, album, 'songs', `${name}.music.json`),
        // The song's drum part, exported from the DAW: the only source of the world's rhythm.
        drums: join(releases, album, 'songs', `${name}.drums.mid`),
      });
    }
  }
  return list;
}

/** The stored envelope, or undefined when there is none or it does not parse. */
export function readEnvelope(path) {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
}

/** The drums file's hash, or null when the song has none. */
export const drumsHash = (path) => (existsSync(path) ? fileHash(path) : null);

/** The drums file's hash with how the song places it (`Song.drums`), or null when the song has none. */
export const drumsKey = (path, placing) => (existsSync(path) ? `${fileHash(path)}${placing ? ` ${JSON.stringify(placing)}` : ''}` : null);

/** Whether an envelope was made from this mp3 and drums file (or none) with this analysis. */
export const isCurrent = (envelope, mp3Hash, analysis, drums = null) =>
  envelope?.version === ENVELOPE_VERSION && envelope.mp3 === mp3Hash && envelope.analysis === analysis && (envelope.drums ?? null) === drums;

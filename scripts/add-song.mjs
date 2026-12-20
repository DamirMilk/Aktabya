// npm run add-song -- foggy-valley "River Mouth" [YYYY-MM-DD]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDate, slugOf, today } from './slug.mjs';
import { lengthOf, mp3Seconds } from './mp3-length.mjs';

const [album, title, date = today()] = process.argv.slice(2);
const root = join(import.meta.dirname, '..');

const fail = (message) => {
  console.error(message);
  console.error('Usage: npm run add-song -- <album-folder> "Song title" [YYYY-MM-DD]');
  process.exit(1);
};

const albums = readdirSync(join(root, 'src', 'releases')).filter((f) => !f.startsWith('.'));
if (!album || !albums.includes(album)) fail(`Which album? One of: ${albums.join(', ')}`);
if (!title?.trim()) fail('Give the song a title.');
if (!isDate(date)) fail(`"${date}" is not a date like 2027-03-12.`);

const slug = slugOf(title);
if (!slug) fail('The title needs at least one Latin letter or digit, it becomes the link.');

const songs = join(root, 'src', 'releases', album, 'songs');
mkdirSync(songs, { recursive: true });
const existing = readdirSync(songs).map((f) => /^_?(\d+)-(.+)\.ts$/.exec(f)).filter(Boolean);
if (existing.some((m) => m[2] === slug)) fail(`${album} already has a song called ${slug}.`);

// Next track number. Files with an underscore (hidden drafts) count too, so numbers never clash.
const number = String(Math.max(0, ...existing.map((m) => Number(m[1]))) + 1).padStart(2, '0');
const name = `${number}-${slug}`;
const audio = `/audio/${album}/${name}.mp3`;
const hasAudio = existsSync(join(root, 'public', audio));
mkdirSync(join(root, 'public', 'audio', album), { recursive: true });

const file = `import { defineSong } from '../../../engine/types';

export default defineSong({
  title: ${JSON.stringify(title)},
  date: '${date}',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
${
  hasAudio
    ? `  // The mp3's length: the timeline is drawn to it (npm test checks it against the mp3).\n  length: '${lengthOf(mp3Seconds(readFileSync(join(root, 'public', audio))) ?? 210)}',\n  audio: '${audio}',`
    : `  // How long the song is. The timeline is drawn to it, and the camera keeps time with it until there is an mp3.\n  // Set it to the mp3's length when it comes (npm test checks).\n  length: '3:30',\n  // Put the mp3 in public${audio} and remove the //.\n  // audio: '${audio}',`
}
  // Without a view the camera stops between the song before and the way out.
  // To place it: npm run dev, press F to fly there, K to copy the view, paste it here as view: { ... }
});
`;

writeFileSync(join(songs, `${name}.ts`), file);
console.log(`Created src/releases/${album}/songs/${name}.ts
${hasAudio ? `Uses public${audio}. To see the world answer it locally: npm run music ${album}/${slug}` : `No audio yet: put the mp3 at public${audio} and uncomment the audio line.`}

It is on the site now: npm run dev, then open /#${album}/${slug}
Push to main and the deploy workflow publishes it.`);

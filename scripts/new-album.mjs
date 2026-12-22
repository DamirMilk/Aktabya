// npm run new-album -- "Foggy Valley" [single|ep|lp] [YYYY-MM-DD]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDate, slugOf, today } from './slug.mjs';

const [title, type = 'lp', date = today()] = process.argv.slice(2);

const fail = (message) => {
  console.error(message);
  console.error('Usage: npm run new-album -- "Foggy Valley" [single|ep|lp] [YYYY-MM-DD]');
  process.exit(1);
};

if (!title?.trim()) fail('Give the album a title.');
if (!['single', 'ep', 'lp'].includes(type)) fail(`"${type}" is not single, ep or lp.`);
if (!isDate(date)) fail(`"${date}" is not a date like 2027-03-12.`);

const slug = slugOf(title);
if (!slug) fail('The title needs at least one Latin letter or digit, it becomes the link.');

const folder = join(import.meta.dirname, '..', 'src', 'releases', slug);
if (existsSync(folder)) fail(`src/releases/${slug} already exists.`);

const release = `import { defineRelease } from '../../engine/types';

export default defineRelease({
  title: ${JSON.stringify(title)},
  type: '${type}',
  date: '${date}',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'YouTube' }],

  ink: '#f4efe6',
  align: 'left',
  lettering: { width: 100, weight: 700 },
  arrival: 'mist', // mist, flare, warp or burn

  atmosphere: {
    sky: { zenith: '#1b2a41', horizon: '#c98f72', falloff: 2.6, stars: 0.4, clouds: 0 },
    sun: { direction: [0.2, 0.12, -1], color: '#ffd0a0', intensity: 2.2 },
    fog: { density: 0.006, height: 30, drift: 0.4 },
  },

  // The way in and the way out; the songs sit in between. Run the site, press F to fly around
  // and K to copy a view.
  arrive: [{ position: [0, 60, 120], target: [0, 10, -40] }],
  leave: [{ position: [0, 18, -20], target: [0, 40, -160] }],

  // Generated background under the songs: wind, sea, void or storm.
  sound: { ambience: 'wind' },
  scene: () => import('./Scene'),
});
`;

const scene = `import { fbm, Particles, Pines, Terrain, useSpots } from '../../kit';

/** Ground height at a point, in metres. */
const height = (x: number, z: number) => fbm(x * 0.012, z * 0.012) * 34 + Math.abs(x) * 0.12;

export default function Scene() {
  const trees = useSpots(900, 1, (rand) => {
    const x = (rand() - 0.5) * 300;
    const z = 80 - rand() * 320;
    if (Math.abs(x) < 14) return null; // Keep the camera's path free.
    return { position: [x, height(x, z) - 0.3, z], scale: 6 + rand() * 12, rotation: [0, rand() * 6.28, 0] };
  });

  return (
    <>
      <Terrain height={height} size={[420, 520]} center={[0, -120]} flat="#3b3a35" steep="#26221f" />
      <Pines spots={trees} color="#17201d" near={(x, z) => Math.abs(x) < 45 && z > -60} />
      <Particles color="#ffd9b0" count={300} />
    </>
  );
}
`;

mkdirSync(join(folder, 'songs'), { recursive: true });
writeFileSync(join(folder, 'release.ts'), release);
writeFileSync(join(folder, 'Scene.tsx'), scene);
mkdirSync(join(import.meta.dirname, '..', 'public', 'audio', slug), { recursive: true });

console.log(`Created src/releases/${slug}

  release.ts  texts, links, colours, the way in and out
  Scene.tsx   the 3D world
  songs/      one file per song: npm run add-song -- ${slug} "Song title"

and public/audio/${slug}/ for the mp3s.

It is already on the site: npm run dev, then open /#${slug}`);

import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Gorge",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/10-the-gorge.mp3 and remove the //.
  // audio: '/audio/foggy-valley/10-the-gorge.mp3',
  // In front of the pool, looking up the waterfall.
  // Up out of the roofless chapel first, then down to the pool.
  via: [
    { position: [715, 167, -1256.5], target: [740, 170, -1240] },
    { position: [713, 176, -1263], target: [760, 168, -1290] },
    { position: [775, 170, -1290], target: [850, 170, -1365] },
    { position: [862, 173, -1378], target: [915, 180, -1470] },
  ],
  view: { position: [903, 172.5, -1446], target: [944, 206, -1514], fov: 58 },
  // The warmth gone: blue-grey, the light flat and cold.
  atmosphere: {
    sky: { zenith: '#52606b', horizon: '#aab2b4', falloff: 2.3 },
    sun: { direction: [0.3, 0.2, -1], color: '#d9dfe6', intensity: 0.65, glow: 0.4 },
    fog: { density: 0.013, base: 155 },
    exposure: 0.95,
  },
  // A dark place: light text.
  ink: '#e9e7e1',
});

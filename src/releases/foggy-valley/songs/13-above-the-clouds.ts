import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "Above the Clouds",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/13-above-the-clouds.mp3 and remove the //.
  // audio: '/audio/foggy-valley/13-above-the-clouds.mp3',
  // Out of the fog, over the sea of clouds.
  via: [
    { position: [1450, 363, -1908], target: [1560, 382, -1962] },
  ],
  view: { position: [1592, 424, -1974], target: [1960, 395, -2170], fov: 58 },
  // Above the clouds: a warm low sun over the cloud sea.
  atmosphere: {
    sky: { zenith: '#6b7d8b', horizon: '#e2d6c6', falloff: 2.6 },
    sun: { direction: [0.85, 0.1, -0.45], color: '#ffd9a8', intensity: 1.3, glow: 1, disc: 0.5 },
    fog: { density: 0.008, base: 378 },
    exposure: 1.04,
  },
});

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
  // Put the mp3 in public/audio/foggy-valley/12-above-the-clouds.mp3 and remove the //.
  // audio: '/audio/foggy-valley/12-above-the-clouds.mp3',
  // Out of the fog, over the sea of clouds.
  via: [
    { position: [1450, 363, -1908], target: [1560, 382, -1962] },
  ],
  view: { position: [1592, 424, -1974], target: [1960, 395, -2170], fov: 58 },
  atmosphere: { fog: { base: 378 } },
});

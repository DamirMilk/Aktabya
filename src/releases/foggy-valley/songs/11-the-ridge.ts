import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Ridge",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/11-the-ridge.mp3 and remove the //.
  // audio: '/audio/foggy-valley/11-the-ridge.mp3',
  // Along the ridge.
  via: [
    { position: [1112, 262, -1694], target: [1180, 272, -1752] },
    { position: [1200, 283, -1768], target: [1290, 318, -1828] },
  ],
  view: { position: [1326, 328.5, -1846], target: [1440, 349, -1903], fov: 55 },
  atmosphere: { fog: { base: 305 } },
});

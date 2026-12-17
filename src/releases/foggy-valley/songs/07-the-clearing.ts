import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Clearing",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/07-the-clearing.mp3 and remove the //.
  // audio: '/audio/foggy-valley/07-the-clearing.mp3',
  // At the edge of the clearing.
  via: [
    { position: [330, 87, -1134], target: [420, 108, -1190] },
  ],
  view: { position: [460, 119, -1214], target: [486, 118, -1240], fov: 52 },
  atmosphere: { fog: { base: 100 } },
});

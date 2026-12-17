import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Mill",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/04-the-mill.mp3 and remove the //.
  // audio: '/audio/foggy-valley/04-the-mill.mp3',
  // Across the river from the mill, at window height.
  via: [
    { position: [2.6, 4.5, -335], target: [60, 9, -340] },
    { position: [-11.5, 5.5, -400], target: [-4.5, 6, -480] },
    { position: [-8.5, 6, -470], target: [14, 7, -560] },
  ],
  view: { position: [8, 6.5, -562], target: [28, 5.5, -589], fov: 52 },
  // Morning: the light a little higher, the fog a little thinner.
  atmosphere: {
    sun: { direction: [0.3, 0.42, -1], intensity: 1.2, glow: 0.5 },
    fog: { density: 0.012 },
  },
});

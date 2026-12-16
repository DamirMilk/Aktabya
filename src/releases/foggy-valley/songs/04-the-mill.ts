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
  view: { position: [-6, 6.5, -536], target: [27, 7.5, -586], fov: 52 },
});

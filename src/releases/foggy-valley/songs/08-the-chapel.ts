import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Chapel",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/08-the-chapel.mp3 and remove the //.
  // audio: '/audio/foggy-valley/08-the-chapel.mp3',
  // Through the chapel's window, out over the drop.
  via: [
    { position: [575, 146, -1261], target: [680, 156, -1268] },
    { position: [690, 163, -1272], target: [738, 158, -1238] },
  ],
  view: { position: [716, 162.5, -1254], target: [790, 118, -1120], fov: 58 },
  atmosphere: { fog: { base: 145 } },
});

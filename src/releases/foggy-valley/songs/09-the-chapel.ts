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
  // Put the mp3 in public/audio/foggy-valley/09-the-chapel.mp3 and remove the //.
  // audio: '/audio/foggy-valley/09-the-chapel.mp3',
  // In over the chapel's low end wall; from inside, through its window, out over the drop.
  via: [
    { position: [575, 146, -1261], target: [680, 160, -1268] },
    { position: [694, 174, -1275], target: [730, 160, -1235] },
  ],
  view: { position: [713.1, 162, -1259.2], target: [758, 133, -1176], fov: 58 },
  // Dusk: what is left of the sun lies beyond the window.
  atmosphere: {
    sky: { zenith: '#55606a', horizon: '#b3aea6', falloff: 2.4 },
    sun: { direction: [0.45, 0.06, 0.9], color: '#efc4a0', intensity: 0.6, glow: 0.9 },
    fog: { density: 0.013, base: 145 },
    ambient: 1.45,
  },
  // A dark place: light text.
  ink: '#e9e7e1',
});

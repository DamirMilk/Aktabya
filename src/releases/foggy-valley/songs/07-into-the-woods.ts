import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "Into the Woods",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/07-into-the-woods.mp3 and remove the //.
  // audio: '/audio/foggy-valley/07-into-the-woods.mp3',
  // Among the trunks, climbing.
  via: [
    { position: [48, 17, -965], target: [130, 30, -1035] },
    { position: [128, 36, -1030], target: [215, 56, -1078] },
  ],
  view: { position: [212, 55, -1068], target: [300, 76, -1120], fov: 55 },
  // Grey noon in the forest, the sun high enough for beams through the gaps.
  atmosphere: {
    sky: { zenith: '#74848a', horizon: '#c4cac7', falloff: 2 },
    sun: { direction: [0.25, 0.85, -0.5], color: '#fff3dd', intensity: 1.2, glow: 0.45 },
    fog: { density: 0.01, height: 28, base: 40 },
  },
  // A dark place: light text.
  ink: '#e9e7e1',
});

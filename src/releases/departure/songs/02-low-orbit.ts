import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Low Orbit',
  date: '2026-03-20',
  tagline: 'One line about it.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/departure/ and remove the // to hear it.
  // audio: '/audio/departure/02-low-orbit.mp3',
  // No view yet: the camera stops halfway between its neighbours. Press F and K in the dev site to place it.
});

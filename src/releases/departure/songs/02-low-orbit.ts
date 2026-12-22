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
  // The ringed planet: the sun from the right, so half of it lies in shadow.
  atmosphere: { sun: { direction: [0.85, 0.28, -0.35], color: '#fff3e2', intensity: 4 } },
  // No view: the camera stays on the deck, as at every song of the album (see release.ts).
});

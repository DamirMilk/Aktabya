import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Prologue',
  date: '2025-10-10',
  tagline: 'A hundred years to get here, a hundred and fifty to split into sides.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/another-planet/ and remove the // to hear it.
  // audio: '/audio/another-planet/01-prologue.mp3',
  // High over the valley: the whole new planet at once.
  view: { position: [4, 34, -20], target: [20, 24, -160], fov: 55 },
});

import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'New World',
  date: '2025-10-10',
  tagline: 'The cities, the sides, and one rule: same with same.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/another-planet/ and remove the // to hear it.
  // audio: '/audio/another-planet/02-new-world.mp3',
  // Down on the river, among the glowing stalks.
  view: { position: [-15, -2, -78], target: [-10, 3, -130], fov: 55 },
});

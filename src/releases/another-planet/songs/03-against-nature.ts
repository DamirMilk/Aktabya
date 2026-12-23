import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Against Nature',
  date: '2025-10-10',
  tagline: 'They met and fell in love. The regime has a word for that.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/another-planet/ and remove the // to hear it.
  // audio: '/audio/another-planet/03-against-nature.mp3',
  // Hidden low between the rocks, the sun behind the tower.
  view: { position: [-12, 0, -130], target: [-50, 14, -160], fov: 55 },
});

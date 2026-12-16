import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'First Light',
  date: '2026-10-02',
  tagline: 'The mist lifts off the water, just for a minute.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/ and remove the // to hear it.
  // audio: '/audio/foggy-valley/01-first-light.mp3',
  view: { position: [5, 14, 44], target: [-22, 5, -60], fov: 50 },
});

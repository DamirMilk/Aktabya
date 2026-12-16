import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Lantern',
  date: '2026-11-13',
  tagline: 'Somebody left it burning on the boat.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/ and remove the // to hear it.
  // audio: '/audio/foggy-valley/02-lantern.mp3',
  view: { position: [-3, 3.6, -20], target: [-34, 5.5, -80], fov: 50 },
});

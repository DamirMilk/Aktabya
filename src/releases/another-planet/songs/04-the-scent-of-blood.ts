import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'The Scent of Blood',
  date: '2025-10-10',
  tagline: 'War is in the air.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/another-planet/ and remove the // to hear it.
  // audio: '/audio/another-planet/04-the-scent-of-blood.mp3',
  // Out of the valley, the whole horizon red.
  atmosphere: { sky: { zenith: '#1d0a1c', horizon: '#a52c18' }, sun: { color: '#ff7a4a' } },
  view: { position: [-8, 14, -210], target: [-60, 30, -330], fov: 55 },
});

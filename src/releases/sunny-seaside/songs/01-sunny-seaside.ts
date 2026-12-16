import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Sunny Seaside',
  date: '2026-08-14',
  tagline: 'Salt, glare, and a boat that never comes closer.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/sunny-seaside/ and remove the // to hear it.
  // audio: '/audio/sunny-seaside/01-sunny-seaside.mp3',
  via: [
    { position: [18, 13, 58], target: [52, 5, -110], fov: 52 },
  ],
  view: { position: [30, 3.4, 4], target: [76, 9, -150], fov: 50 },
});

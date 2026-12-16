import { defineSong } from '../../../engine/types';

// Placeholder song.
export default defineSong({
  title: 'Nobody on the Bank',
  date: '2027-01-22',
  tagline: 'The last one before the valley closes.',
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/ and remove the // to hear it.
  // audio: '/audio/foggy-valley/03-nobody-on-the-bank.mp3',
  view: { position: [-9, 5.5, -44], target: [-26, 14, -120], fov: 52 },
});

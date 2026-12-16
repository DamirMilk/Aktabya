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
  // Under the bridge, then turn to look back at it.
  via: [
    { position: [-8, 4, -105], target: [2, 5, -190] },
    { position: [3.2, 3.2, -205], target: [14.2, 6, -280] },
    { position: [14.8, 2.8, -266], target: [-6, 6, -318] },
    { position: [15.6, 3.4, -286], target: [-30, 8, -280] },
  ],
  view: { position: [14.4, 4.2, -300], target: [14.2, 7, -240], fov: 52 },
});

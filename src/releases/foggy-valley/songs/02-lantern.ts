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
  // On down the river, round the last bend. Arrival gets most of this way and ends with the lantern in sight.
  via: [
    { position: [-4, 5, 198], target: [10, 4.2, 105] },
    { position: [8, 4.5, 130], target: [8, 4, 30] },
    { position: [9.5, 4.2, 60], target: [-8, 3.5, -50] },
  ],
  startsAt: 0.75,
  view: { position: [-3, 3.6, -20], target: [-34, 5.5, -80], fov: 50 },
});

import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "The Tarn",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/10-the-tarn.mp3 and remove the //.
  // audio: '/audio/foggy-valley/10-the-tarn.mp3',
  // Up beside the waterfall, over its lip, and low across the lake.
  via: [
    { position: [922, 212, -1476], target: [948, 236, -1526] },
    { position: [940, 257, -1512], target: [1000, 252, -1588] },
  ],
  view: { position: [1030, 260.8, -1622], target: [1072, 262, -1690], fov: 55 },
  atmosphere: { fog: { base: 240 } },
});

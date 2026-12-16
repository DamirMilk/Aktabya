import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "Into the Woods",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/06-into-the-woods.mp3 and remove the //.
  // audio: '/audio/foggy-valley/06-into-the-woods.mp3',
  // Among the trunks, climbing.
  via: [
    { position: [48, 17, -965], target: [130, 30, -1035] },
    { position: [128, 36, -1030], target: [215, 56, -1078] },
  ],
  view: { position: [212, 55, -1068], target: [300, 76, -1120], fov: 55 },
  atmosphere: { fog: { base: 40 } },
});

import { defineSong } from '../../../engine/types';

// Placeholder song: the title is only the name of the place.
export default defineSong({
  title: "Sheep Meadow",
  date: '2027-01-22',
  tagline: 'One line about it.',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Placeholder length, so the camera moves on without an mp3. A real mp3 brings its own.
  length: '0:40',
  // Put the mp3 in public/audio/foggy-valley/05-sheep-meadow.mp3 and remove the //.
  // audio: '/audio/foggy-valley/05-sheep-meadow.mp3',
  // Low over the herd.
  via: [
    { position: [10.8, 8, -640], target: [6, 7, -740] },
    { position: [6, 17, -745], target: [8, 6, -850] },
  ],
  view: { position: [14, 8, -836], target: [38, 1.5, -882], fov: 55 },
});

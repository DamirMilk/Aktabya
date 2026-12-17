import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Salt Cedar',
  date: '2026-08-14',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // Only used while the mp3 cannot tell; it brings its own length.
  length: '3:02',
  audio: '/audio/salt-cedar/01-salt-cedar.mp3',
  via: [
    { position: [18, 13, 58], target: [52, 5, -110], fov: 52 },
  ],
  view: { position: [30, 3.4, 4], target: [76, 9, -150], fov: 50 },
});

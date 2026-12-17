import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Arrival',
  date: '2026-10-02',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // The mp3's length: the timeline is drawn to it.
  length: '3:31',
  audio: '/audio/foggy-valley/01-arrival.mp3',
  // The river bend at dawn, the mist on the water.
  view: { position: [5, 14, 44], target: [-22, 5, -60], fov: 50 },
});

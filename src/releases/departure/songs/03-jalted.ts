import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Jalted',
  date: '2026-03-20',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // The mp3's length: the timeline is drawn to it (npm test checks it against the mp3).
  length: '1:03',
  audio: '/audio/departure/03-jalted.mp3',
  // No view: the camera stops halfway between Low Orbit and Reentry, among the asteroids by the ringed planet.
});

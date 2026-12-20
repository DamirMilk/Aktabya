import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Hungry Soil',
  date: '2026-12-17',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // The mp3's length: the timeline is drawn to it (npm test checks it against the mp3).
  length: '2:41',
  audio: '/audio/foggy-valley/06-hungry-soil.mp3',
  // The drums file says 247 bpm; the song runs at half that. Fitted to the mp3 (2026-12-20); the first
  // kick could also be an eighth earlier or later (0:11.42, 0:11.91): set it to where it is heard.
  drums: { bpm: 123.54, firstNote: 11.67 },
  // Over the graveyard wall, looking down across the graves at the one still open (zones/Graveyard.tsx).
  view: { position: [43, 11, -955], target: [61, 8.2, -967], fov: 55 },
  // Colder and greyer than the meadow and the woods around it: the sun weaker, the fog closer.
  atmosphere: {
    sky: { zenith: '#6c7a7f', horizon: '#bcc1bf', falloff: 2 },
    sun: { direction: [0.25, 0.8, -0.5], color: '#e9ebe6', intensity: 0.9, glow: 0.25 },
    fog: { density: 0.0095, height: 28, drift: 0.7 },
    ambient: 0.95,
  },
});

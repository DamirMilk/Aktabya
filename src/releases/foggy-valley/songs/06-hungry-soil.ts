import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Hungry Soil',
  date: '2026-12-17',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // The mp3's length: the timeline is drawn to it (npm test checks it against the mp3).
  length: '2:41',
  audio: '/audio/foggy-valley/06-hungry-soil.mp3',
  // Over the meadow's last wall, looking down across the ploughed field (zones/Field.tsx).
  view: { position: [26, 13, -950], target: [70, 9, -984], fov: 55 },
  // Between the meadow's flat noon and the grey of the woods: drier, a little warmer, less fog.
  atmosphere: {
    sky: { zenith: '#77868a', horizon: '#c8cbc6', falloff: 2 },
    sun: { direction: [0.3, 0.85, -0.45], color: '#f6ecdc', intensity: 1.15, glow: 0.35 },
    fog: { density: 0.007, height: 30, drift: 0.4 },
    ambient: 1.05,
  },
});

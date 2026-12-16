import { defineRelease } from '../../engine/types';

// Placeholder. Replace the texts, keep or change the world. Songs are in songs/.
export default defineRelease({
  title: 'Sunny Seaside',
  type: 'single',
  date: '2026-08-14',
  tagline: 'Salt, glare, and a boat that never comes closer.',
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'YouTube' }],

  ink: '#fffaf0',
  align: 'left',
  lettering: { width: 128, weight: 760 },
  arrival: 'flare',

  atmosphere: {
    sky: { zenith: '#1d63b8', horizon: '#b4d6e6', falloff: 2.6, clouds: 0.42 },
    sun: { direction: [0.42, 0.42, -1], color: '#fff0cf', intensity: 3.4, disc: 1.1, glow: 0.7 },
    fog: { density: 0.0011, height: 70 },
    ambient: 1.1,
    exposure: 0.95,
    grain: 0.04,
  },

  // The way in and the way out. Run the site, press F to fly around and K to copy a view.
  arrive: [
    { position: [4, 92, 150], target: [38, 8, -60], fov: 54 },
  ],
  leave: [
    { position: [48, 7, -40], target: [96, 34, -210], fov: 54 },
    { position: [60, 34, -74], target: [110, 190, -260], fov: 62 },
  ],

  sound: { ambience: 'sea' },
  scene: () => import('./Scene'),
});

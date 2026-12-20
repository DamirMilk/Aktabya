import { defineRelease } from '../../engine/types';

// Placeholder. Replace the texts, keep or change the world. Songs are in songs/.
export default defineRelease({
  title: 'Foggy Valley',
  type: 'lp',
  date: '2026-12-04',
  tagline: 'A river, a lantern, and nobody on the bank.',
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'YouTube' }],

  ink: '#101715',
  align: 'left',
  lettering: { width: 72, weight: 640 },

  atmosphere: {
    sky: { zenith: '#6d7d82', horizon: '#c3cbc8', falloff: 2.2 },
    sun: { direction: [0.35, 0.3, -1], color: '#fff1da', intensity: 1.1, disc: 0, glow: 0.55 },
    fog: { density: 0.014, height: 24, drift: 0.85 },
    grain: 0.06,
  },

  // The way in and the way out. Run the site, press F to fly around and K to copy a view.
  arrive: [
    { position: [4, 36, 104], target: [-14, 10, -40], fov: 48 },
  ],
  leave: [
    { position: [1690, 478, -2030], target: [2200, 420, -2310], fov: 56 },
  ],
  // Twelve songs and their waypoints make a long scroll; a little less per song keeps it a journey.
  pace: 0.85,

  sound: { ambience: 'wind' },
  // While a song plays: every kick swings the pines and rings the river. Holes in the fog on the accents
  // (fog: 1) are built but off: as large as they need to be to show, they break the flash rule (see #20).
  react: { motion: 1 },
  scene: () => import('./Scene'),
});

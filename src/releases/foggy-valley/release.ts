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

  atmosphere: {
    sky: { zenith: '#6d7d82', horizon: '#c3cbc8', falloff: 2.2 },
    sun: { direction: [0.35, 0.3, -1], color: '#fff1da', intensity: 1.1, disc: 0, glow: 0.55 },
    fog: { density: 0.014, height: 24, drift: 0.85 },
    grain: 0.06,
  },

  // The way in and the way out. Run the site, press F to fly around and K to copy a view.
  arrive: [
    // Far up the river: Arrival (3:31) flies from here down to the lantern boat at z -58.
    { position: [-4, 38, 585], target: [8, 12, 440], fov: 48 },
  ],
  leave: [
    { position: [1690, 478, -2030], target: [2200, 420, -2310], fov: 56 },
  ],
  // Twelve songs and their waypoints make a long scroll; a little less per song keeps it a journey.
  pace: 0.85,

  sound: { ambience: 'wind' },
  // While a song plays: everything comes from ahead at us, against us, each strike from another distance.
  // The kick drives a wall of fog, the snare a gust through the pines, the ride a wave; the crash sends
  // the birds up.
  react: { fog: 1, motion: 1 },
  scene: () => import('./Scene'),
});

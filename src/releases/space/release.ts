import { defineRelease } from '../../engine/types';

// Placeholder. Replace the texts, keep or change the world. Songs are in songs/.
export default defineRelease({
  title: 'Space',
  type: 'ep',
  date: '2026-03-20',
  tagline: 'Four songs recorded with the windows shut.',
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'Vinyl' }],

  ink: '#e9eefc',
  align: 'right',
  lettering: { width: 150, weight: 300 },
  arrival: 'warp',

  atmosphere: {
    sky: { zenith: '#04050c', horizon: '#080b18', falloff: 1, stars: 1 },
    sun: { direction: [0.85, 0.28, -0.35], color: '#fff3e2', intensity: 4, disc: 1.4, glow: 0.12 },
    fog: { density: 0 },
    ambient: 0.35,
    exposure: 1.15,
    grain: 0.05,
  },

  // The way in and the way out. Run the site, press F to fly around and K to copy a view.
  arrive: [
    { position: [-40, 24, 60], target: [-120, 12, -500], fov: 62, roll: -10 },
    { position: [4, 4, -70], target: [-140, 6, -560], fov: 52, roll: 6 },
  ],
  leave: [
    { position: [30, -6, -300], target: [10, -10, -1000], fov: 50, roll: 2 },
    { position: [52, -16, -960], target: [64, -24, -1500], fov: 48, roll: -6 },
  ],

  sound: { ambience: 'void' },
  scene: () => import('./Scene'),
});

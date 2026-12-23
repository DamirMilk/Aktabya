import { defineRelease } from '../../engine/types';

// Placeholder. Replace the texts, keep or change the world. Songs are in songs/.
export default defineRelease({
  title: 'Another Planet',
  type: 'ep',
  date: '2025-10-10',
  tagline: "Four songs from an album that isn't out yet. Year 2350, still arguing.",
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'Vinyl' }],

  ink: '#fff1e2',
  align: 'left',
  arrival: 'burn',

  atmosphere: {
    sky: { zenith: '#2a1748', horizon: '#d9784f', falloff: 2.4, stars: 0.5 },
    sun: { direction: [-0.5, 0.13, -1], color: '#ffb27a', intensity: 3.2, disc: 2.2, glow: 0.75 },
    fog: { density: 0.0042, height: 26, drift: 0.4 },
    ambient: 0.8,
    grain: 0.06,
  },

  // The way in and the way out. Run the site, press F to fly around and K to copy a view.
  arrive: [
    { position: [60, 120, 190], target: [-10, 10, -40], fov: 60, roll: 8 },
    { position: [26, 22, 74], target: [-14, 14, -90], fov: 54, roll: -2 },
    { position: [4, 5.5, 8], target: [-12, 12, -90], fov: 50 },
  ],
  leave: [
    { position: [-14, 24, -262], target: [-90, 44, -420], fov: 50 },
  ],

  sound: { ambience: 'storm' },
  scene: () => import('./Scene'),
});

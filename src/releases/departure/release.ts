import { defineRelease, type View } from '../../engine/types';

/**
 * Where the camera stays: at the height of the window's middle, 33 m from it, looking out. The target is
 * the glass, not something far outside: the camera's sway with the mouse and its creep grow with the
 * distance to it, and at 93 m the whole hall swung.
 */
const DECK: View = { position: [0, 24, 33], target: [0, 24, 0], fov: 55 };

// Placeholder. Replace the texts, keep or change the world. Songs are in songs/.
export default defineRelease({
  title: 'Departure',
  type: 'ep',
  date: '2026-03-20',
  tagline: 'Four songs recorded with the windows shut.',
  links: [{ label: 'Spotify' }, { label: 'Bandcamp' }, { label: 'Vinyl' }],

  ink: '#e9eefc',
  align: 'right',
  lettering: { width: 150, weight: 300 },
  arrival: 'warp',

  atmosphere: {
    // Space, with Earth's light from below: `ground` lights the deck faintly as earthshine.
    sky: { zenith: '#01030a', horizon: '#030816', ground: '#3a4f72', falloff: 1, stars: 0 },
    sun: { direction: [0.35, 1, -0.8], color: '#fff6ea', intensity: 1.6, disc: 0, glow: 0.05 },
    fog: { density: 0 },
    ambient: 0.45,
    exposure: 1,
    grain: 0.035,
  },

  // The camera stands on the deck for the whole album (Phase 4 of the plan makes every song a warp to
  // its own place outside). Songs without a view take the deck's: between `arrive`'s last view and
  // `leave`'s first, which are the same. The way out flies to the glass.
  arrive: [DECK],
  leave: [DECK, { position: [0, 24, 6], target: [0, 22, -90], fov: 50 }],

  sound: { ambience: 'void' },
  scene: () => import('./Scene'),
});

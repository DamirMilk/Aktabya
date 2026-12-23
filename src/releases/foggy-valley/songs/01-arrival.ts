import { defineSong } from '../../../engine/types';

export default defineSong({
  title: 'Arrival',
  date: '2026-10-02',
  // Add href: 'https://...' when the link exists. Until then the button is dimmed.
  links: [{ label: 'Spotify' }, { label: 'YouTube' }],
  // The mp3's length: the timeline is drawn to it.
  length: '3:31',
  audio: '/audio/foggy-valley/01-arrival.mp3',
  // Down the river at dawn at 2 m/s: from above the trees down to the water, round its bends, until
  // the lantern comes out of the fog. This is halfway, low over the river (its middle: `river` in terrain.ts).
  via: [
    { position: [11, 26, 470], target: [4, 9, 350] },
    { position: [4, 12, 385], target: [-6, 5, 285] },
    { position: [-1, 7.5, 325], target: [-14, 5, 235] },
  ],
  view: { position: [-14, 5.5, 250], target: [4, 4.5, 160], fov: 50 },
});

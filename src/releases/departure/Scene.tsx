import { useRef } from 'react';
import { journey } from '../../engine/journey';
import { smoothstep, useWorldFrame } from '../../kit';
import { Deck } from './Deck';
import { outside, Outside, TURN } from './Outside';
import { ringed } from './ringed';
import { RingedWorld } from './RingedWorld';

/**
 * Departure: the voyage seen from the observation deck at the ship's bow. The camera stays on the deck
 * for the whole album; what is outside the window follows where the camera is along the songs
 * (`place`: k at song k's stop, k to k + 1 while song k plays):
 *
 * - the first song: Earth, close at first, the ship backing away from it all the time; over its second half the ship pitches up and away
 *   (`TURN_FROM` to `TURN_TO`) and gathers speed (`SPEED_FROM` to `SPEED_TO`);
 * - then the voyage, stars streaming past;
 * - song `RINGED`: past a ringed planet, through its asteroid belt (RingedWorld.tsx);
 * - song `NEBULA`: the ship rushes up to the Gargantuan Nebula, flies into it for the whole song, and
 *   rushes on through it. A trial of a painted place; the others follow (ai/plans.local/departure.md).
 *
 * With reduced motion the ship barely moves: no streaks, the stars drift, the paintings stand still.
 */
const TURN_FROM = 0.5;
const TURN_TO = 0.88;
const SPEED_FROM = 0.75;
const SPEED_TO = 1.05;
/** How fast the stars stream at full speed (in the log of their distance from the middle, a second). */
const FLOW = 0.55;
/** Earth's size at the album's title and once left behind (1 as painted; smaller would show its edges). */
const EARTH_FROM = 2.6;
const EARTH_TO = 1;
/** Seconds in which the ship, waiting at one spot, backs off most of the way left. */
const EARTH_DRIFT = 60;
/** The song at the ringed planet, counted from 0. */
const RINGED = 1;
/** The song at the nebula, counted from 0. */
const NEBULA = 2;
/** The share of a song the rush to a place and the rush away from it take. */
const RUSH = 0.12;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function Voyage() {
  const waited = useRef(0);
  useWorldFrame(({ dt, place }) => {
    const still = journey.reducedMotion;
    outside.uTurn.value = TURN * smoothstep(TURN_FROM, TURN_TO, place);
    // Back with the song, and with the clock too, so it never stands still while nothing plays. Once
    // Earth is out of sight the clock starts over.
    waited.current = place >= TURN_TO ? 0 : waited.current + (still ? 0 : dt);
    const left = (1 - Math.min(Math.max((place + 1) / (TURN_TO + 1), 0), 1)) * Math.exp(-waited.current / EARTH_DRIFT);
    outside.uEarth.value = EARTH_TO * Math.pow(EARTH_FROM / EARTH_TO, left);

    ringed.at = place - RINGED;
    const here = smoothstep(-RUSH, 0, ringed.at) * (1 - smoothstep(1 - RUSH * 1.2, 1 - RUSH * 0.3, ringed.at));
    ringed.uShow.value = here;

    const k = place - NEBULA;
    const near = smoothstep(-RUSH, 0, k);
    const inside = Math.min(Math.max(k / (1 - RUSH), 0), 1);
    const gone = smoothstep(1 - RUSH, 1, k);
    outside.uNebula.value.set(
      smoothstep(-RUSH, -RUSH * 0.4, k) * (1 - smoothstep(1 - RUSH * 0.6, 1, k)),
      Math.exp(mix(Math.log(0.12), 0, near) + 0.16 * inside + 1.5 * gone),
      0.22 * inside + gone,
    );

    const cruise = smoothstep(SPEED_FROM, SPEED_TO, place);
    const rush = Math.max(near * (1 - near), gone * (1 - gone)) * 4;
    const speed = (cruise * (1 - 0.75 * near * (1 - gone)) * (1 - 0.92 * here) + rush * 0.6) * (still ? 0.08 : 1);
    outside.uSpeed.value = speed;
    outside.uFlow.value += dt * speed * FLOW;
    if (!still) outside.uLife.value += dt;
  });
  return null;
}

export default function Departure() {
  return (
    <>
      <Voyage />
      <Outside />
      <RingedWorld />
      <Deck />
    </>
  );
}

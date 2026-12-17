// The timeline's scale: pure maths, so it can be tested with plain node.
import type { Song } from './types.ts';

/** How long a song lasts when there is neither an mp3 to measure nor a `length`: a typical song. */
export const DEFAULT_SECONDS = 210;

/** '3:42' to 222. */
export const secondsOf = (length?: string): number | undefined => {
  const m = length && /^(\d+):([0-5]\d)$/.exec(length.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
};

/** A song's length for the timeline: its `length`, or a typical song's. */
export const songSeconds = (song: Pick<Song, 'length'>): number => secondsOf(song.length) ?? DEFAULT_SECONDS;

/**
 * The stretches between songs on the bar that are not a song playing (album title to its first
 * song, last song to the next album), as if they were a song this many seconds long.
 */
export const GAP_SECONDS = 20;

/** A release without songs yet, from its title to the next: enough bar for its name to show. */
export const EMPTY_SECONDS = 60;

/** A place on the scroll (in screens) and how much bar, in seconds, the stretch from the place before it takes. */
export interface Knot {
  at: number;
  seconds: number;
}

/**
 * The knots of a whole site: for every world its album title, each song's tick (the stretch up to the
 * next tick is the song itself, since it plays while the camera glides on to the next stop), and
 * after the last song where its glide ends. `centre(i, j)` is where a song's tick sits on the scroll
 * (`journey.centreOf`), `glideEnd(i)` where the glide after world i's last song ends, `end` the bottom of the page.
 */
export function knotsOf(
  worlds: { songs: Pick<Song, 'length'>[] }[],
  centre: (i: number, j?: number | null) => number,
  glideEnd: (i: number) => number,
  end: number,
): Knot[] {
  const knots: Knot[] = [];
  const after = (i: number) => (worlds[i].songs.length ? GAP_SECONDS : EMPTY_SECONDS);
  worlds.forEach((world, i) => {
    knots.push({ at: centre(i), seconds: i === 0 ? 0 : after(i - 1) });
    world.songs.forEach((_, j) => knots.push({ at: centre(i, j), seconds: j === 0 ? GAP_SECONDS : songSeconds(world.songs[j - 1]) }));
    const last = world.songs.length - 1;
    if (last >= 0) knots.push({ at: glideEnd(i), seconds: songSeconds(world.songs[last]) });
  });
  knots.push({ at: end, seconds: worlds.length ? after(worlds.length - 1) : GAP_SECONDS });
  return knots;
}

/** Where a place on the scroll (in screens) is on the bar, 0 to 1: linear between knots. */
export function barAt(knots: Knot[], x: number): number {
  const total = knots.reduce((sum, k) => sum + k.seconds, 0);
  if (total <= 0 || knots.length === 0) return 0;
  if (x <= knots[0].at) return 0;
  let done = 0;
  for (let k = 1; k < knots.length; k++) {
    const a = knots[k - 1];
    const b = knots[k];
    if (x <= b.at) return (done + (b.at > a.at ? ((x - a.at) / (b.at - a.at)) * b.seconds : b.seconds)) / total;
    done += b.seconds;
  }
  return 1;
}

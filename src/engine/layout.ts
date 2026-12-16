// Pure maths for the inside of one world: where the album and each song sit on the scroll,
// and the camera path through them. No DOM, no Three.js, so it can be tested with plain node.
import type { Shot, Vec3, View } from './types.ts';

/** Screens of scroll, before `pace`. */
export const SCREENS = {
  /** Time with the album title before the camera sets off. */
  album: 1.25,
  /** Flying from one stop to the next song. */
  travel: 1,
  /** Extra travel for every `via` point on the way. */
  via: 0.4,
  /** Standing at a song: its text shows and its audio plays. */
  song: 1,
  /** From the last song to the edge of the world. */
  leave: 1,
};

/** While at a song the camera creeps this far towards what it looks at, so it never stands dead still. */
const CREEP = 0.05;
const MAX_CREEP = 5;

/** A stretch of scroll inside one world, in screens from the world's start. */
export interface Mark {
  start: number;
  end: number;
}

export interface Layout {
  /** Scroll length of the world in screens, transitions included. */
  length: number;
  album: Mark;
  songs: Mark[];
}

interface Shape {
  pace?: number;
  songs: { via?: View[] }[];
}

/**
 * The world is fully on screen between 0.5 and length - 0.5; the half screen on each side
 * belongs to the transition to the neighbouring world.
 */
export function layoutOf({ pace = 1, songs }: Shape): Layout {
  const album = { start: 0.5, end: 0.5 + SCREENS.album * pace };
  let cursor = album.end;
  const marks = songs.map((song) => {
    cursor += (SCREENS.travel + SCREENS.via * (song.via?.length ?? 0)) * pace;
    const mark = { start: cursor, end: cursor + SCREENS.song * pace };
    cursor = mark.end;
    return mark;
  });
  cursor += SCREENS.leave * pace;
  return { length: cursor + 0.5, album, songs: marks };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function between(a: View, b: View, t: number): View {
  return {
    position: lerp3(a.position, b.position, t),
    target: lerp3(a.target, b.target, t),
    fov: lerp(a.fov ?? 55, b.fov ?? 55, t),
    roll: lerp(a.roll ?? 0, b.roll ?? 0, t),
  };
}

/**
 * Songs without a view get one on the straight line between the stops around them, evenly spaced.
 * So a new song shows up somewhere sensible before anyone has placed its camera.
 */
export function fillViews(arrive: View[], songs: { view?: View }[], leave: View[]): View[] {
  const out: (View | undefined)[] = songs.map((s) => s.view);
  let i = 0;
  while (i < out.length) {
    if (out[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && !out[j]) j++;
    const from = i === 0 ? arrive[arrive.length - 1] : out[i - 1]!;
    const to = j < out.length ? out[j]! : leave[0];
    for (let k = i; k < j; k++) out[k] = between(from, to, (k - i + 1) / (j - i + 1));
    i = j;
  }
  return out as View[];
}

/** The same view a few metres closer to what it looks at. */
function creep(view: View): View {
  const [px, py, pz] = view.position;
  const [tx, ty, tz] = view.target;
  const distance = Math.hypot(tx - px, ty - py, tz - pz);
  const t = distance > 0 ? Math.min(CREEP, MAX_CREEP / distance) : 0;
  return { ...view, position: lerp3(view.position, view.target, t) };
}

interface Path {
  arrive: View[];
  leave: View[];
  songs: { view: View; via?: View[] }[];
}

/**
 * The camera's `at` (0-1 over the world, transitions included) at scroll position `r` inside it.
 * `first` and `last` matter because the first world starts at the top of the page and the last one
 * ends at the bottom, without a transition on that side.
 */
export function atOf(layout: Layout, r: number, first: boolean, last: boolean): number {
  const from = first ? 0.5 : -0.5;
  const to = last ? layout.length - 0.5 : layout.length + 0.5;
  return (r - from) / (to - from);
}

/**
 * Where the camera glides to while song `index` plays: the next song's stop, reached as the song
 * ends. After the last song it goes halfway towards the edge of the world.
 */
export function glideEnd(layout: Layout, index: number): number {
  const next = layout.songs[index + 1];
  return next ? next.start : (layout.songs[index].end + layout.length - 0.5) / 2;
}

/** Camera shots for one world. */
export function shotsOf(path: Path, layout: Layout, first: boolean, last: boolean): Shot[] {
  const from = first ? 0.5 : -0.5;
  const to = last ? layout.length - 0.5 : layout.length + 0.5;
  const keys: [number, View][] = [];

  const spread = (views: View[], a: number, b: number, includeStart: boolean) => {
    const n = views.length;
    views.forEach((v, k) => {
      const t = includeStart ? (n === 1 ? 0 : k / (n - 1)) : (k + 1) / n;
      keys.push([a + (b - a) * t, v]);
    });
  };

  if (path.arrive.length === 0) throw new Error('needs at least one view in arrive');
  if (path.leave.length === 0) throw new Error('needs at least one view in leave');

  spread(path.arrive, from, layout.album.end, true);
  let cursor = path.arrive.length === 1 ? from : layout.album.end;
  path.songs.forEach((song, i) => {
    const mark = layout.songs[i];
    const via = song.via ?? [];
    via.forEach((v, k) => keys.push([cursor + ((mark.start - cursor) * (k + 1)) / (via.length + 1), v]));
    keys.push([mark.start, song.view], [mark.end, creep(song.view)]);
    cursor = mark.end;
  });
  spread(path.leave, cursor, to, false);

  return keys.map(([r, view]) => ({ ...view, at: atOf(layout, r, first, last) }));
}

/** Which text belongs at a scroll position inside a world: the album's, a song's, or none while travelling. */
export function focusOf(layout: Layout, r: number): { album: boolean; song: number | null } {
  const inside = (m: Mark) => r >= m.start && r < m.end;
  const song = layout.songs.findIndex(inside);
  return { album: inside(layout.album), song: song >= 0 ? song : null };
}

/**
 * How loud a song is at a scroll position inside its world: 1 at its stop, fading out towards the
 * stops on either side. Halfway between two songs both play, so walking along crossfades them.
 */
export function songLevel(layout: Layout, index: number, r: number): number {
  const m = layout.songs[index];
  if (r >= m.start && r <= m.end) return 1;
  if (r < m.start) {
    const before = index === 0 ? layout.album.end : layout.songs[index - 1].end;
    return Math.max(0, 1 - (m.start - r) / (m.start - before));
  }
  const after = index === layout.songs.length - 1 ? layout.length - 0.5 : layout.songs[index + 1].start;
  return Math.max(0, 1 - (r - m.end) / (after - m.end));
}

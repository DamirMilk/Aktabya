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
  /** Where the glide after the last song ends, when the path says (`out`, see `centred`). */
  out?: number;
}

interface Shape {
  pace?: number;
  songs: { via?: View[] }[];
  /** The way on after the last song, to where its glide ends; the rest of `leave` follows. */
  out?: { via?: View[] };
}

/**
 * The world is fully on screen between 0.5 and length - 0.5; the half screen on each side
 * belongs to the transition to the neighbouring world.
 */
export function layoutOf({ pace = 1, songs, out: way }: Shape): Layout {
  const album = { start: 0.5, end: 0.5 + SCREENS.album * pace };
  let cursor = album.end;
  const marks = songs.map((song) => {
    cursor += (SCREENS.travel + SCREENS.via * (song.via?.length ?? 0)) * pace;
    const mark = { start: cursor, end: cursor + SCREENS.song * pace };
    cursor = mark.end;
    return mark;
  });
  let out: number | undefined;
  if (way && songs.length) {
    cursor += (SCREENS.travel + SCREENS.via * (way.via?.length ?? 0)) * pace;
    out = cursor;
  }
  cursor += SCREENS.leave * pace;
  return { length: cursor + 0.5, album, songs: marks, ...(out === undefined ? {} : { out }) };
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
  songs: { view: View; via?: View[]; startsAt?: number }[];
  out?: { via?: View[]; view: View };
}

const metres = (a: View, b: View) => Math.hypot(...a.position.map((v, k) => v - b.position[k]));

/** The place `distance` metres along `points` (straight lines between them): the view there, and the points before and after it. */
function along(points: View[], distance: number): { view: View; before: View[]; after: View[] } {
  const lengths = points.slice(1).map((p, k) => metres(points[k], p));
  let goal = Math.max(0, distance);
  for (let k = 0; k < lengths.length; k++) {
    if (goal <= lengths[k] || k === lengths.length - 1) {
      const t = lengths[k] > 0 ? Math.min(goal / lengths[k], 1) : 0.5;
      const inner = (i: number) => i > 0 && i < points.length - 1;
      // It falls on a point of the way: that point is the checkpoint, not a twin of it.
      if (t > 0.999 && inner(k + 1)) return { view: points[k + 1], before: points.slice(1, k + 1), after: points.slice(k + 2, -1) };
      if (t < 0.001 && inner(k)) return { view: points[k], before: points.slice(1, k), after: points.slice(k + 1, -1) };
      return { view: between(points[k], points[k + 1], t), before: points.slice(1, k + 1), after: points.slice(k + 1, -1) };
    }
    goal -= lengths[k];
  }
  return { view: points[0], before: [], after: [] };
}

const lengthOf = (points: View[]) => points.slice(1).reduce((sum, p, k) => sum + metres(points[k], p), 0);

/**
 * Where on each stretch between subjects its checkpoint goes, in metres from the stretch's start, so
 * that every subject comes as near the middle of its song as the stretches allow. Song j runs from
 * checkpoint j, past subject j, to checkpoint j + 1 at one even pace, so its subject is in the middle
 * when the way before it and the way after it are equally long. Moving a checkpoint shifts way from
 * one song to the next; each one is moved in turn until they settle. A checkpoint keeps to 15-85% of
 * its stretch (never on top of a subject); the last one, the end of the last song's glide, may go up
 * to the way out. `fixed` holds the ones a song places itself (`Song.startsAt`, a share of its
 * stretch); the others settle around them.
 */
export function checkpointsOf(legs: number[], fixed: (number | undefined)[] = []): number[] {
  const n = legs.length - 1; // Songs; leg n runs from the last subject to the way out.
  const p = legs.map((l, k) => l * Math.min(0.95, Math.max(0.05, fixed[k] ?? 0.5)));
  const range = (k: number): [number, number] => [legs[k] * 0.15, legs[k] * (k === n ? 1 : 0.85)];
  const off = (j: number, q: number[]) => {
    const before = legs[j] - q[j];
    const after = q[j + 1];
    return before + after > 0 ? (before - after) / (before + after) : 0;
  };
  const cost = (k: number, q: number[]) => (k > 0 ? off(k - 1, q) ** 2 : 0) + (k < n ? off(k, q) ** 2 : 0);
  for (let sweep = 0; sweep < 40; sweep++) {
    for (let k = 0; k <= n; k++) {
      if (fixed[k] !== undefined) continue;
      let [lo, hi] = range(k);
      for (let i = 0; i < 40; i++) {
        const a = lo + (hi - lo) * 0.382;
        const b = lo + (hi - lo) * 0.618;
        const qa = [...p];
        qa[k] = a;
        const qb = [...p];
        qb[k] = b;
        if (cost(k, qa) <= cost(k, qb)) hi = b;
        else lo = a;
      }
      p[k] = (lo + hi) / 2;
    }
  }
  return p;
}

/**
 * Puts every song's subject in the middle of its song. A song's `view` is where its subject is seen
 * best; its checkpoint (where its stretch of scroll starts, its title shows, and its glide begins)
 * goes on the way from the subject before it (or the album title) to its own, placed by
 * `checkpointsOf`. While it plays, the camera flies from that checkpoint, past the subject, to the
 * next checkpoint; after the last song it passes the last subject and ends on the way out (`out`).
 * The subjects' views stay on the way as points passed, so the camera looks where they look there.
 */
export function centred<S extends { view: View; via?: View[]; startsAt?: number }, P extends { arrive: View[]; leave: View[]; songs: S[] }>(
  path: P,
): P & { out?: { via: View[]; view: View } } {
  const { arrive, songs, leave } = path;
  if (songs.length === 0) return path;
  const ways = [
    ...songs.map((s, j) => [j === 0 ? arrive[arrive.length - 1] : songs[j - 1].view, ...(s.via ?? []), s.view]),
    [songs[songs.length - 1].view, leave[0]],
  ];
  const at = checkpointsOf(
    ways.map(lengthOf),
    songs.map((s) => s.startsAt),
  );
  const legs = ways.map((way, k) => along(way, at[k]));
  const n = songs.length;
  return {
    ...path,
    songs: songs.map((s, j) => ({
      ...s,
      view: legs[j].view,
      via: j === 0 ? legs[0].before : [...legs[j - 1].after, songs[j - 1].view, ...legs[j].before],
    })),
    out: { via: [...legs[n - 1].after, songs[n - 1].view, ...legs[n].before], view: legs[n].view },
  };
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
  return next ? next.start : (layout.out ?? (layout.songs[index].end + layout.length - 0.5) / 2);
}

/**
 * Where along its songs a world's camera is, in songs: 0 at the first song's stop, 1 at the second's,
 * k + 0.5 halfway from song k to song k + 1. While a song plays its glide carries the camera from its
 * stop to the next, so this runs from k to k + 1 over song k, in step with it. Before the first song
 * it is negative (-1 where the album title starts); after the last song it runs on to the number of
 * songs where the last glide ends. For scenes whose outside follows the songs (Departure). `at` is the
 * camera's 0-1 over the world, as `atOf` gives it.
 */
export function placeOf(layout: Layout, at: number, first: boolean, last: boolean): number {
  const from = first ? 0.5 : -0.5;
  const to = last ? layout.length - 0.5 : layout.length + 0.5;
  const r = from + at * (to - from);
  const starts = layout.songs.map((m) => m.start);
  const n = starts.length;
  if (n === 0) return -1;
  if (r < starts[0]) return (r - starts[0]) / (starts[0] - layout.album.start);
  for (let k = 0; k < n - 1; k++) if (r < starts[k + 1]) return k + (r - starts[k]) / (starts[k + 1] - starts[k]);
  return n - 1 + (r - starts[n - 1]) / (glideEnd(layout, n - 1) - starts[n - 1]);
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
  if (path.out && layout.out !== undefined) {
    const via = path.out.via ?? [];
    const end = layout.out;
    via.forEach((v, k) => keys.push([cursor + ((end - cursor) * (k + 1)) / (via.length + 1), v]));
    keys.push([end, path.out.view]);
    cursor = end;
  }
  spread(path.leave, cursor, to, false);

  return keys.map(([r, view]) => ({ ...view, at: atOf(layout, r, first, last) }));
}

/** Which text belongs at a scroll position inside a world: the album's, a song's, or none while travelling. */
export function focusOf(layout: Layout, r: number): { album: boolean; song: number | null } {
  const inside = (m: Mark) => r >= m.start && r < m.end;
  const song = layout.songs.findIndex(inside);
  return { album: inside(layout.album), song: song >= 0 ? song : null };
}


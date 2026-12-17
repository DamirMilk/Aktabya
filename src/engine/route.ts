// Pure scroll maths. No DOM, no Three.js, so it can be tested with plain node.

export interface RouteState {
  from: number;
  to: number;
  /** 0 = fully in `from`, 1 = fully in `to`. Always 0 when from === to. */
  mix: number;
  /** The release the visitor is mostly looking at. */
  active: number;
}

/** Screens of scroll on each side of a boundary that the transition takes. */
const HALF = 0.5;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Start of every stop in screens, plus the total as last element. */
export function boundaries(lengths: number[]): number[] {
  const out = [0];
  for (const l of lengths) out.push(out[out.length - 1] + l);
  return out;
}

/** `centre` is the middle of the viewport, measured in screens from the top. */
export function locate(b: number[], centre: number): RouteState {
  const last = b.length - 2;
  let i = 0;
  while (i < last && centre >= b[i + 1]) i++;

  if (i < last && centre > b[i + 1] - HALF) {
    const mix = clamp(centre - (b[i + 1] - HALF));
    return { from: i, to: i + 1, mix, active: mix > 0.5 ? i + 1 : i };
  }
  if (i > 0 && centre < b[i] + HALF) {
    const mix = clamp(centre - (b[i] - HALF));
    return { from: i - 1, to: i, mix, active: mix > 0.5 ? i : i - 1 };
  }
  return { from: i, to: i, mix: 0, active: i };
}

/** 0-1 position inside one stop, transitions on both sides included. */
export function progressOf(b: number[], index: number, centre: number): number {
  const last = b.length - 2;
  const start = index === 0 ? HALF : b[index] - HALF;
  const end = index === last ? b[last + 1] - HALF : b[index + 1] + HALF;
  return end > start ? clamp((centre - start) / (end - start)) : 0;
}

/** Scroll position (screens) where a stop has fully arrived. */
export const arrivalOf = (b: number[], index: number) => (index === 0 ? 0 : b[index] + 0.02);

/** A place the visitor can step to: an album's title (`song` null) or one of its songs. `at` in screens. */
export interface Mark {
  index: number;
  song: number | null;
  at: number;
}

/**
 * The album title or song after (`dir` 1) or before (-1) the point `at`, across the whole site.
 * Standing at a mark, or a little past it, counts as being at it.
 */
export function stepFrom(marks: Mark[], at: number, dir: 1 | -1): Mark | null {
  const near = 0.3;
  if (dir > 0) return marks.find((m) => m.at > at + near) ?? null;
  for (let i = marks.length - 1; i >= 0; i--) if (marks[i].at < at - near) return marks[i];
  return null;
}

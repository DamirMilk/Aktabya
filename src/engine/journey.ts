import { useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { checkShots, sampleCamera, steady } from './cameraPath';
import { atOf, centred, focusOf, glideEnd, layoutOf, placeOf, shotsOf, type Layout } from './layout';
import { moodAt, moodKeys, type Mood, type MoodKey } from './mood';
import { SILENT, stilled, type MusicValues } from './music';
import { boundaries, locate, progressOf, stepFrom, type Mark, type RouteState } from './route';
import { barAt, fromBar, knotsOf, type Knot } from './timeline';
import type { Shot, Stop, Vec3 } from './types';

/**
 * Where the visitor is. Changes every frame, so it lives outside React;
 * only the few values the page text needs are published to components.
 */

export interface LiveWorld {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  stop: Stop;
  fill: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
}

interface Published {
  active: number;
  /** In the active world: true while at the album title. */
  album: boolean;
  /** In the active world: the song the camera stands at, null while travelling. */
  song: number | null;
  /** True while no transition is running: the text may show. */
  settled: boolean;
  entered: boolean;
  /** Stop being left during a jump, so it stays loaded. */
  leaving: number | null;
  /** The visitor paused: the song and the camera's glide hold. */
  paused: boolean;
  /** At the very end of the last world, or its last song has finished: time to offer the way back. */
  end: boolean;
}

const JUMP_SECONDS = 2.2;

/** What the sound tells the journey about the song in focus, every frame. */
export interface Playback {
  index: number;
  song: number;
  /** Seconds. */
  current: number;
  duration: number;
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** `?snapshot`: the page only exists to be photographed by `npm run snapshots`. */
export const snapshotMode = new URLSearchParams(location.search).has('snapshot');

class Journey {
  stops: Stop[] = [];
  layouts: Layout[] = [];
  shots: Shot[][] = [];
  moods: MoodKey[][] = [];
  bounds: number[] = [0];
  worlds = new Map<number, LiveWorld>();

  route: RouteState = { from: 0, to: 0, mix: 0, active: 0 };
  /** Smoothed scroll, in screens, measured at the middle of the viewport. */
  centre = 0.5;
  /** Where `centre` is going: the scroll itself, not smoothed. */
  private heading = 0.5;
  pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  /** Where the visitor turned the camera's head by dragging, in radians. It drifts back when let go. */
  look = { yaw: 0, pitch: 0, held: false };
  /** 1 behind the entry screen, 0 after it. */
  defocus = 1;
  time = 0;

  private jump: { from: number; to: number; at: number; t: number } | null = null;

  /**
   * While a song plays (or would play: without sound or an mp3 a clock stands in), the camera glides
   * from its stop towards the next song's stop and gets there as the song ends. `glide` is how far the camera is ahead of the scroll, in `at` units of
   * world `glideWorld`. Scrolling yourself takes over again.
   */
  private glide = 0;
  /** Start the album over after its last song, instead of stopping there. */
  repeat = false;
  private glideWorld = 0;
  private playing: Playback | null = null;
  /** Song position when the camera arrived at the song, so the glide covers what is left of it. */
  private baseline: { song: number; time: number; way: (t: number) => number; floor: number } | null = null;
  /** A song sought on the timeline: its glide is laid from the song's start, as if it had played from there. */
  private sought: { index: number; song: number } | null = null;
  /**
   * Counts the visitor's moves (every goTo, every scroll by hand). A seek remembers the count it was
   * made at; any later move means the visitor went elsewhere, and the sound drops the seek.
   */
  moves = 0;
  /** After a song ended: keep the camera where it got to until the scroll catches up. */
  private hold: { index: number; at: number } | null = null;
  /**
   * The scroll's place last frame while the songs lead the camera. They lead from the moment one
   * plays until the visitor scrolls by hand; until then, the page moving underneath (the next song
   * scrolled into place) must not move the camera.
   */
  private led: number | null = null;
  /** When the visitor last scrolled by hand, and the scroll's place last frame. */
  private handAt = -Infinity;
  private lastScroll: number | null = null;
  /** Scroll events before this time come from goTo, not from the visitor. */
  private quietUntil = 0;
  /**
   * Where goTo put the page. Its scroll event can come late on a busy machine, after `quietUntil`;
   * one that lands exactly here is still goTo's, not the visitor's.
   */
  private placedAt = -1;
  /** The last song of the last world played to its end. */
  private finished = false;
  private published: Published = {
    active: 0,
    album: true,
    song: null,
    settled: true,
    entered: false,
    leaving: null,
    paused: false,
    end: false,
  };
  private listeners = new Set<() => void>();

  get reducedMotion() {
    return reducedMotion.matches;
  }

  init(stops: Stop[]) {
    this.stops = stops;
    // Each song's checkpoint halfway between subjects, so its subject comes in the middle of it (`centred`).
    const paths = stops.map((stop) => centred(stop));
    this.layouts = paths.map(layoutOf);
    this.shots = paths.map((path, i) => {
      const shots = shotsOf(path, this.layouts[i], i === 0, i === stops.length - 1);
      checkShots(stops[i].slug, shots);
      return shots;
    });
    this.moods = paths.map((path, i) => moodKeys(path, this.layouts[i], i === 0, i === stops.length - 1));
    this.bounds = boundaries(this.layouts.map((l) => l.length));
    this.knots = knotsOf(
      stops,
      (i, j = null) => this.centreOf(i, j),
      (i) => this.bounds[i] + glideEnd(this.layouts[i], this.layouts[i].songs.length - 1),
      this.total - 0.5,
    );
  }

  /** The timeline's scale: songs as wide as they are long (see timeline.ts). */
  private knots: Knot[] = [];

  /** Where a place on the scroll (in screens, like `centre` or `playhead`) is on the timeline, 0 to 1. */
  bar(x: number): number {
    return barAt(this.knots, x);
  }

  /**
   * Start over with other releases (one release on its own, or all of them). Only sets fields, so it
   * can run while React renders the new list; `begin` then publishes and scrolls, once the page is as
   * tall as the new list.
   */
  reset(stops: Stop[]) {
    this.init(stops);
    this.jump = null;
    this.route = { from: 0, to: 0, mix: 0, active: 0 };
    this.centre = this.heading = 0.5;
    Object.assign(this, { glide: 0, glideWorld: 0, led: null, hold: null, baseline: null, finished: false, lastScroll: null });
  }

  /** After `reset`, once the page has its new height: at the first release's title. */
  begin() {
    this.publish({ active: 0, album: true, song: null, settled: true, leaving: null, paused: false, end: false });
    this.goTo(0, null, true);
  }

  get total() {
    return this.bounds[this.bounds.length - 1];
  }

  /**
   * The page size and scroll `heading` was last read from, in pixels. null: read it afresh. `height`
   * -1: the page collapsed (a window with no height), so put the scroll back when it returns.
   */
  private read: { y: number; height: number; view: number } | null = null;

  /**
   * The visitor's place is `heading`, in screens; the scroll in pixels only stands for it. The page is
   * as tall as its screens (`svh`), so when its height changes (the window resized, restored or zoomed,
   * or `reset` put other releases on it) the same pixels are another place: keep the place and move
   * the scroll, instead of reading a new place from the old pixels. Only the page's height counts,
   * not the window's: a phone's address bar coming and going changes the window, not `svh`, and the
   * visitor is scrolling then.
   */
  private readScroll() {
    const height = document.documentElement.scrollHeight;
    const view = innerHeight;
    const max = height - view;
    if (max <= 0 || view <= 0) {
      if (this.read && this.total > 1) this.read.height = -1;
      return;
    }
    const r = this.read;
    if (r && r.height !== height) {
      this.quietUntil = performance.now() + 200;
      const top = ((this.heading - 0.5) / (this.total - 1)) * max;
      this.placedAt = Math.round(Math.max(0, Math.min(top, max)));
      scrollTo({ top, behavior: 'instant' });
      // Not read back: the scroll is whole pixels, and a window dragged larger and smaller would creep.
      this.read = { y: scrollY, height, view };
      return;
    }
    if (r && r.y === scrollY && r.view === view) return;
    this.read = { y: scrollY, height, view };
    this.heading = 0.5 + (scrollY / max) * (this.total - 1);
  }

  /** The window changed size: keep the visitor's place. Before the scroll events it causes, so they count as quiet. */
  resized() {
    this.readScroll();
  }

  update(dt: number) {
    this.time += dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    this.readScroll();
    this.centre += (this.heading - this.centre) * (this.reducedMotion ? 1 : ease(5));

    const p = this.pointer;
    p.sx += (p.x - p.sx) * ease(2.5);
    p.sy += (p.y - p.sy) * ease(2.5);
    if (!this.look.held) {
      this.look.yaw -= this.look.yaw * ease(0.6);
      this.look.pitch -= this.look.pitch * ease(0.6);
    }
    this.defocus += ((this.published.entered ? 0 : 1) - this.defocus) * ease(1.6);

    // A jump waits for its destination to be built. Without 3D there are no worlds to wait for.
    const building = this.jump && this.worlds.size > 0 && !this.worlds.has(this.jump.to);
    if (this.jump && !building) {
      this.jump.t += dt / (this.reducedMotion ? 0.5 : JUMP_SECONDS);
      if (this.jump.t >= 1) this.jump = null;
    }
    if (this.jump) {
      const { from, to, t } = this.jump;
      this.route = { from, to, mix: t * t * (3 - 2 * t), active: to };
    } else {
      this.route = locate(this.bounds, this.centre);
    }

    const active = this.route.active;
    const settled = this.route.from === this.route.to && !this.jump;
    const focus = settled ? focusOf(this.layouts[active], this.centre - this.bounds[active]) : { album: false, song: null };
    const end = this.finished || (!this.jump && this.heading > this.total - 0.75);
    this.publish({ active, settled, ...focus, leaving: this.jump ? this.jump.from : null, end });
    this.updateGlide(dt, settled, focus.song);
    this.updateRide(dt);
  }

  private updateGlide(dt: number, settled: boolean, song: number | null) {
    const index = this.route.active;
    if (settled && index !== this.glideWorld) {
      this.glideWorld = index;
      this.glide = 0;
      this.led = null;
      this.lastScroll = null;
    }
    const layout = this.layouts[index];
    const first = index === 0;
    const last = index === this.stops.length - 1;
    const scroll = this.progress(index);
    const moved = this.lastScroll === null ? 0 : scroll - this.lastScroll;
    this.lastScroll = scroll;

    // Scrolling by hand: the visitor leads. Forwards, the camera waits until the scroll catches up with
    // it; backwards, it comes along. It never drifts on its own while a hand is on the wheel.
    if (performance.now() - this.handAt < 400) {
      if (moved > 0) this.glide = Math.max(0, this.glide - moved);
      this.baseline = null;
      this.led = null;
      return;
    }

    // While the songs lead, the camera is scroll + glide. When the page moves underneath (a song ended
    // and the next one is scrolled into place), the glide gives up what the scroll gains, so the camera
    // does not lurch ahead and fall back while the two catch up with each other.
    if (this.led !== null) this.glide -= scroll - this.led;

    let target: number | null = null;
    const p = this.playing;
    if (!settled || song === null || !p || p.index !== index || p.song !== song) this.baseline = null;
    else if (!this.reducedMotion && Number.isFinite(p.duration) && p.duration > 0) {
      if (!this.baseline || this.baseline.song !== song) {
        // From where the camera is, which after scrolling by hand can be partway to the next stop.
        // Sought on the timeline: from the song's own start, so the camera is where it would be at the
        // moment sought. Otherwise from where the camera is, which after scrolling by hand can be
        // partway to the next stop.
        const sought = this.sought?.index === index && this.sought.song === song;
        if (sought) this.sought = null;
        const start = atOf(layout, layout.songs[song].start, first, last);
        const from = sought ? start : Math.max(start, scroll + this.glide);
        const to = atOf(layout, glideEnd(layout, song), first, last);
        // All the way to the next stop over the whole song, evenly in metres: a short song moves
        // faster, a long one slower, over the same way. It looks where the path looks: ahead.
        const way = steady(this.shots[index], from, to);
        // Never behind where the camera is now: after scrolling by hand that is the scroll itself.
        this.baseline = { song, time: sought ? 0 : p.current, way, floor: sought ? 0 : Math.min(0, this.glide) };
      }
      const { way, time, floor } = this.baseline;
      const left = p.duration - time;
      const elapsed = p.current - time;
      // One even pace through the song, start to end: playing an album through never slows at a stop.
      target = Math.max(floor, way(left > 1 ? Math.min(Math.max(elapsed / left, 0), 1) : 0) - scroll);
    }

    if (this.hold && (!settled || this.hold.index !== index || scroll >= this.hold.at)) this.hold = null;
    if (this.hold) target = Math.max(target ?? -Infinity, this.hold.at - scroll);

    if (target !== null && this.led !== null) {
      // The songs lead: follow them exactly. The ride (updateRide) smooths what the camera does.
      this.glide = target;
    } else {
      // Between one song letting go and the next taking over, hold still. After scrolling by hand,
      // drift back to the scroll: quickly forwards, gently backwards.
      const goal = target ?? (this.led !== null ? this.glide : 0);
      const rate = goal > this.glide ? 2 : 0.8;
      this.glide += (goal - this.glide) * (1 - Math.exp(-dt * rate));
    }
    if (this.baseline || this.hold || this.led !== null) this.led = scroll;
  }

  /**
   * Where the visitor is along the whole site, in screens like `centre`. The timeline's playhead
   * shows this. While a song plays (or its clock runs, without sound or an mp3), it goes from that
   * song's tick to the next one in step with the song's time: a third of the song is a third of the
   * way. Not the camera's place: a stop is a whole screen of path but only a few metres, and a
   * steady glide crosses it in seconds, so following the camera put the playhead halfway at once.
   * Otherwise it follows the camera.
   */
  get playhead() {
    const p = this.playing;
    const f = this.focus();
    if (p && f && f.index === p.index && f.song === p.song && Number.isFinite(p.duration) && p.duration > 0) {
      const layout = this.layouts[p.index];
      const from = this.centreOf(p.index, p.song);
      const to =
        p.song + 1 < layout.songs.length ? this.centreOf(p.index, p.song + 1) : this.bounds[p.index] + glideEnd(layout, p.song);
      const t = Math.min(Math.max(p.current / p.duration, 0), 1);
      return Math.min(Math.max(this.centre, from + (to - from) * t), this.total - 0.5);
    }
    const index = this.glideWorld;
    if (!this.glide || !this.layouts[index]) return this.centre;
    // `glide` is in the world's 0-1 progress; its progress spans the world plus half a screen on
    // each side that has a neighbour.
    const span = this.layouts[index].length - (index === 0 ? 0.5 : -0.5) - (index === this.stops.length - 1 ? 0.5 : -0.5);
    return Math.min(this.centre + this.glide * span, this.total - 0.5);
  }

  /** Where the camera of world `index` is on its path: the scroll, plus the glide while a song plays. */
  cameraAt(index: number) {
    if (index === this.glideWorld && this.ride) return this.ride.at;
    return this.progress(index) + (index === this.glideWorld ? this.glide : 0);
  }

  /**
   * The camera's place on its path follows where scroll and glide put it through a stiff spring, so
   * that a jump in either (a song's place on the page, a click on the timeline) is never a jump of
   * the camera. Stiff, because it works in path units, and a path unit is far more metres between
   * stops than at one: a soft spring would turn that into a jerk in speed.
   */
  private ride: { index: number; at: number; speed: number } | null = null;

  private updateRide(dt: number) {
    const index = this.glideWorld;
    const goal = this.progress(index) + this.glide;
    if (!this.ride || this.ride.index !== index || this.jump || this.reducedMotion) {
      this.ride = { index, at: goal, speed: 0 };
      return;
    }
    const r = this.ride;
    // Stiff: the glide itself is smooth, so this only catches jumps.
    const w = 10;
    // A critically damped spring, in small steps so a slow frame cannot make it overshoot.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      r.speed += (w * w * (goal - r.at) - 2 * w * r.speed) * h;
      r.at += r.speed * h;
    }
  }

  /** Where world `index`'s camera is along its songs, in songs (`placeOf`): k at song k's stop. */
  place(index: number) {
    const layout = this.layouts[index];
    return layout ? placeOf(layout, this.cameraAt(index), index === 0, index === this.stops.length - 1) : 0;
  }

  /** `cameraAt`, except for the side of a self-jump the camera is leaving from. */
  cameraAtSide(index: number, side: 'from' | 'to' | null) {
    return this.selfJump && side === 'from' ? this.selfJump.at : this.cameraAt(index);
  }

  /** Light and air at a point on a world's way. */
  moodAt(index: number, at: number): Mood {
    return moodAt(this.moods[index], at);
  }

  /**
   * Every place world `index` is seen from now, plus the place a scroll or jump is taking the camera
   * to, so a Zone there starts building before the camera arrives.
   */
  eyes(index: number): Vec3[] {
    const ats = [this.cameraAt(index)];
    if (this.selfJump) ats.push(this.selfJump.at);
    if (this.selfJump || index !== this.jump?.from) ats.push(progressOf(this.bounds, index, this.heading));
    return ats.map((at) => sampleCamera(this.shots[index], at).position);
  }

  /** The song the camera stands at, for the sound. */
  focus(): { index: number; song: number } | null {
    const { active, settled, song, entered } = this.published;
    return entered && settled && song !== null ? { index: active, song } : null;
  }

  playback(p: Playback | null) {
    this.playing = p;
  }

  /**
   * How far the song being heard moves its world (`index`) this frame, from its envelope; every other
   * world gets nothing. Set by the sound every frame, sound on or off. With reduced motion only
   * `energy` is passed: light and fog may answer, nothing moves.
   */
  music: MusicValues = SILENT;

  hear(values: MusicValues) {
    const v = import.meta.env.DEV && this.musicOverride ? this.musicOverride : values;
    this.music = this.reducedMotion ? stilled(v) : v;
  }

  /** In `npm run dev` only: music values held still instead of the song's, to look at or measure a reaction. */
  musicOverride: MusicValues | null = null;

  /** A song finished. If the visitor was at it, the camera is now at the next stop: go on to that song. */
  songEnded(index: number, song: number): boolean {
    const f = this.focus();
    if (!f || f.index !== index || f.song !== song) return false;
    const layout = this.layouts[index];
    const hold = { index, at: atOf(layout, glideEnd(layout, song), index === 0, index === this.stops.length - 1) };
    if (song + 1 < layout.songs.length) {
      // The camera is already at the next stop: the page follows, the camera stays where it is.
      const { glide, led } = this;
      this.goTo(index, song + 1);
      Object.assign(this, { glide, led, hold });
    } else if (this.repeat) {
      // Back to the first song through a transition, like arriving from another album.
      this.goTo(index, 0, false, true);
      // An album of one song: the sound starts that same song again.
      return song !== 0;
    } else {
      this.hold = hold;
      this.finished = index === this.stops.length - 1;
    }
    return true;
  }

  /** During a jump from a world back into itself (repeat), where the camera was when it left. */
  get selfJump(): { at: number } | null {
    return this.jump && this.jump.from === this.jump.to ? this.jump : null;
  }

  /** The visitor scrolled: they lead again. */
  scrolled() {
    if (performance.now() < this.quietUntil || Math.abs(scrollY - this.placedAt) < 2) return;
    this.moves++;
    this.hold = null;
    this.finished = false;
    this.sought = null;
    this.baseline = null;
    this.led = null;
    this.handAt = performance.now();
  }

  progress(index: number) {
    if (this.jump && index === this.jump.from && this.jump.from !== this.jump.to) return this.jump.at;
    return progressOf(this.bounds, index, this.centre);
  }

  /** Share of the picture a stop has right now: 0 hidden, 1 full. */
  weight(index: number) {
    const { from, to, mix } = this.route;
    if (from === to) return index === from ? 1 : 0;
    return index === from ? 1 - mix : index === to ? mix : 0;
  }

  /** Scroll position (screens, middle of the viewport) of a world's album title or one of its songs. */
  centreOf(index: number, song: number | null = null) {
    const layout = this.layouts[index];
    if (song === null) return this.bounds[index] + layout.album.start + (index === 0 ? 0 : 0.02);
    return this.bounds[index] + layout.songs[song].start + 0.1;
  }

  /**
   * Go to a world, or a song in it. Another world is reached in one jump with its transition,
   * without flying through the ones in between. Inside the same world the camera glides along its
   * path, unless `transition` asks for a jump there too (repeating an album).
   */
  goTo(index: number, song: number | null = null, instant = false, transition = false) {
    const from = this.route.active;
    this.moves++;
    this.finished = false;
    this.sought = null;
    // Where the camera really is, glide included, so leaving does not start with a jolt.
    const at = this.cameraAt(from);
    const centre = this.centreOf(index, song);
    const max = document.documentElement.scrollHeight - innerHeight;
    this.quietUntil = performance.now() + 200;
    // The visitor asked to go there: the camera goes, songs no longer lead it until one plays.
    this.glide = 0;
    this.led = null;
    this.baseline = null;
    this.hold = null;
    this.heading = centre;
    const top = ((centre - 0.5) / (this.total - 1)) * max;
    this.placedAt = Math.round(Math.max(0, Math.min(top, max)));
    scrollTo({ top, behavior: 'instant' });
    if (index === from && !instant && !transition) return;
    this.centre = centre;
    if (instant) {
      // Known now, not on the next frame: the Stage builds this world rather than the one before.
      this.route = locate(this.bounds, centre);
      this.publish({ active: this.route.active, leaving: null });
      return;
    }
    this.jump = { from, to: index, at, t: 0 };
    this.glide = 0;
    this.led = null;
    this.hold = null;
    this.publish({ leaving: from, active: index, settled: false, album: false, song: null });
  }

  enter() {
    this.publish({ entered: true });
  }

  /** Back behind the start page: the world blurs and songs fall silent. */
  leave() {
    this.paused = false;
    this.publish({ entered: false });
  }

  get paused() {
    return this.published.paused;
  }

  set paused(paused: boolean) {
    this.publish({ paused });
  }

  /** Every album title and song on the site, in order. */
  private get marks(): Mark[] {
    return this.stops.flatMap((stop, index) => [
      { index, song: null, at: this.centreOf(index) },
      ...stop.songs.map((_, song) => ({ index, song, at: this.centreOf(index, song) })),
    ]);
  }

  /**
   * The timeline was clicked at `share` (0 to 1) of its width: go there, like seeking in a video. In a
   * song's stretch that is the song, `share` of the way into it (the sound seeks the audio, see
   * `sound.seek`); between songs, the nearest album title or song. Returns the song sought, if any.
   */
  seek(share: number): { index: number; song: number; share: number } | null {
    const { at, song } = fromBar(this.knots, share);
    if (song) {
      this.seekSong(song.index, song.song);
      return song;
    }
    const near = this.marks.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
    this.goTo(near.index, near.song);
    return null;
  }

  /** Go to a song to play it from a chosen moment (the sound seeks): the camera is laid from its start. */
  seekSong(index: number, song: number) {
    this.goTo(index, song);
    this.sought = { index, song };
  }

  /** Go to the next (1) or previous (-1) album title or song, from where the camera is now. */
  step(dir: 1 | -1) {
    // While a song plays the camera glides ahead of the scroll: back means before the song, not to its start.
    const from = dir > 0 ? Math.max(this.playhead, this.centre) : Math.min(this.playhead, this.centre);
    const to = stepFrom(this.marks, from, dir);
    if (to) this.goTo(to.index, to.song);
  }

  /** Start an album from its first song. */
  playAlbum(index: number) {
    this.paused = false;
    if (this.stops[index].songs.length > 0) this.goTo(index, 0);
  }

  private publish(next: Partial<Published>) {
    const now = this.published;
    if (!(Object.keys(next) as (keyof Published)[]).some((k) => next[k] !== now[k])) return;
    this.published = { ...now, ...next };
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  snapshot = () => this.published;
}

export const journey = new Journey();

export const useJourney = () => useSyncExternalStore(journey.subscribe, journey.snapshot);

import type { Playback } from './journey';
import { audioUrl, isOut } from './releases';
import { DEFAULT_SECONDS, secondsOf } from './timeline';
import type { Ambience, SongStop, Stop } from './types';

/**
 * Every world has a generated ambience, and every song its own audio. The ambience follows how much
 * of the world is on screen; a song also fades in and out around its stop, so walking from one song
 * to the next crossfades them.
 */

/** What the sound needs from the journey each frame. */
export interface Levels {
  /** Share of the picture world `index` has: 0 hidden, 1 full. */
  weight(index: number): number;
  /** How close the camera is to song `song` of world `index`: 0 far, 1 at it. */
  songLevel(index: number, song: number): number;
  /** The song the visitor stands at, if any. */
  focus(): { index: number; song: number } | null;
  /** Where that song is, while it plays. */
  playback(p: Playback | null): void;
  /** A song reached its end. True if the journey takes it from there (moves on to the next song). */
  songEnded(index: number, song: number): boolean;
  /** The visitor paused: songs hold where they are. */
  readonly paused: boolean;
  /** Counts the visitor's moves; a seek made at another count is stale. */
  readonly moves: number;
}

interface Channel {
  gain: GainNode;
  level: number;
  stop: () => void;
  audio?: HTMLAudioElement;
  /** While silent: the timer that closes it, unless it is needed again first. */
  closing?: number;
}

/** Time constant of all fades, in seconds. */
const FADE = 0.35;

/** A song this loud or more counts as heard, and the ambience is silent under it. */
const HEARD = 0.02;

/** The ambience's level against a song's: about half as loud (gain is level squared, so -6 dB). */
const AMBIENCE = 0.7;

/**
 * Seconds the ambience takes to fade out under a song's start and back in under its end: it starts
 * coming back this long before the song is over, so the two overlap and the ambience is back as it ends.
 */
const CROSSFADE = 2.5;

function createNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      low = (low + 0.03 * (Math.random() * 2 - 1)) / 1.03;
      data[i] = low * 5;
    }
    // Blend the end into what comes just before the loop start, so the loop does not click.
    const seam = Math.floor(ctx.sampleRate / 2);
    for (let i = 0; i < seam; i++) {
      const k = i / seam;
      const end = data.length - seam + i;
      data[end] = data[end] * (1 - k) + data[seam - 1 - i] * k;
    }
  }
  return buffer;
}

class Sound {
  enabled = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private channels = new Map<string, Channel>();
  private stops: Stop[] = [];
  private suspendTimer = 0;

  init(stops: Stop[]) {
    this.stops = stops;
  }

  /** Browsers only allow sound after a click, so call this from a click handler. */
  setEnabled(on: boolean) {
    this.enabled = on;
    clearTimeout(this.suspendTimer);
    if (on && !this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this.noise = createNoise(this.ctx);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.suspend();
        else if (this.enabled) this.resume();
      });
    }
    if (!this.ctx) return;
    if (on) this.resume();
    else this.suspendTimer = window.setTimeout(() => this.suspend(), FADE * 5000);
    this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, FADE);
  }

  private suspend() {
    void this.ctx?.suspend();
    for (const audio of this.songs) audio.pause();
  }

  private resume() {
    void this.ctx?.resume();
    if (!this.paused) for (const audio of this.songs) void audio.play().catch(() => undefined);
  }

  private songs = new Set<HTMLAudioElement>();
  private paused = false;

  update(levels: Levels) {
    if (levels.paused !== this.paused) {
      this.paused = levels.paused;
      if (this.paused) for (const audio of this.songs) audio.pause();
      else if (this.enabled) for (const audio of this.songs) void audio.play().catch(() => undefined);
    }
    if (this.ctx && this.enabled) this.updateChannels(levels);
    this.updatePosition(levels);
  }

  private updateChannels(levels: Levels) {
    // Every channel this frame is about; any other one belongs to a release no longer on the page
    // (one release on its own, or back to all) and is faded out, or it would play on for good.
    const live = new Set<string>();
    // Songs first: is any song's audio playing and heard, in any world?
    let heard = false;
    this.stops.forEach((stop, i) => {
      const weight = levels.weight(i);
      stop.songs.forEach((song, j) => {
        if (!song.audio || !isOut(song.date)) return;
        const key = `${stop.slug}/${song.slug}`;
        live.add(key);
        const level = weight === 0 ? 0 : weight * levels.songLevel(i, j);
        this.set(key, level, () => this.openSong(stop, song, i, j, levels));
        const audio = this.channels.get(key)?.audio;
        const ending = !!audio && Number.isFinite(audio.duration) && audio.duration - audio.currentTime < CROSSFADE;
        if (audio && !audio.paused && !audio.ended && !ending && level >= HEARD) heard = true;
      });
    });
    // No ambience while a song's audio is playing: only the song is heard. It fades out over the
    // song's first seconds and back in over its last (CROSSFADE), and plays where no song does (the
    // album title, the way in and out, songs without an mp3, after the end, paused), at AMBIENCE.
    this.stops.forEach((stop, i) => {
      const ambience = stop.sound?.ambience;
      if (!ambience) return;
      live.add(stop.slug);
      this.set(stop.slug, heard ? 0 : levels.weight(i) * AMBIENCE, () => this.openAmbience(ambience), CROSSFADE / 3);
    });
    for (const key of this.channels.keys()) if (!live.has(key)) this.set(key, 0, () => this.channels.get(key)!);
  }

  /**
   * How far the song in focus is, heard or not, so the camera can glide along with it and move on
   * when it is over. While its mp3 plays that is the mp3's position; otherwise (sound off, no mp3
   * yet, not out yet, file missing) a clock runs on from where it was.
   */
  private position: { key: string; time: number; ended: boolean } | null = null;
  private lastTick = 0;
  /** Song lengths read from the mp3s, by URL. NaN while loading. */
  private durations = new Map<string, number>();

  private updatePosition(levels: Levels) {
    const now = performance.now();
    // Capped, so a hidden tab (no frames) pauses the clock instead of jumping it.
    const dt = this.lastTick ? Math.min((now - this.lastTick) / 1000, 0.1) : 0;
    this.lastTick = now;

    const focus = levels.focus();
    if (!focus) {
      this.position = null;
      levels.playback(null);
      return;
    }
    const stop = this.stops[focus.index];
    const song = stop.songs[focus.song];
    const key = `${stop.slug}/${song.slug}`;
    const audio = this.channels.get(key)?.audio;
    const heard = !!audio && this.enabled && !audio.paused;

    if (this.position?.key !== key) this.position = { key, time: audio ? audio.currentTime : 0, ended: false };
    const p = this.position;
    const duration = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.durationOf(song);

    // Sought on the timeline: the song plays on from that moment. With no mp3 to move (sound off, no
    // mp3, not out yet) the clock moves; otherwise the mp3 does, as soon as it knows its length.
    // The visitor went elsewhere since (scrolled, clicked another place): the seek is stale.
    if (this.sought && this.sought.moves !== levels.moves) this.sought = null;
    const seek = this.sought;
    if (seek && seek.key === key) {
      p.time = seek.share * duration;
      p.ended = false;
      const playable = this.enabled && !!song.audio && isOut(song.date);
      if (!playable) this.sought = null;
      else if (audio && audio.readyState >= 1 && Number.isFinite(audio.duration)) {
        audio.currentTime = seek.share * audio.duration;
        this.sought = null;
      }
    } else if (heard) p.time = audio.currentTime;
    else if (!p.ended && !levels.paused) p.time += dt;

    levels.playback({ ...focus, current: Math.min(p.time, duration), duration });
    if (!heard && !p.ended && p.time >= duration) this.finish(focus.index, focus.song, levels, audio);
  }

  /** A song to play from a chosen moment, until it is applied or the visitor moves elsewhere. */
  private sought: { key: string; share: number; moves: number } | null = null;

  /**
   * From the timeline: play song `song` of world `index` from `share` (0 to 1) of its length. Call it
   * right after `journey.seek`/`seekSong`, with the journey's `moves` count from then.
   */
  seek(index: number, song: number, share: number, moves: number) {
    const stop = this.stops[index];
    const target = stop?.songs[song];
    if (target) this.sought = { key: `${stop.slug}/${target.slug}`, share, moves };
  }

  /** The mp3's own length if it can be read, else the song's `length`, else a typical song. */
  private durationOf(song: SongStop): number {
    if (song.audio && isOut(song.date)) {
      const url = audioUrl(song.audio);
      if (!this.durations.has(url)) {
        this.durations.set(url, NaN);
        const probe = new Audio();
        probe.preload = 'metadata';
        probe.crossOrigin = 'anonymous';
        probe.addEventListener('loadedmetadata', () => this.durations.set(url, probe.duration));
        probe.src = url;
      }
      const measured = this.durations.get(url)!;
      if (Number.isFinite(measured) && measured > 0) return measured;
    }
    return secondsOf(song.length) ?? DEFAULT_SECONDS;
  }

  /** A song is over. The journey moves on if the visitor is at it; otherwise the song starts again. */
  private finish(index: number, number: number, levels: Levels, audio?: HTMLAudioElement) {
    // `index` was right when the song opened; the list of releases may have changed since.
    const stop = this.stops[index];
    const song = stop?.songs[number];
    if (!stop || !song) return;
    const key = `${stop.slug}/${song.slug}`;
    // An mp3 that is no longer this song's live channel (its release left the page, or it is fading
    // out) does not start again: it would loop on where nothing can reach it.
    if (audio) {
      const channel = this.channels.get(key);
      if (channel?.audio !== audio || channel.level === 0) return;
    }
    const focused = this.position?.key === key;
    if (focused) {
      if (this.position!.ended) return;
      this.position!.ended = true;
    }
    if (levels.songEnded(index, number)) return;
    if (focused) this.position = { key, time: 0, ended: false };
    if (audio) {
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    }
  }

  /**
   * Opens a channel when it becomes audible, fades it towards `level` (0 to 1) with time constant
   * `fade` seconds, and closes it once silent (after five of them).
   */
  private set(key: string, level: number, open: () => Channel, fade = FADE) {
    let channel = this.channels.get(key);
    if (!channel) {
      if (level <= 0) return;
      channel = open();
      this.channels.set(key, channel);
    }
    if (channel.level === level) return;
    channel.level = level;
    channel.gain.gain.setTargetAtTime(level * level, this.ctx!.currentTime, fade);
    // Silent channels stay a while: needed again (scrolling back and forth), the same one fades back
    // in. A new one on top of the old would stack up and grow loud.
    clearTimeout(channel.closing);
    channel.closing = undefined;
    if (level === 0) {
      const silent = channel;
      silent.closing = window.setTimeout(() => {
        if (this.channels.get(key) !== silent || silent.level !== 0) return;
        this.channels.delete(key);
        silent.stop();
      }, fade * 5000);
    }
  }

  private channel(): { gain: GainNode; cleanup: (() => void)[] } {
    const gain = this.ctx!.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);
    return { gain, cleanup: [() => gain.disconnect()] };
  }

  private openSong(stop: Stop, song: SongStop, index: number, number: number, levels: Levels): Channel {
    const { gain, cleanup } = this.channel();
    const url = audioUrl(song.audio!);
    const audio = new Audio();
    // Production audio comes from another domain. Without CORS the Web Audio graph only gets silence.
    audio.crossOrigin = 'anonymous';
    audio.src = url;
    audio.addEventListener('ended', () => this.finish(index, number, levels, audio));
    this.ctx!.createMediaElementSource(audio).connect(gain);
    this.songs.add(audio);
    if (!this.paused) audio.play().catch((e) => console.warn(`[sound] ${stop.slug}/${song.slug}: cannot play ${url}`, e));
    cleanup.push(() => {
      this.songs.delete(audio);
      audio.pause();
      audio.removeAttribute('src');
    });
    return { gain, level: 0, stop: () => cleanup.forEach((f) => f()), audio };
  }

  private openAmbience(kind: Ambience): Channel {
    const { gain, cleanup } = this.channel();
    cleanup.push(this.ambience(kind, gain));
    return { gain, level: 0, stop: () => cleanup.forEach((f) => f()) };
  }

  /** Filtered noise with slow movement, plus a drone for space and storms. */
  private ambience(kind: Ambience, out: AudioNode): () => void {
    const ctx = this.ctx!;
    const sources: AudioScheduledSourceNode[] = [];

    /** Volume that swells and fades once every `seconds`. */
    const swell = (volume: number, sway: number, seconds: number): GainNode => {
      const amp = ctx.createGain();
      amp.gain.value = volume;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 1 / seconds;
      const depth = ctx.createGain();
      depth.gain.value = volume * sway;
      lfo.connect(depth).connect(amp.gain);
      lfo.start();
      sources.push(lfo);
      amp.connect(out);
      return amp;
    };
    const noise = (type: BiquadFilterType, freq: number, volume: number, sway: number, seconds: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      src.connect(filter).connect(swell(volume, sway, seconds));
      src.start(0, Math.random() * 5);
      sources.push(src);
    };
    const drone = (freq: number, volume: number, seconds: number) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      osc.connect(swell(volume, 0.6, seconds));
      osc.start();
      sources.push(osc);
    };

    switch (kind) {
      case 'wind':
        noise('bandpass', 320, 0.8, 0.5, 11);
        noise('bandpass', 760, 0.4, 0.8, 7);
        break;
      case 'sea':
        noise('lowpass', 420, 0.7, 0.6, 9);
        noise('highpass', 900, 0.5, 0.9, 9);
        noise('bandpass', 600, 0.3, 0.9, 6.3);
        break;
      case 'void':
        noise('lowpass', 130, 0.6, 0.4, 17);
        drone(55, 0.1, 13);
        drone(82.6, 0.07, 19);
        drone(110.4, 0.04, 23);
        break;
      case 'storm':
        noise('lowpass', 240, 1, 0.5, 8);
        noise('bandpass', 980, 0.35, 0.95, 5);
        drone(49, 0.08, 15);
        break;
    }
    return () => sources.forEach((s) => s.stop());
  }
}

export const sound = new Sound();

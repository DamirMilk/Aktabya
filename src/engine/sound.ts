import type { Playback } from './journey';
import { BLAST_SLOTS, faded, fly, SURGE_SLOTS, SILENT, stepGate, valuesAt, type MusicValues } from './music';
import { musicOf } from './musicFiles';
import { audioUrl, isOut } from './releases';
import { DEFAULT_SECONDS, secondsOf } from './timeline';
import type { Ambience, SongStop, Stop } from './types';

/**
 * Every world has a generated ambience, and every song its own audio. The ambience follows how much
 * of the world is on screen. A song plays at full level while the visitor is at it and never fades;
 * the ambience makes way instead, slowly fading out when a song starts and back in when it stops.
 */

/** What the sound needs from the journey each frame. */
export interface Levels {
  /** Share of the picture world `index` has: 0 hidden, 1 full. */
  weight(index: number): number;
  /** The song the visitor stands at, if any. */
  focus(): { index: number; song: number } | null;
  /** Where that song is, while it plays. */
  playback(p: Playback | null): void;
  /** How far the world answers the song being heard (its envelope at this moment, gated). */
  hear(values: MusicValues): void;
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

/** Time constant of the quick fades (sound on and off, one world handing over to the next), in seconds. */
const FADE = 0.35;

/** Time constant for a song starting and stopping: only enough to keep it from clicking, not a fade. */
const DECLICK = 0.03;

/**
 * Seconds the ambience takes to fade out when a song starts, and back in under its end: it starts
 * coming back this long before the song is over, so it is all the way back as the song ends. When a
 * song stops early (paused, cannot load, the visitor left it) it comes back as slowly. Eased at both ends.
 */
const DUCK_SECONDS = 8;

/**
 * The ambience's level against a song's. Gain is level squared, so this is a gain of 0.3: about
 * -10.5 dB, which sounds about half as loud. (0.7, -6 dB, was still too loud.)
 */
const AMBIENCE = Math.sqrt(0.3);

/**
 * How far the ambience's fade travels in decibels before it is cut to silence: by then it is inaudible.
 * The ear hears decibels, so the fade is eased in decibels. Eased in amplitude instead (and gain is
 * level squared), it sounded like a slow start and a cliff going out, and silence then a surge coming in.
 */
const DUCK_DB = 45;

/**
 * Seconds the world's reaction is moved against what the browser says comes out of the speakers:
 * positive makes it come earlier. Found by eye with [ and ] in `npm run dev` (see musicMeter.ts),
 * for when the browser's own output latency is wrong.
 */
export const SYNC_SECONDS = 0;

/** The longest step the song clock takes at once, in seconds: a long stall still counts, a sleeping laptop does not. */
const MAX_STEP = 5;

const BACKGROUND_KEY = 'aktabya.background';

/** localStorage throws where storage is blocked; the setting then lasts only this visit. */
const stored = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* not remembered */
    }
  },
};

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
  /**
   * Keep playing while the tab is hidden (on by default), or hold everything until the visitor is back.
   * Remembered in this browser. The frames stop in a hidden tab, so `Journey.tsx` keeps the journey
   * and the sound going on a timer while this is on.
   */
  background = stored.get(BACKGROUND_KEY) !== 'off';

  setBackground(on: boolean) {
    this.background = on;
    stored.set(BACKGROUND_KEY, on ? 'on' : 'off');
  }

  private listening = false;
  /** The tab was hidden without playing on: the time away does not count for the song clock. */
  private away = false;

  init(stops: Stop[]) {
    this.stops = stops;
    // Other releases: an index from the old list would make another world answer the fading song.
    this.gate = 0;
    this.heard = SILENT;
    // Called again for other releases; one listener is enough.
    if (this.listening) return;
    this.listening = true;
    document.addEventListener('visibilitychange', () => {
      // Nothing runs in a hidden tab unless it plays on (the timer in Journey.tsx needs sound and
      // background play). Then the song clock holds too.
      const playsOn = this.background && this.enabled;
      if (document.hidden) {
        this.away = !playsOn;
        if (!playsOn && this.ctx) this.suspend();
      } else {
        if (this.away) this.lastTick = 0;
        this.away = false;
        if (this.enabled) this.resume();
      }
    });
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
    }
    // Sound switched on in the middle of a song starts with the ambience already out of its way.
    this.duck = null;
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

  /** Called every frame, and about once a second by the hidden tab's timer. */
  update(levels: Levels) {
    // Real time, not a frame's share of it: a frame that stalls while a forest is built still lasts as
    // long for the song. A tab held while hidden resets `lastTick`, so that time does not count.
    const now = performance.now();
    const dt = this.lastTick ? Math.min((now - this.lastTick) / 1000, MAX_STEP) : 0;
    this.lastTick = now;
    if (levels.paused !== this.paused) {
      this.paused = levels.paused;
      if (this.paused) for (const audio of this.songs) audio.pause();
      else if (this.enabled) for (const audio of this.songs) void audio.play().catch(() => undefined);
    }
    if (this.ctx && this.enabled) this.updateChannels(levels, dt);
    this.updatePosition(levels, dt);
    this.updateMusic(levels, dt);
  }

  /** The reaction comes in and settles over GATE_SECONDS (see music.ts). */
  private gate = 0;
  /** In `npm run dev` only: a further shift of the reaction, set with [ and ] (seconds, + earlier). */
  sync = 0;
  /** The envelope's values when the song was last heard; held while the gate lets them settle. */
  private heard: MusicValues = SILENT;

  /**
   * The world answers only the song being heard: sound on, its mp3 playing (not paused, ended or
   * failed) and its envelope loaded. Read at what comes out of the speakers, not what is sent:
   * `currentTime` runs ahead of them by the output latency (150-250 ms on Bluetooth), and a crow that
   * rises before its bang looks wrong.
   */
  private updateMusic(levels: Levels, dt: number) {
    const focus = levels.focus();
    const stop = focus && this.stops[focus.index];
    const song = stop?.songs[focus!.song];
    const key = song ? `${stop!.slug}/${song.slug}` : '';
    const envelope = key ? musicOf(key) : undefined;
    const audio = key ? this.channels.get(key)?.audio : undefined;
    const heard = !!envelope && !!audio && this.enabled && !audio.paused && !audio.ended && !audio.error;
    if (heard) {
      const latency = this.ctx ? this.ctx.outputLatency || this.ctx.baseLatency || 0 : 0;
      const { surges, scares, blasts } = this.heard.index === focus!.index ? this.heard : SILENT;
      const now = valuesAt(envelope, focus!.index, Math.max(0, audio.currentTime - latency + SYNC_SECONDS + this.sync));
      this.heard = { ...now, surges: fly(surges, now.surges, dt, SURGE_SLOTS), scares: fly(scares, now.scares, dt), blasts: fly(blasts, now.blasts, dt, BLAST_SLOTS) };
    } else if (this.heard.quake || this.heard.surges.length || this.heard.scares.length || this.heard.blasts.length) {
      // Held while the gate lets the world settle; the birds finish their flight and the waves run out.
      this.heard = { ...this.heard, quake: null, surges: fly(this.heard.surges, [], dt), scares: fly(this.heard.scares, [], dt), blasts: fly(this.heard.blasts, [], dt) };
    }
    this.gate = stepGate(this.gate, heard, dt);
    levels.hear(faded(this.heard, this.gate));
  }

  /** How far the ambience has made way for a song: 0 not at all, 1 silent. null: jump to where it should be. */
  private duck: number | null = null;

  private updateChannels(levels: Levels, dt: number) {
    // Every channel this frame is about; any other one belongs to a release no longer on the page
    // (one release on its own, or back to all) and is faded out, or it would play on for good.
    const live = new Set<string>();
    // Only the song the visitor is at plays, from its start, at full level: no fade in or out.
    const focus = levels.focus();
    let singing = false;
    this.stops.forEach((stop, i) => {
      stop.songs.forEach((song, j) => {
        if (!song.audio || !isOut(song.date)) return;
        const key = `${stop.slug}/${song.slug}`;
        live.add(key);
        const here = focus?.index === i && focus.song === j;
        this.set(key, here ? 1 : 0, () => this.openSong(stop, song, i, j, levels), DECLICK);
        const audio = this.channels.get(key)?.audio;
        const ending = !!audio && Number.isFinite(audio.duration) && audio.duration - audio.currentTime < DUCK_SECONDS;
        if (here && audio && !audio.paused && !audio.ended && !audio.error && !ending) singing = true;
      });
    });
    // No ambience while a song plays: it fades out over DUCK_SECONDS as the song starts, and back in
    // over the song's last DUCK_SECONDS (or as slowly from the moment a song stops early). It plays where no song does (the album title, the way in and out,
    // songs without an mp3, after the end, paused), at AMBIENCE.
    const goal = singing ? 1 : 0;
    const d = (this.duck = this.duck === null ? goal : this.duck + Math.sign(goal - this.duck) * Math.min(Math.abs(goal - this.duck), dt / DUCK_SECONDS));
    // Eased at both ends (smoothstep, the same curve as cubic-bezier(1/3, 0, 2/3, 1)) and spread over
    // DUCK_DB decibels, so each moment of the 8 seconds sounds as much of the change as the next.
    const eased = d * d * (3 - 2 * d);
    // `set` squares the level into gain, so half the decibels here.
    const duck = d >= 1 ? 0 : 10 ** ((-DUCK_DB * eased) / 40);
    this.stops.forEach((stop, i) => {
      const ambience = stop.sound?.ambience;
      if (!ambience) return;
      live.add(stop.slug);
      this.set(stop.slug, levels.weight(i) * AMBIENCE * duck, () => this.openAmbience(ambience));
    });
    for (const [key, channel] of this.channels)
      if (!live.has(key)) this.set(key, 0, () => channel, channel.audio ? DECLICK : FADE);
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

  private updatePosition(levels: Levels, dt: number) {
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

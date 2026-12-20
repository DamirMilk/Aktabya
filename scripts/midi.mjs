// Reads a song's strikes from a Standard MIDI File (`songs/<NN-slug>.drums.mid`, exported from the DAW
// the song was bounced from): its markers, or failing those its drum notes (General MIDI kicks and
// cymbals), each moment in seconds, tempo changes included. This file is the only source of the world's
// rhythm: `npm run music` puts its strikes in the song's envelope. Pure, no `node:` imports.

/** General MIDI drum notes: kick drums... */
export const KICK_NOTES = [35, 36];
/** ...and cymbals: hi-hats (closed, pedal, open), crash, ride, ride bell, china, splash. */
export const CYMBAL_NOTES = [42, 44, 46, 49, 51, 52, 53, 55, 57, 59];
/** Two hits of the same kind closer than this (seconds) are one (layered notes in the DAW). */
export const SAME_HIT = 0.005;

/** The file's tempo at its start, in beats a minute (120 when it says none). */
export function tempoOf(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i + 5 < data.length; i++) {
    if (data[i] === 0xff && data[i + 1] === 0x51 && data[i + 2] === 3) return 60e6 / ((data[i + 3] << 16) | (data[i + 4] << 8) | data[i + 5]);
  }
  return 120;
}

/**
 * The drum part moved onto the song: at the song's tempo `bpm` instead of the file's own (`fileBpm`),
 * its first note at `firstNote` seconds into the song. Lengths stretch with it. Either may be left out.
 */
export function placeDrums(drums, fileBpm, { bpm, firstNote } = {}) {
  const all = [...drums.kicks, ...drums.cymbals].map(([t]) => t);
  if (!all.length) return drums;
  const first = Math.min(...all);
  const ratio = bpm ? fileBpm / bpm : 1;
  const start = firstNote ?? first * ratio;
  const move = ([t, s, l]) => [Math.round((start + (t - first) * ratio) * 1000) / 1000, s, Math.round(l * ratio * 1000) / 1000];
  return { ...drums, kicks: drums.kicks.map(move), cymbals: drums.cymbals.map(move) };
}

/**
 * Every note in the file: seconds from its start, how long it lasts (to its note-off, seconds), note
 * number, velocity 1-127, channel 0-15.
 */
export function parseMidi(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let p = 0;
  const text = (n) => String.fromCharCode(...data.subarray(p, p + n));
  const u32 = () => ((data[p++] << 24) | (data[p++] << 16) | (data[p++] << 8) | data[p++]) >>> 0;
  const u16 = () => (data[p++] << 8) | data[p++];
  const vlq = () => {
    let v = 0;
    let b;
    do {
      b = data[p++];
      v = v * 128 + (b & 0x7f);
    } while (b & 0x80 && p < data.length);
    return v;
  };

  if (text(4) !== 'MThd') throw new Error('not a MIDI file (no MThd header)');
  p += 4;
  const headerLength = u32();
  u16(); // format: 0 and 1 are read the same way
  const tracks = u16();
  const division = u16();
  p = 8 + headerLength;

  const tempos = [];
  const notes = [];
  const markerTicks = [];
  for (let t = 0; t < tracks && p + 8 <= data.length; ) {
    const id = text(4);
    p += 4;
    const length = u32();
    const end = Math.min(data.length, p + length);
    if (id !== 'MTrk') {
      p = end; // an unknown chunk, skipped
      continue;
    }
    t++;
    let tick = 0;
    let status = 0;
    const open = {};
    while (p < end) {
      tick += vlq();
      const b = data[p];
      if (b === 0xff) {
        // Meta event. Tempo (0x51): microseconds per quarter note. Marker (0x06) and cue point (0x07):
        // a moment in the song with a name.
        const type = data[p + 1];
        p += 2;
        const n = vlq();
        if (type === 0x51) tempos.push({ tick, us: (data[p] << 16) | (data[p + 1] << 8) | data[p + 2] });
        if (type === 0x06 || type === 0x07) markerTicks.push({ tick, name: new TextDecoder().decode(data.subarray(p, p + n)) });
        p += n;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        p++;
        p += vlq();
        continue;
      }
      if (b & 0x80) {
        status = b;
        p++;
      } else if (!status) throw new Error('MIDI data before any status byte');
      const kind = status & 0xf0;
      const a = data[p++];
      const v = kind === 0xc0 || kind === 0xd0 ? 0 : data[p++];
      const channel = status & 15;
      if (kind === 0x90 && v > 0) {
        const note = { tick, end: null, note: a, velocity: v, channel };
        notes.push(note);
        (open[`${channel}:${a}`] ??= []).push(note);
      } else if (kind === 0x80 || (kind === 0x90 && v === 0)) {
        // A note-off ends the oldest note still sounding on that key.
        const sounding = open[`${channel}:${a}`];
        const note = sounding?.shift();
        if (note) note.end = tick;
      }
    }
    p = end;
  }

  const seconds = timeOf(division, tempos);
  const out = notes
    .map((n) => {
      const t = seconds(n.tick);
      return { t, length: n.end === null ? 0 : seconds(n.end) - t, note: n.note, velocity: n.velocity, channel: n.channel };
    })
    .sort((a, b) => a.t - b.t);
  out.markers = markerTicks.map((m) => ({ t: seconds(m.tick), name: m.name })).sort((a, b) => a.t - b.t);
  return out;
}

/** A marker with no number in its name: strength 100 of 127, the fog back over 2.5 s. */
export const MARKER_VELOCITY = 100;
export const MARKER_SETTLE = 2.5;

/**
 * The strikes a file's markers set, each [seconds, strength 0-1, how long the fog takes to come back in
 * seconds]. A marker's name gives them: '110' is strength 110 of 127, '110 4' also the fog back over 4 s;
 * no number, the defaults. The settling time is stored as a note length (so the fog returns over ten
 * times it, see FOG_LENGTH in engine/music.ts): divided by ten here.
 */
export function markersOf(markers) {
  return markers.map(({ t, name }) => {
    const [velocity, settle] = (name.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
    const v = Math.min(127, Math.max(1, velocity ?? MARKER_VELOCITY));
    return [Math.round(t * 1000) / 1000, Math.round((v / 127) * 100) / 100, Math.round(((settle ?? MARKER_SETTLE) / 10) * 1000) / 1000];
  });
}

/** Ticks to seconds: by the tempo map (default 120 bpm), or SMPTE frames when the file counts in them. */
function timeOf(division, tempos) {
  if (division & 0x8000) {
    const fps = 256 - (division >> 8);
    const perFrame = division & 0xff;
    return (tick) => tick / (fps * perFrame);
  }
  const ppq = division;
  const map = [{ tick: 0, us: 500000 }, ...tempos.sort((a, b) => a.tick - b.tick)];
  // Seconds at the start of each tempo segment.
  const starts = [0];
  for (let i = 1; i < map.length; i++) starts.push(starts[i - 1] + ((map[i].tick - map[i - 1].tick) * map[i - 1].us) / ppq / 1e6);
  return (tick) => {
    let i = map.length - 1;
    while (i > 0 && map[i].tick > tick) i--;
    return starts[i] + ((tick - map[i].tick) * map[i].us) / ppq / 1e6;
  };
}

/**
 * The kicks and cymbals of a drum part, each [seconds, strength 0-1 from velocity, length in seconds],
 * in time order, plus how many notes of each number there were (for the printout: other drums are not
 * used yet). The length is the note's own, as drawn in the DAW: how long the world takes to settle.
 */
export function drumsOf(notes) {
  const pick = (numbers) => {
    const hits = [];
    for (const n of notes) {
      if (!numbers.includes(n.note)) continue;
      const strength = n.velocity / 127;
      const last = hits[hits.length - 1];
      if (last && n.t - last[0] < SAME_HIT) {
        last[1] = Math.max(last[1], strength);
        last[2] = Math.max(last[2], n.length);
      } else hits.push([n.t, strength, n.length]);
    }
    return hits.map(([t, s, l]) => [Math.round(t * 1000) / 1000, Math.round(s * 100) / 100, Math.round(l * 1000) / 1000]);
  };
  const counts = {};
  for (const n of notes) counts[n.note] = (counts[n.note] ?? 0) + 1;
  return { kicks: pick(KICK_NOTES), cymbals: pick(CYMBAL_NOTES), counts };
}

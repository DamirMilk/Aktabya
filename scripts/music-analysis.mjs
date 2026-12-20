// How far a world answers its song: reads a decoded mp3 and returns its envelope (loudness curves, every
// kick with its strength, the strongest hits and the rare sub-bass quakes). The audio itself is never changed: this only reads it.
//
// Pure and without `node:` imports, so the same file runs in Node (test/music.test.ts) and in Chrome
// (scripts/music.mjs decodes the mp3 there and calls `analyse` in the page). Everything that shapes the
// result lives here, constants included: scripts/music-files.mjs hashes this file, and an envelope made
// with other constants counts as stale and is made again by the next `npm run music`.
//
// Levels are 10 * log10 of the mean square ("dBFS" below): a full-scale square wave is 0, a full-scale
// sine -3. Every curve is read on one fixed range shared by all songs, so a loud master moves its world
// more than a quiet one, as it was made.

/** The rate the mp3 is decoded at. 22,050 keeps everything up to 11 kHz, above the `air` band. */
export const SAMPLE_RATE = 22050;
/** Values a second in the envelope. */
export const RATE = 20;
/** Silence, so it is a number and not -Infinity. */
export const FLOOR_DB = -90;

// The curves: smoothing (full width at half maximum, seconds) and the fixed range, in dBFS, that is
// read as 0 to 1. Set from the printed percentiles of the first four songs (2026-12-20): their quiet
// parts sit near the bottom, their loudest near the top. A later master outside them clamps.
export const ENERGY_SECONDS = 4;
export const ENERGY_DB = [-26, -13];
export const SWELL_SECONDS = 0.8;
export const SWELL_DB = [-26, -13];
export const LOW_SECONDS = 0.6;
export const LOW_DB = [-32, -14];
export const LOW_BAND = [20, 150];
export const AIR_SECONDS = 0.6;
export const AIR_DB = [-48, -30];
export const AIR_BAND = [4000, 10000];

/** FFT for the bands and the hits, Hann window, centred on each frame. */
export const FFT_SIZE = 2048;

// Hits: the strongest onsets (spectral flux), for the crows.
/** A candidate must stand this many median absolute deviations above the median flux around it. */
export const HIT_K = 4;
/** The window for that median, seconds. */
export const HIT_WINDOW = 8;
/** Flux below this never counts, so noise in a quiet passage is not a hit. */
export const HIT_FLOOR = 1;
/** Seconds between two hits, at least. At most one hit per started minute of the song. */
export const HIT_GAP = 8;

// Quakes: sudden strong sub-bass, for the camera.
export const QUAKE_BAND = [25, 56];
/** The RMS window, seconds: at least two periods of 25 Hz, or it ripples. */
export const QUAKE_WINDOW = 0.1;
/** The sub-bass must climb this many dB... */
export const QUAKE_RISE = 9;
/** ...within this many seconds. */
export const QUAKE_RISE_SECONDS = 0.15;
/** Where the peak after a rise is looked for, seconds. */
export const QUAKE_PEAK_SECONDS = 0.3;
/** The peak must reach the song's own loudest 1% of sub-bass... */
export const QUAKE_PERCENTILE = 0.99;
/** ...and this absolute level (dBFS of sub-bass RMS). This keeps most songs at none. */
export const QUAKE_FLOOR = -18;
/** dB over the floor that make strength 1. */
export const QUAKE_FULL = 12;
export const QUAKE_GAP = 60;
export const QUAKE_MAX = 3;

// Kicks: every stroke of the kick drum, with its strength, for what hits with the rhythm (the fog, the
// trees, the water). A sudden rise of the low end that dies away again quickly: a bass note that goes
// on is not a kick. Found on a fine grid of its own.
export const KICK_BAND = [40, 160];
/** The grid, seconds: 5 ms, so a kick lands where it is heard. */
export const KICK_STEP = 0.005;
/** The RMS window, seconds: longer than a period of 40 Hz, or the level ripples and every bass note looks like many kicks. */
export const KICK_WINDOW = 0.04;
/** The low end must climb this many dB... */
export const KICK_RISE = 6;
/** ...within this many seconds. */
export const KICK_RISE_SECONDS = 0.05;
/** Where its peak is looked for after the rise, seconds. */
export const KICK_PEAK_SECONDS = 0.06;
/** A peak below this (dBFS of the band's RMS) is no kick. One scale for all songs, like the curves. */
export const KICK_FLOOR = -30;
/** dB over the floor that make strength 1. */
export const KICK_FULL = 22;
/** Seconds between two kicks, at least (sixteenths at 125 bpm are 0.12 s). */
export const KICK_GAP = 0.1;
/** A kick has fallen this many dB below its peak... */
export const KICK_DECAY = 6;
/** ...this many seconds after it. */
export const KICK_DECAY_SECONDS = 0.15;

// Cymbals: every stroke of a cymbal or hi-hat, from the top of the sound (above 5 kHz), with its strength.
export const CYMBAL_FROM = 5000;
export const CYMBAL_STEP = 0.005;
/** The RMS window, seconds. */
export const CYMBAL_WINDOW = 0.01;
/** The top must climb this many dB within CYMBAL_RISE_SECONDS. */
export const CYMBAL_RISE = 6;
export const CYMBAL_RISE_SECONDS = 0.02;
export const CYMBAL_PEAK_SECONDS = 0.02;
/** A peak below this (dBFS of the band's RMS) is no stroke. */
export const CYMBAL_FLOOR = -45;
/** dB over the floor that make strength 1. */
export const CYMBAL_FULL = 20;
/** Seconds between two strokes, at least. */
export const CYMBAL_GAP = 0.06;

const HOP = SAMPLE_RATE / RATE; // 1102.5 samples: frame i is centred on i / RATE seconds

/**
 * The envelope of one song. `channels` are the decoded channels at SAMPLE_RATE; they are mixed to mono
 * here (decodeAudioData keeps the file's own channels, even in a one-channel context).
 */
export function analyse(channels, sampleRate) {
  if (sampleRate !== SAMPLE_RATE) throw new Error(`analyse wants ${SAMPLE_RATE} Hz, got ${sampleRate}`);
  const x = mono(channels);
  const n = x.length;
  const frames = n ? Math.floor((n - 1) / HOP) + 1 : 0;

  const power = new Float64Array(frames);
  for (let i = 0; i < frames; i++) power[i] = meanSquare(x, i * HOP, HOP / 2);

  const { low, air, flux } = spectra(x, frames);
  const curves = {
    energy: curve(power, ENERGY_SECONDS, ENERGY_DB),
    swell: curve(power, SWELL_SECONDS, SWELL_DB),
    low: curve(low, LOW_SECONDS, LOW_DB),
    air: curve(air, AIR_SECONDS, AIR_DB),
  };
  const seconds = n / SAMPLE_RATE;
  const hits = findHits(flux, seconds);
  const sub = subBass(x, frames);
  const kicks = findKicks(x);
  const cymbals = findCymbals(x);

  return {
    seconds: Math.round(seconds * 1000) / 1000,
    rate: RATE,
    energy: base64(curves.energy.bytes),
    swell: base64(curves.swell.bytes),
    low: base64(curves.low.bytes),
    air: base64(curves.air.bytes),
    hits: hits.map((h) => h.t),
    quakes: sub.quakes,
    kicks: kicks.map((k) => [k.t, k.strength]),
    cymbals: cymbals.map((k) => [k.t, k.strength]),
    // For the printout only; scripts/music.mjs does not store it.
    report: {
      energy: percentiles(curves.energy.db),
      swell: percentiles(curves.swell.db),
      low: percentiles(curves.low.db),
      air: percentiles(curves.air.db),
      flux: percentiles(flux),
      hitFlux: hits.map((h) => round(h.flux, 2)),
      subPeak: round(sub.peak, 1),
      subRise: sub.rise === undefined ? null : round(sub.rise, 1),
      kickPeaks: percentiles(kicks.map((k) => k.peak)),
      kickStrengths: percentiles(kicks.map((k) => k.strength)),
      cymbalPeaks: percentiles(cymbals.map((k) => k.peak)),
    },
  };
}

function mono(channels) {
  if (channels.length === 1) return channels[0];
  const n = channels[0].length;
  const out = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i];
  for (let i = 0; i < n; i++) out[i] /= channels.length;
  return out;
}

/** Mean square of the samples within `half` samples of `centre`, starts rounded to the nearest sample. */
function meanSquare(x, centre, half) {
  const start = Math.max(0, Math.round(centre - half));
  const end = Math.min(x.length, Math.round(centre + half));
  let sum = 0;
  for (let i = start; i < end; i++) sum += x[i] * x[i];
  return end > start ? sum / (end - start) : 0;
}

/** Per frame: the mean square of the low and air bands, and the spectral flux. */
function spectra(x, frames) {
  const N = FFT_SIZE;
  const fft = makeFft(N);
  const window = new Float64Array(N);
  let wSum = 0;
  let wSquares = 0;
  for (let k = 0; k < N; k++) {
    window[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / N);
    wSum += window[k];
    wSquares += window[k] * window[k];
  }
  // One-sided Parseval: a band's mean square is 2 * sum |X|^2 / (N * sum w^2).
  const bandScale = 2 / (N * wSquares);
  // Magnitudes for the flux, scaled so a full-scale sine's peak bin is about 1.
  const magScale = 2 / wSum;
  const binOf = (hz) => (hz * N) / SAMPLE_RATE;
  const lowBins = [Math.ceil(binOf(LOW_BAND[0])), Math.floor(binOf(LOW_BAND[1]))];
  const airBins = [Math.ceil(binOf(AIR_BAND[0])), Math.floor(binOf(AIR_BAND[1]))];

  const low = new Float64Array(frames);
  const air = new Float64Array(frames);
  const flux = new Float64Array(frames);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let mags = new Float64Array(N / 2 + 1);
  let before = new Float64Array(N / 2 + 1);
  let beforeInside = false;
  for (let i = 0; i < frames; i++) {
    const start = Math.round(i * HOP) - N / 2;
    const inside = start >= 0 && start + N <= x.length;
    for (let k = 0; k < N; k++) {
      const s = start + k;
      re[k] = s >= 0 && s < x.length ? x[s] * window[k] : 0;
      im[k] = 0;
    }
    fft(re, im);
    let l = 0;
    let a = 0;
    for (let k = 0; k <= N / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      mags[k] = Math.sqrt(p) * magScale;
      if (k >= lowBins[0] && k <= lowBins[1]) l += p;
      if (k >= airBins[0] && k <= airBins[1]) a += p;
    }
    low[i] = l * bandScale;
    air[i] = a * bandScale;
    // Only between two windows that lie wholly inside the song: the song's own start is not a hit.
    if (inside && beforeInside) {
      let f = 0;
      for (let k = 0; k <= N / 2; k++) if (mags[k] > before[k]) f += mags[k] - before[k];
      flux[i] = f;
    }
    [mags, before] = [before, mags];
    beforeInside = inside;
  }
  return { low, air, flux };
}

/** In-place radix-2 FFT of size N. */
function makeFft(N) {
  const bits = Math.log2(N);
  const reverse = new Uint32Array(N);
  for (let i = 0; i < N; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    reverse[i] = r;
  }
  const cos = new Float64Array(N / 2);
  const sin = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / N);
    sin[i] = -Math.sin((2 * Math.PI * i) / N);
  }
  return (re, im) => {
    for (let i = 0; i < N; i++) {
      const j = reverse[i];
      if (j > i) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let size = 2; size <= N; size *= 2) {
      const half = size / 2;
      const step = N / size;
      for (let start = 0; start < N; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step];
          const s = sin[k * step];
          const a = start + k;
          const b = a + half;
          const tr = re[b] * c - im[b] * s;
          const ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  };
}

/**
 * Power smoothed with a centred Gaussian (cut at the song's ends and re-normalised over what is left),
 * then in dBFS, then read on its fixed range. Power, not decibels, is averaged, so a short break does
 * not pull the curve down; in return a curve rises a little early before a loud part and falls late.
 */
function curve(power, fwhmSeconds, [lo, hi]) {
  const smooth = gaussian(power, fwhmSeconds);
  const db = new Float64Array(smooth.length);
  const bytes = new Uint8Array(smooth.length);
  for (let i = 0; i < smooth.length; i++) {
    db[i] = decibels(smooth[i]);
    bytes[i] = Math.round(clamp01((db[i] - lo) / (hi - lo)) * 255);
  }
  return { db, bytes };
}

function gaussian(values, fwhmSeconds) {
  const sigma = (fwhmSeconds / (2 * Math.sqrt(2 * Math.LN2))) * RATE;
  const radius = Math.ceil(3 * sigma);
  const kernel = new Float64Array(2 * radius + 1);
  for (let j = -radius; j <= radius; j++) kernel[j + radius] = Math.exp(-(j * j) / (2 * sigma * sigma));
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    let weight = 0;
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length - 1, i + radius);
    for (let j = from; j <= to; j++) {
      const w = kernel[j - i + radius];
      sum += w * values[j];
      weight += w;
    }
    out[i] = weight > 0 ? sum / weight : 0;
  }
  return out;
}

/**
 * The song's strongest onsets: local peaks of the flux that stand HIT_K median absolute deviations above
 * the median around them and above HIT_FLOOR, at least HIT_GAP apart, at most one per started minute.
 */
function findHits(flux, seconds) {
  const half = Math.round((HIT_WINDOW / 2) * RATE);
  const candidates = [];
  for (let i = 1; i < flux.length - 1; i++) {
    const f = flux[i];
    if (f <= HIT_FLOOR || f <= flux[i - 1] || f < flux[i + 1]) continue;
    const around = Array.from(flux.subarray(Math.max(0, i - half), Math.min(flux.length, i + half + 1)));
    const median = medianOf(around);
    const mad = medianOf(around.map((v) => Math.abs(v - median)));
    if (f > median + HIT_K * mad) candidates.push({ t: i / RATE, flux: f, rank: Math.round(f * 1e4) });
  }
  const cap = Math.ceil(seconds / 60 - 1e-9);
  return select(candidates, HIT_GAP, cap);
}

/**
 * Sudden strong sub-bass. The band is a 4th-order Butterworth band-pass run forward and backward (no
 * delay, twice the slope); its RMS over QUAKE_WINDOW on the frame grid.
 */
function subBass(x, frames) {
  const band = bandPass(x);
  const db = new Float64Array(frames);
  for (let i = 0; i < frames; i++) db[i] = decibels(meanSquare(band, i * HOP, (QUAKE_WINDOW * SAMPLE_RATE) / 2));
  const top = frames ? quantile(Array.from(db).sort((a, b) => a - b), QUAKE_PERCENTILE) : FLOOR_DB;
  const back = Math.round(QUAKE_RISE_SECONDS * RATE);
  const ahead = Math.round(QUAKE_PEAK_SECONDS * RATE);
  const candidates = [];
  let rise;
  for (let i = 1; i < frames; i++) {
    let lowest = Infinity;
    for (let j = Math.max(0, i - back); j < i; j++) lowest = Math.min(lowest, db[j]);
    if (db[i] - lowest < QUAKE_RISE) continue;
    let peak = -Infinity;
    for (let j = i; j <= Math.min(frames - 1, i + ahead); j++) peak = Math.max(peak, db[j]);
    rise = rise === undefined ? peak : Math.max(rise, peak);
    if (peak < top || peak <= QUAKE_FLOOR) continue;
    // The moment the bass is there: the first frame within 3 dB of the peak.
    let at = i;
    while (db[at] < peak - 3) at++;
    candidates.push({ t: at / RATE, peak, rank: Math.round(peak * 100) });
  }
  const quakes = select(candidates, QUAKE_GAP, QUAKE_MAX).map((q) => [
    q.t,
    round(clamp01((q.peak - QUAKE_FLOOR) / QUAKE_FULL), 2),
  ]);
  let peak = FLOOR_DB;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, db[i]);
  return { quakes, peak, rise };
}

/**
 * Every kick: the band's RMS on a KICK_STEP grid climbs KICK_RISE dB within KICK_RISE_SECONDS, and the
 * peak just after reaches KICK_FLOOR. Its moment is the first step within 3 dB of that peak; the next
 * kick comes KICK_GAP later at the earliest. Strength: dB over the floor, KICK_FULL being 1.
 */
function findKicks(x) {
  const band = bandPass(x, KICK_BAND);
  const decay = Math.round(KICK_DECAY_SECONDS / KICK_STEP);
  // A kick dies away; a bass note that goes on is not one.
  return strokes(band, KICK_STEP, KICK_WINDOW, KICK_RISE, KICK_RISE_SECONDS, KICK_PEAK_SECONDS, KICK_FLOOR, KICK_FULL, KICK_GAP, (db, at, peak) =>
    db[Math.min(db.length - 1, at + decay)] <= peak - KICK_DECAY,
  );
}

/** Every stroke of a cymbal or hi-hat: a sudden rise of everything above CYMBAL_FROM. */
function findCymbals(x) {
  const top = Float64Array.from(x);
  const qs = [1 / (2 * Math.cos(Math.PI / 8)), 1 / (2 * Math.cos((3 * Math.PI) / 8))];
  for (const q of qs) run(biquad('high', CYMBAL_FROM, q), top, false);
  for (const q of qs) run(biquad('high', CYMBAL_FROM, q), top, true);
  return strokes(top, CYMBAL_STEP, CYMBAL_WINDOW, CYMBAL_RISE, CYMBAL_RISE_SECONDS, CYMBAL_PEAK_SECONDS, CYMBAL_FLOOR, CYMBAL_FULL, CYMBAL_GAP);
}

/**
 * Strokes in one band: its RMS on a grid climbs `rise` dB within `riseSeconds`, the peak just after
 * reaches `floor`, and `keep` (if given) agrees. Its moment is the first step within 3 dB of that peak;
 * the next comes `gapSeconds` later at the earliest. Strength: dB over the floor, `full` being 1.
 */
function strokes(band, stepSeconds, window, rise, riseSeconds, peakSeconds, floor, full, gapSeconds, keep) {
  const step = stepSeconds * SAMPLE_RATE;
  const steps = band.length ? Math.floor((band.length - 1) / step) + 1 : 0;
  const db = new Float64Array(steps);
  for (let i = 0; i < steps; i++) db[i] = decibels(meanSquare(band, i * step, (window * SAMPLE_RATE) / 2));
  const back = Math.max(1, Math.round(riseSeconds / stepSeconds));
  const ahead = Math.round(peakSeconds / stepSeconds);
  const gap = Math.round(gapSeconds / stepSeconds);
  const found = [];
  for (let i = 1; i < steps; i++) {
    let lowest = Infinity;
    for (let j = Math.max(0, i - back); j < i; j++) lowest = Math.min(lowest, db[j]);
    if (db[i] - lowest < rise) continue;
    let peak = -Infinity;
    let top = i;
    for (let j = i; j <= Math.min(steps - 1, i + ahead); j++) if (db[j] > peak) [peak, top] = [db[j], j];
    if (peak <= floor) continue;
    let at = i;
    while (db[at] < peak - 3) at++;
    if (keep && !keep(db, top, peak)) {
      i = at;
      continue;
    }
    found.push({ t: round(at * stepSeconds, 3), peak, strength: round(clamp01((peak - floor) / full), 2) });
    i = at + gap - 1;
  }
  return found;
}

function bandPass(x, [lowHz, highHz] = QUAKE_BAND) {
  // A 4th-order Butterworth is two biquads with these Qs.
  const qs = [1 / (2 * Math.cos(Math.PI / 8)), 1 / (2 * Math.cos((3 * Math.PI) / 8))];
  const sections = [
    ...qs.map((q) => biquad('high', lowHz, q)),
    ...qs.map((q) => biquad('low', highHz, q)),
  ];
  const y = Float64Array.from(x);
  for (const s of sections) run(s, y, false);
  for (const s of sections) run(s, y, true);
  return y;
}

function biquad(type, hz, q) {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b = type === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

/** One biquad in place (transposed direct form II), forwards or backwards. */
function run({ b0, b1, b2, a1, a2 }, y, backwards) {
  let z1 = 0;
  let z2 = 0;
  const n = y.length;
  for (let k = 0; k < n; k++) {
    const i = backwards ? n - 1 - k : k;
    const input = y[i];
    const out = b0 * input + z1;
    z1 = b1 * input - a1 * out + z2;
    z2 = b2 * input - a2 * out;
    y[i] = out;
  }
}

/**
 * The same for hits and quakes: strongest first, at equal strength earliest first, each one at least
 * `gap` seconds from every one already taken, at most `cap`. Then in time order.
 */
function select(candidates, gap, cap) {
  const sorted = [...candidates].sort((a, b) => b.rank - a.rank || a.t - b.t);
  const taken = [];
  for (const c of sorted) {
    if (taken.length >= cap) break;
    if (taken.every((t) => Math.abs(t.t - c.t) >= gap)) taken.push(c);
  }
  return taken.sort((a, b) => a.t - b.t);
}

function decibels(meanSquareValue) {
  return meanSquareValue > 0 ? Math.max(FLOOR_DB, 10 * Math.log10(meanSquareValue)) : FLOOR_DB;
}

function percentiles(values) {
  if (!values.length) return [FLOOR_DB, FLOOR_DB, FLOOR_DB];
  const sorted = Array.from(values).sort((a, b) => a - b);
  return [0.05, 0.5, 0.98].map((p) => round(quantile(sorted, p), 1));
}

function quantile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
}

function medianOf(values) {
  const sorted = values.sort((a, b) => a - b);
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const round = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits;

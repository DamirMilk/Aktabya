// npm run music [album[/song]] [--force]
// Makes the envelope of every song whose mp3 is in public/audio: src/releases/<album>/songs/<NN-slug>.music.json,
// which says how far the world answers the song while it plays (slow loudness curves, the strongest hits,
// rare sub-bass quakes). The mp3 itself is only read, never changed.
//
// An envelope made from the same mp3 with the same scripts/music-analysis.mjs is skipped (--force makes it
// again), and with nothing to make Chrome is not started. The mp3 is decoded in headless Chrome
// (decodeAudioData) and analysed there, so no samples cross over to Node.
// Locally a song that cannot be analysed stops the run. Under CI it is a warning and the run goes on: that
// song does not react on the site, and the deploy is not held up for it (the workflow runs this before the
// tests and the build; envelopes made in CI are not committed).
import { createServer } from 'node:http';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { openChrome } from './chrome.mjs';
import { drumsOf, offsetOf, parseMidi, placeDrums, tempoOf } from './midi.mjs';
import { lengthOf } from './mp3-length.mjs';
import * as analysis from './music-analysis.mjs';
import {
  ENVELOPE_VERSION,
  analysisFile,
  analysisHash,
  drumsKey,
  fileHash,
  isCurrent,
  readEnvelope,
  root,
  songsWithAudio,
} from './music-files.mjs';

const CI = !!process.env.CI;
const PORT = 9335;
const args = process.argv.slice(2);
const force = args.includes('--force');
const asked = args.find((a) => !a.startsWith('--'));

const matches = (s) => {
  if (!asked) return true;
  const [album, song] = asked.split('/');
  return s.album === album && (!song || s.key === `${album}/${song}` || s.name === song);
};

const all = (await songsWithAudio()).filter((s) => s.present && matches(s));
if (asked && !all.length) {
  console.error(`No song with an mp3 in public/audio matches ${asked}.`);
  process.exit(1);
}

const analysisSum = analysisHash();
const todo = [];
for (const s of all) {
  s.mp3Hash = fileHash(s.mp3);
  s.drumsHash = drumsKey(s.drums, s.song.drums);
  s.stored = readEnvelope(s.envelope);
  if (force || !isCurrent(s.stored, s.mp3Hash, analysisSum, s.drumsHash)) todo.push(s);
}
if (!todo.length) {
  console.log(`Every envelope is current (${all.length} song${all.length === 1 ? '' : 's'} with an mp3).`);
  process.exit(0);
}

const failed = [];
const fail = (s, reason) => {
  failed.push(s);
  if (CI) {
    console.log(`::warning::${s.key} does not react to its music: ${reason}`);
    // An envelope of another mp3 would move the world at the wrong moments.
    if (s.stored && s.stored.mp3 !== s.mp3Hash) rmSync(s.envelope, { force: true });
  } else {
    console.error(`${s.key}: ${reason}`);
  }
};

// The page, the analysis module and the mp3s, from one local address.
const server = createServer((req, res) => {
  const url = req.url ?? '/';
  if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>music</title>');
  if (url === '/music-analysis.mjs') {
    return res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(analysisFile));
  }
  const song = todo[Number(url.match(/^\/mp3\/(\d+)$/)?.[1])];
  if (song) return res.writeHead(200, { 'content-type': 'audio/mpeg' }).end(readFileSync(song.mp3));
  res.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let chrome;
try {
  chrome = await openChrome({ port: PORT, args: ['--mute-audio'] });
  await chrome.send('Page.navigate', { url: `${base}/` });
  for (let i = 0; i < 50; i++) {
    const ready = await chrome.send('Runtime.evaluate', { expression: 'location.href' });
    if (ready.result?.result?.value === `${base}/`) break;
    await new Promise((r) => setTimeout(r, 100));
  }

  for (const [i, s] of todo.entries()) {
    const started = Date.now();
    const reply = await chrome.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const m = await import('/music-analysis.mjs');
        const data = await (await fetch('/mp3/${i}')).arrayBuffer();
        const audio = await new OfflineAudioContext(1, 1, m.SAMPLE_RATE).decodeAudioData(data);
        const channels = [];
        for (let c = 0; c < audio.numberOfChannels; c++) channels.push(audio.getChannelData(c));
        return JSON.stringify(m.analyse(channels, audio.sampleRate));
      })()`,
    });
    const value = reply.result?.result?.value;
    if (typeof value !== 'string') {
      const why = reply.result?.exceptionDetails?.exception?.description ?? reply.error?.message ?? 'no answer from Chrome';
      fail(s, `could not be analysed (${why.split('\n')[0]})`);
      continue;
    }
    const { report, ...fields } = JSON.parse(value);
    // The rhythm comes only from the song's drums file; without one the world does not answer it.
    let drums = null;
    if (s.drumsHash) {
      try {
        const bytes = readFileSync(s.drums);
        drums = placeDrums(drumsOf(parseMidi(bytes)), tempoOf(bytes), s.song.drums);
      } catch (error) {
        fail(s, `its drums file cannot be read (${error.message})`);
        continue;
      }
    }
    const heard = fields.kicks;
    fields.kicks = drums ? drums.kicks : [];
    fields.cymbals = drums ? drums.cymbals : [];
    const envelope = { version: ENVELOPE_VERSION, mp3: s.mp3Hash, drums: s.drumsHash, analysis: analysisSum, ...fields };
    writeFileSync(s.envelope, `${JSON.stringify(envelope, null, 2)}\n`);
    print(s, envelope, report, Date.now() - started, drums && { ...drums, offset: offsetOf(drums.kicks, heard), atZero: offsetOf(drums.kicks, heard, 0) ?? { matched: 0 } });
  }
} catch (error) {
  for (const s of todo.filter((t) => !failed.includes(t) && !t.done)) fail(s, error.message ?? String(error));
} finally {
  chrome?.close();
  server.close();
}

if (failed.length && !CI) process.exit(1);

function print(s, envelope, report, ms, drums) {
  s.done = true;
  const time = (t) => `${lengthOf(Math.floor(t))}${(t % 1).toFixed(2).slice(1)}`;
  const curve = (name, [lo, hi]) => {
    const [p5, p50, p98] = report[name];
    return `  ${name.padEnd(7)} p5 ${p5}  p50 ${p50}  p98 ${p98} dBFS  (read from ${lo} to ${hi})`;
  };
  console.log(`${s.key}  ${lengthOf(envelope.seconds)}  -> ${relative(root, s.envelope)}  (${(ms / 1000).toFixed(1)} s)`);
  console.log(curve('energy', analysis.ENERGY_DB));
  console.log(curve('swell', analysis.SWELL_DB));
  console.log(curve('low', analysis.LOW_DB));
  console.log(curve('air', analysis.AIR_DB));
  const [f5, f50, f98] = report.flux;
  console.log(
    `  hits    ${envelope.hits.length ? envelope.hits.map((t, i) => `${time(t)} (flux ${report.hitFlux[i]})`).join(', ') : 'none'}` +
      `  [flux p5 ${f5}, p50 ${f50}, p98 ${f98}; floor ${analysis.HIT_FLOOR}]`,
  );
  const quakes = envelope.quakes.length ? envelope.quakes.map(([t, strength]) => `${time(t)} (${strength})`).join(', ') : 'none';
  if (!drums) {
    console.log(`  drums   none: the world does not answer this song (put its drum part, exported from the DAW, at ${relative(root, s.drums)})`);
  } else {
    const names = { 35: 'kick', 36: 'kick', 38: 'snare', 40: 'snare', 42: 'closed hat', 44: 'pedal hat', 46: 'open hat', 49: 'crash', 51: 'ride', 57: 'crash', 59: 'ride' };
    const notes = Object.entries(drums.counts).map(([n, c]) => `${n}${names[n] ? ` ${names[n]}` : ''} x${c}`).join(', ');
    console.log(`  drums   ${envelope.kicks.length} kicks, ${envelope.cymbals.length} cymbal strokes  [notes: ${notes}]`);
    const o = drums.offset;
    const at0 = drums.atZero;
    if (!o) console.log('  timing  cannot be checked: no kicks heard in the mp3 to compare with');
    else if (Math.abs(o.shift) <= 0.01 || o.matched <= at0.matched + 0.1)
      console.log(
        `  timing  ${Math.round(at0.matched * 100)}% of its kicks land on a kick heard in the mp3 (within 15 ms)` +
          (at0.matched < 0.9 ? `; the rest have no kick in the mp3 where the MIDI puts them` : ''),
      );
    else
      console.log(
        `::warning::${s.key}: the drums file looks ${Math.abs(o.shift * 1000)} ms ${o.shift > 0 ? 'later' : 'earlier'} than the mp3 ` +
          `(${Math.round(o.matched * 100)}% of its kicks heard there at that shift, ${Math.round(at0.matched * 100)}% without). Export both from the same start, or tell Claude the offset.`,
      );
  }
  console.log(
    `  quakes  ${quakes}  [sub-bass peak ${report.subPeak} dBFS, loudest rise ${report.subRise ?? 'none'} dBFS; floor ${analysis.QUAKE_FLOOR}]`,
  );
}

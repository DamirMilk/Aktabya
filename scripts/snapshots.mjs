// npm run snapshots [slug ...]
// Takes a still of each release's world from its album title view and saves it as
// src/releases/<slug>/snapshot.jpg, the release's picture on the start page until it has a cover.jpg.
// Builds the site, serves it, and drives Chrome over its DevTools protocol (scripts/chrome.mjs).
// Chrome is found in the usual places; set CHROME to its path otherwise. Software WebGL is slow: it
// waits until the world has been quiet (nothing building, compiling or uploading) for a few seconds,
// at most SNAPSHOT_WAIT seconds (default 180) per world.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome, openChrome, sleep } from './chrome.mjs';

const root = join(import.meta.dirname, '..');
const releases = join(root, 'src', 'releases');
const PORT = 4180;
const SIZE = 800;
const WAIT = Number(process.env.SNAPSHOT_WAIT ?? 180) * 1000;
const QUIET = 5000;

const asked = process.argv.slice(2);
const slugs = readdirSync(releases).filter(
  (s) => !s.startsWith('_') && existsSync(join(releases, s, 'release.ts')) && (!asked.length || asked.includes(s)),
);
if (!slugs.length) {
  console.error(`No release folder matches ${asked.join(', ')}.`);
  process.exit(1);
}

if (!findChrome()) {
  console.error('Chrome not found. Set CHROME to its path.');
  process.exit(1);
}

const vite = (args) => [process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...args], { cwd: root }];

console.log('Building the site...');
const build = spawnSync(...vite(['build', '--logLevel', 'warn']));
if (build.status !== 0) {
  console.error(String(build.stderr || build.stdout));
  process.exit(1);
}
const server = spawn(...vite(['preview', '--port', String(PORT), '--strictPort']));
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));
let chrome;
const stop = () => {
  chrome?.close();
  server.kill();
};

try {
  // The site must answer before Chrome goes there, or it photographs an error page.
  let up = false;
  for (let i = 0; i < 75 && !up && server.exitCode === null; i++) {
    await sleep(200);
    up = await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false);
  }
  if (!up) throw new Error(`The preview server did not start:\n${serverLog}`);

  chrome = await openChrome({ port: 9334, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const { send } = chrome;
  await send('Emulation.setDeviceMetricsOverride', { width: SIZE, height: SIZE, deviceScaleFactor: 1, mobile: false });

  for (const slug of slugs) {
    console.log(`${slug}: waiting for the world...`);
    // A fresh page per world, as headless Chrome is slow to hop between them.
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await send('Page.navigate', { url: `http://localhost:${PORT}/?snapshot#${slug}` });
    const start = Date.now();
    let quietSince = Infinity;
    let reason = '';
    await sleep(3000);
    while (Date.now() - start < WAIT) {
      const busy = await send('Runtime.evaluate', { expression: "window.aktabyaBusy?.() ?? 'not loaded'" });
      reason = busy.result?.result?.value ?? 'no answer';
      if (reason === '') quietSince = Math.min(quietSince, Date.now());
      else quietSince = Infinity;
      if (Date.now() - quietSince >= QUIET) break;
      await sleep(500);
    }
    if (Date.now() - quietSince < QUIET) console.warn(`${slug}: still busy after ${WAIT / 1000} s (${reason}), taking the picture anyway.`);
    else console.log(`${slug}: ready after ${Math.round((Date.now() - start - QUIET) / 1000)} s.`);
    const loaded = await send('Runtime.evaluate', { expression: "!!document.querySelector('.journey .stage canvas')" });
    if (loaded.result?.result?.value !== true) throw new Error(`${slug}: the site did not load, or has no 3D. Nothing saved.`);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    if (!shot.result?.data) throw new Error(`No picture for ${slug}.`);
    const file = join(releases, slug, 'snapshot.jpg');
    writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    console.log(`${slug}: saved ${file}`);
  }
} catch (error) {
  console.error(error.message ?? error);
  process.exitCode = 1;
} finally {
  stop();
}

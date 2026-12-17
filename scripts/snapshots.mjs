// npm run snapshots [slug ...]
// Takes a still of each release's world from its album title view and saves it as
// src/releases/<slug>/snapshot.jpg, the release's picture on the start page until it has a cover.jpg.
// Builds the site, serves it, and drives Chrome over its DevTools protocol (no extra packages).
// Chrome is found in the usual places; set CHROME to its path otherwise. Software WebGL is slow: it
// waits until the world has been quiet (nothing building, compiling or uploading) for a few seconds,
// at most SNAPSHOT_WAIT seconds (default 180) per world.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

const chromePath = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('Chrome not found. Set CHROME to its path.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const profile = mkdtempSync(join(tmpdir(), 'aktabya-snapshots-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=9334',
  `--user-data-dir=${profile}`,
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--no-first-run',
  '--mute-audio',
  'about:blank',
]);

const stop = () => {
  chrome.kill();
  server.kill();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 1000);
};

try {
  // The site must answer before Chrome goes there, or it photographs an error page.
  let up = false;
  for (let i = 0; i < 75 && !up && server.exitCode === null; i++) {
    await sleep(200);
    up = await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false);
  }
  if (!up) throw new Error(`The preview server did not start:\n${serverLog}`);

  let page;
  for (let i = 0; i < 100 && !page; i++) {
    await sleep(200);
    page = await fetch('http://127.0.0.1:9334/json')
      .then((r) => r.json())
      .then((targets) => targets.find((t) => t.type === 'page'))
      .catch(() => undefined);
  }
  if (!page) throw new Error('Chrome did not start.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      waiting.get(m.id)(m);
      waiting.delete(m.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const i = ++id;
      waiting.set(i, resolve);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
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
  ws.close();
} catch (error) {
  console.error(error.message ?? error);
  process.exitCode = 1;
} finally {
  stop();
}

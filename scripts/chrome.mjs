// Headless Chrome driven over its DevTools protocol, without extra packages. Used by `npm run snapshots`
// (pictures of the worlds) and `npm run music` (decoding the mp3s for their envelopes).
// Chrome is found in the usual places; set CHROME to its path otherwise.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chrome's path, or undefined. CHROME, when set, is the only place looked at. */
export function findChrome() {
  if (process.env.CHROME) return existsSync(process.env.CHROME) ? process.env.CHROME : undefined;
  return [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((p) => p && existsSync(p));
}

/**
 * Starts Chrome headless on a fresh profile with one blank page and connects to it.
 * `send(method, params)` answers with the protocol's whole reply ({ result } or { error }).
 * Always call `close()`, also after an error.
 */
export async function openChrome({ port, args = [] }) {
  const path = findChrome();
  if (!path) throw new Error('Chrome not found. Set CHROME to its path.');
  const profile = mkdtempSync(join(tmpdir(), 'aktabya-chrome-'));
  const chrome = spawn(path, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    // GitHub's Ubuntu runners cannot start Chrome's sandbox.
    ...(process.env.CI ? ['--no-sandbox'] : []),
    ...args,
    'about:blank',
  ]);
  let ws;
  const close = () => {
    ws?.close();
    chrome.kill();
    // Chrome can hold its profile a little longer on Windows; a profile left in the temp folder is harmless.
    setTimeout(() => {
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
      } catch {
        /* left for the system to clean */
      }
    }, 1000);
  };

  try {
    let page;
    for (let i = 0; i < 100 && !page && chrome.exitCode === null; i++) {
      await sleep(200);
      page = await fetch(`http://127.0.0.1:${port}/json`)
        .then((r) => r.json())
        .then((targets) => targets.find((t) => t.type === 'page'))
        .catch(() => undefined);
    }
    if (!page) throw new Error('Chrome did not start.');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });
  } catch (error) {
    close();
    throw error;
  }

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
  return { send, close };
}

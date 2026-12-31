import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts-imports.ts';

const { ACT_NAMES, CAW, crow, flock, HIPS, live, RUMP, startle, TAIL } = await import('../src/kit/crowLife.ts');
type Crow = ReturnType<typeof crow>;

const DEG = Math.PI / 180;
/** As many as in the graveyard. */
const graveyard = (seed = 1) => flock(seed, Array.from({ length: 14 }, (_, i) => i >= 7));

/** Lets a crow live, and shows it to `see` every frame. */
function watch(c: Crow, seconds: number, see: (c: Crow, t: number) => void, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) {
    live(c, dt);
    see(c, t);
  }
}

test('a crow never jumps from one pose to another, whatever it does', () => {
  // The most each may change in a second: a head turns at up to about 1000 degrees a second, a bill opens in a tenth of one, a wing in less.
  const fastest: Record<string, number> = { pitch: 9, yaw: 8, lean: 12, rise: 2.5, turn: 22, nod: 22, tilt: 24, bill: 18, reach: 1.2, lift: 1.2, aside: 1.6, puff: 6, left: 11, right: 11, tail: 9, fan: 9 };
  const dt = 1 / 240;
  for (const c of graveyard()) {
    let last = { ...c.pose };
    watch(c, 240, () => {
      for (const [k, v] of Object.entries(c.pose)) {
        // Also caught when it is not a number. No assert for each: there are millions.
        const speed = Math.abs(v - last[k as keyof typeof last]) / dt;
        if (!(speed < fastest[k])) assert.fail(`${k} at ${speed.toFixed(1)} a second while ${c.doing}`);
      }
      last = { ...c.pose };
    }, dt);
  }
});

test('its head is held still most of the time, and gets where it looks in a fifth of a second', () => {
  for (const c of graveyard()) {
    let [still, all, moving, longest, last] = [0, 0, 0, 0, c.pose.turn];
    watch(c, 300, () => {
      if (c.doing) return void ([moving, last] = [0, c.pose.turn]);
      const moved = Math.abs(c.pose.turn - last) > 0.1 * DEG;
      last = c.pose.turn;
      all++;
      if (!moved) still++;
      moving = moved ? moving + 1 / 60 : 0;
      longest = Math.max(longest, moving);
    });
    assert.ok(still / all > 0.8, `still ${((still / all) * 100).toFixed(0)}% of the time`);
    assert.ok(longest < 0.26, `a turn of ${longest.toFixed(2)} s`);
  }
});

test('the flock does everything a crow does, and no two crows in step', () => {
  const crows = graveyard();
  const [step, seconds] = [1 / 30, 600];
  const started = crows.map(() => [] as { name: string; at: number }[]);
  const turns = crows.map(() => [] as number[]);
  let busy = 0;
  let [frames, idle] = [0, 0];
  const before = crows.map((): string | null => null);
  for (let t = 0; t < seconds; t += step) {
    crows.forEach((c, i) => {
      live(c, step);
      if (c.doing && c.doing !== before[i]) started[i].push({ name: c.doing, at: t });
      before[i] = c.doing;
      turns[i].push(c.pose.turn);
      if (c.doing) busy++;
    });
    frames++;
    if (crows.every((c) => !c.doing)) idle++;
  }
  const done = new Set(started.flat().map((s) => s.name));
  assert.deepEqual([...done].sort(), [...ACT_NAMES].sort());
  // Some of them always at something, most of them only sitting there.
  const share = busy / frames / crows.length;
  assert.ok(share > 0.15 && share < 0.5, `busy ${(share * 100).toFixed(0)}% of the time`);
  assert.ok(idle / frames < 0.05, `nobody doing anything ${((idle / frames) * 100).toFixed(0)}% of the time`);

  let together = 0;
  crows.forEach((_, i) => {
    for (let j = 0; j < i; j++) {
      const [a, b] = [turns[i], turns[j]];
      const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
      const [ma, mb] = [mean(a), mean(b)];
      const cov = a.reduce((s, v, k) => s + (v - ma) * (b[k] - mb), 0);
      const alike = cov / Math.sqrt(a.reduce((s, v) => s + (v - ma) ** 2, 0) * b.reduce((s, v) => s + (v - mb) ** 2, 0));
      assert.ok(Math.abs(alike) < 0.35, `crows ${i} and ${j} turn their heads alike: ${alike.toFixed(2)}`);
      for (const s of started[i]) if (started[j].some((o) => o.name === s.name && Math.abs(o.at - s.at) < 1)) together++;
    }
  });
  assert.equal(together, 0, `${together} of ${started.flat().length} begun together with another crow`);
});

test('a caw is a bow every 0.7 s or so, the bill open on the way down', () => {
  const caws: number[] = [];
  let called = false;
  for (let seed = 1; seed < 40 && caws.length < 20; seed++) {
    let [open, last] = [false, 0];
    watch(crow(seed), 200, (c, t) => {
      if (c.doing !== 'call') return void (last = 0);
      called = true;
      if (c.pose.bill > 0.5 && !open) {
        if (last) caws.push(t - last);
        last = t;
        open = true;
      } else if (c.pose.bill < 0.2) open = false;
    });
  }
  assert.ok(called && caws.length >= 20);
  for (const s of caws) assert.ok(Math.abs(s - CAW.beat) < 0.1, `${s.toFixed(2)} s between caws`);
});

test('a frightened crow drops what it is doing, and does nothing at ease until well after it is back', () => {
  const alarmed = new Set(['shuffle', 'tall', 'hop', null]);
  for (let seed = 1; seed < 40; seed++) {
    const c = crow(seed);
    let since = Infinity;
    watch(c, 60, (_, t) => {
      if (since === Infinity && t > 5 && (c.doing === 'preen' || t > 40)) {
        startle(c, 8);
        since = t;
      }
      if (t > since + 0.2 && t < since + 12) assert.ok(alarmed.has(c.doing), `${c.doing} ${(t - since).toFixed(1)} s after a crash`);
    });
  }
});

test('on a wall its tail stays above the stones', () => {
  for (let seed = 1; seed < 12; seed++) {
    watch(crow(seed, true), 200, ({ pose: p, doing }) => {
      const rump = HIPS + p.rise + RUMP[0] * Math.cos(p.pitch) + RUMP[1] * Math.sin(p.pitch);
      const tip = rump - TAIL * Math.sin(p.pitch - p.tail);
      assert.ok(tip > 0, `tail ${tip.toFixed(3)} while ${doing}`);
    });
  }
});

test('the crows a crash has sent up do not come to rest in step either', () => {
  const crows = graveyard(3);
  const [step, begun] = [1 / 60, [] as { name: string; at: number; who: number }[]];
  const before = crows.map((): string | null => null);
  for (let t = 0; t < 60; t += step) {
    if (Math.abs(t - 20) < step / 2) for (const c of crows) startle(c, 7);
    crows.forEach((c, who) => {
      live(c, step);
      if (c.doing && c.doing !== before[who]) begun.push({ name: c.doing, at: t, who });
      before[who] = c.doing;
    });
  }
  const after = begun.filter((b) => b.at > 20.2);
  assert.ok(new Set(after.map((b) => b.who)).size === crows.length, 'every crow does something again');
  for (const a of after) assert.ok(!after.some((b) => b.who !== a.who && b.name === a.name && Math.abs(a.at - b.at) < 1), `two at ${a.name}`);
});

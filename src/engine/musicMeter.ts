import { journey } from './journey';
import { sound, SYNC_SECONDS } from './sound';

/**
 * In development, M shows what the world hears from its song: small bars in a corner (the latest kick,
 * snare (whatever throws the trees) and crash,
 * how far the trees swing, how open the fog's holes are, the loudness), and which world they are for.
 * Read from `journey.music`, after the gate.
 *
 * [ and ] move the reaction 5 ms later or earlier against the sound, to line it up with the drums by
 * eye on this machine's speakers. Put the number you settle on in SYNC_SECONDS (sound.ts).
 */
const NAMES = ['kick', 'snare', 'crash', 'sway', 'fog', 'energy'] as const;
const STROKES = { kick: 'puffs', snare: 'throws', crash: 'scares' } as const;
const valueOf = (name: (typeof NAMES)[number]) => {
  const m = journey.music;
  if (name === 'kick' || name === 'snare' || name === 'crash') {
    const last = name === 'kick' && m.lifts[0]?.age < (m.puffs[0]?.age ?? Infinity) ? m.lifts[0] : m[STROKES[name]][0];
    return last && last.age < 0.15 ? last.strength : 0;
  }
  if (name === 'sway') return Math.min(1, Math.abs(m.sway));
  return m[name];
};

export function installMusicMeter(): () => void {
  let box: HTMLDivElement | null = null;
  let frame = 0;
  const bars: HTMLDivElement[] = [];
  let label: HTMLDivElement;

  const draw = () => {
    const m = journey.music;
    NAMES.forEach((name, i) => (bars[i].style.width = `${Math.round(valueOf(name) * 100)}%`));
    const world = journey.stops[m.index]?.slug ?? 'none';
    const sync = Math.round((SYNC_SECONDS + sound.sync) * 1000);
    label.textContent = `music: ${world}  sync ${sync > 0 ? '+' : ''}${sync} ms ([ ])${m.quake ? `  quake ${m.quake.strength.toFixed(2)}` : ''}`;
    frame = requestAnimationFrame(draw);
  };

  const show = () => {
    box = document.createElement('div');
    box.style.cssText =
      'position:fixed;left:12px;bottom:12px;z-index:100;width:180px;padding:8px;font:11px/1.4 monospace;color:#eee;background:rgba(0,0,0,.6);pointer-events:none';
    label = document.createElement('div');
    box.append(label);
    for (const name of NAMES) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px';
      const text = document.createElement('span');
      text.style.width = '44px';
      text.textContent = name;
      const track = document.createElement('div');
      track.style.cssText = 'flex:1;height:6px;background:rgba(255,255,255,.15)';
      const bar = document.createElement('div');
      bar.style.cssText = 'height:100%;width:0;background:#eee';
      track.append(bar);
      row.append(text, track);
      box.append(row);
      bars.push(bar);
    }
    document.body.append(box);
    draw();
  };

  const hide = () => {
    cancelAnimationFrame(frame);
    box?.remove();
    box = null;
    bars.length = 0;
  };

  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      sound.sync += e.code === 'BracketRight' ? 0.005 : -0.005;
      const ms = Math.round((SYNC_SECONDS + sound.sync) * 1000);
      console.info(`[music] sync ${ms > 0 ? '+' : ''}${ms} ms: the world reacts ${ms >= 0 ? `${ms} ms earlier` : `${-ms} ms later`} than the browser says the sound is heard`);
      if (!box) show();
      return;
    }
    if (e.code !== 'KeyM') return;
    if (box) hide();
    else show();
  };
  addEventListener('keydown', down);
  return () => {
    removeEventListener('keydown', down);
    hide();
  };
}

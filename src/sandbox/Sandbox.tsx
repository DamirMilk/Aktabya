import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { installAtmosphere } from '../engine/atmosphere';
import { installFreeCamera } from '../engine/freeCamera';
import { journey } from '../engine/journey';
import { FRONT, SURGE, SILENT, SWAY, type Front, type Surge, type Sway } from '../engine/music';
import { sound } from '../engine/sound';
import { Stage } from '../engine/Stage';
import type { Stop, View } from '../engine/types';
import { describe, DIALS, DRUMS, FOG_DIALS, heardAt, LADDERS, SHORTEST, SITE, SITE_FOG, SITE_WATER, WATER_DIALS, type Dial, type Drum, type Note } from './notes';
import { Roll } from './Roll';
import { Thump } from './thump';

/**
 * A place to try how the world answers the drums, the trees above all (`npm run dev`, /sandbox.html). It runs the site's own
 * Stage, pines and music maths on one small world; only the notes come from the timeline here instead
 * of a song. Its dials change `SWAY` (engine/music.ts) while it runs; nothing here is published.
 */

const VIEWS: Record<string, View> = {
  Close: { position: [0, 5, 13], target: [0, 5.2, -12], fov: 50 },
  Wood: { position: [0, 9, 34], target: [0, 5.5, -40], fov: 50 },
  Water: { position: [250, 5.5, 45], target: [250, -1, -40], fov: 50 },
  Above: { position: [0, 30, 30], target: [0, 0, -34], fov: 50 },
};

// The light of Foggy Valley, with less fog, so every tree is seen well.
const stop: Stop = {
  slug: 'sandbox',
  title: 'Tree sandbox',
  type: 'single',
  date: '2026-01-01',
  ink: '#101715',
  atmosphere: {
    sky: { zenith: '#6d7d82', horizon: '#c3cbc8', falloff: 2.2 },
    sun: { direction: [0.35, 0.3, -1], color: '#fff1da', intensity: 1.1, disc: 0, glow: 0.4 },
    fog: { density: 0.007, height: 24, drift: 0.6 },
    grain: 0.04,
  },
  arrive: [VIEWS.Close],
  leave: [VIEWS.Close],
  react: { motion: 1, fog: 1 },
  scene: () => import('./Trees'),
  songs: [],
};
installAtmosphere();
const stops = [stop];
journey.reset(stops);
sound.init(stops);

interface Saved {
  notes: Note[];
  loop: number;
  sway: Sway;
  surge: Surge;
  front: Front;
  view: string;
  /** The drum new notes are for. */
  drum: Drum;
}
const KEY = 'aktabya-tree-sandbox';
const saved = (): Saved => {
  const fresh: Saved = { ...LADDERS.lengths, sway: SITE, surge: SITE_WATER, front: SITE_FOG, view: 'Close', drum: 'snare' };
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    // Notes from before the drums had their own parts moved the trees: snares.
    const notes = (old.notes ?? fresh.notes).map((n) => ({ ...n, drum: n.drum ?? 'snare' }));
    return { ...fresh, ...old, notes, sway: { ...fresh.sway, ...old.sway }, surge: { ...fresh.surge, ...old.surge }, front: { ...fresh.front, ...old.front } };
  } catch {
    return fresh;
  }
};

const same = <T extends object>(a: T, b: T) => (Object.keys(b) as (keyof T)[]).every((key) => Math.abs(Number(a[key]) - Number(b[key])) < 1e-6);

/** One drum's sliders, and the way back to the site's own numbers. */
function Dials<T extends { [K in keyof T]: number }>({ name, dials, value, site, onChange, children }: { name: string; dials: Dial<T>[]; value: T; site: T; onChange: (value: T) => void; children: ReactNode }) {
  return (
    <>
      <div className="dials">
        {dials.map((d) => (
          <label key={String(d.key)} title={d.help}>
            <span>
              {d.name} <output>{d.show(value[d.key])}</output>
            </span>
            <input type="range" min={d.min} max={d.max} step={d.step} value={value[d.key]} onChange={(e) => onChange({ ...value, [d.key]: Number(e.target.value) })} />
          </label>
        ))}
      </div>
      <div className="row">
        <strong>{name}</strong>
        <button aria-pressed={same(value, site)} onClick={() => onChange(site)}>
          Saved settings
        </button>
        {children}
      </div>
    </>
  );
}

export function Sandbox() {
  const [state, setState] = useState(saved);
  const { notes, loop, sway, surge, front, view, drum } = state;
  const change = (part: Partial<Saved>) => setState((s) => ({ ...s, ...part }));
  const [playing, setPlaying] = useState(true);
  const [heard, setHeard] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const head = useRef<HTMLDivElement>(null);
  const clock = useRef(0);
  const live = useRef({ notes, loop, playing });
  live.current = { notes, loop, playing };
  const thump = useRef<Thump | null>(null);

  // Before the pictures of this render: the dials are the engine's own object.
  Object.assign(SWAY, sway);
  Object.assign(SURGE, surge);
  Object.assign(FRONT, front);

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state]);

  useEffect(() => {
    journey.begin();
    journey.enter();
    const removeCamera = installFreeCamera();
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const { notes, loop, playing } = live.current;
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      if (playing) {
        thump.current?.play(notes, loop, clock.current, dt);
        clock.current += dt;
      }
      journey.musicOverride = notes.length ? heardAt(notes, loop, clock.current) : SILENT;
      if (head.current) head.current.style.left = `${((clock.current % loop) / loop) * 100}%`;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      removeCamera();
      journey.musicOverride = null;
      Object.assign(SWAY, SITE);
      Object.assign(SURGE, SITE_WATER);
      Object.assign(FRONT, SITE_FOG);
    };
  }, []);

  useEffect(() => {
    journey.shots[0] = [0, 1].map((at) => ({ ...VIEWS[view], at }));
  }, [view]);

  const restart = () => void (clock.current = 0);
  const switchSound = () => {
    if (!thump.current) thump.current = new Thump();
    thump.current.on = !heard;
    setHeard(!heard);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, button, select') || e.ctrlKey || e.metaKey) return;
      if (e.key === ' ') setPlaying((p) => !p);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) setState((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== selected) }));
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [selected]);

  const order = [...notes].sort((a, b) => a.start - b.start);
  const note = notes.find((n) => n.id === selected);
  const picked = note?.drum ?? drum;
  const edit = (part: Partial<Note>) => note && change({ notes: notes.map((n) => (n === note ? { ...n, ...part } : n)) });
  const ladder = (name: keyof typeof LADDERS) => {
    const { loop, notes } = LADDERS[name];
    // The first two are for whichever drum is picked.
    change({ loop, notes: name === 'drums' ? notes : notes.map((n) => ({ ...n, drum: picked })) });
    setSelected(null);
    restart();
  };
  const copy = async () => {
    await navigator.clipboard.writeText(describe(notes, loop, sway, surge, front));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const copyButton = <button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy notes and settings'}</button>;

  return (
    <div className="sandbox">
      <div className="stage" aria-hidden="true">
        <Canvas flat dpr={[1, 1.75]} gl={{ antialias: false, powerPreference: 'high-performance' }}>
          <Stage stops={stops} />
        </Canvas>
      </div>

      <section className="panel">
        {journey.reducedMotion && <p className="warning">Your system asks for reduced motion, so the trees stand still. Turn that off to use this page.</p>}
        <div className="row">
          <button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <button onClick={restart}>From the start</button>
          <button aria-pressed={heard} onClick={switchSound}>
            {heard ? 'Sound on' : 'Sound off'}
          </button>
          <label>
            Loop{' '}
            <select
              value={loop}
              onChange={(e) => {
                const loop = Number(e.target.value);
                change({ loop, notes: notes.filter((n) => n.start < loop) });
                restart();
              }}
            >
              {[2, 4, 8, 12].map((s) => (
                <option key={s} value={s}>
                  {s} s
                </option>
              ))}
            </select>
          </label>
          <span className="gap" />
          <button onClick={() => ladder('lengths')}>{DRUMS[picked].name}, 6 lengths</button>
          <button onClick={() => ladder('velocities')}>{DRUMS[picked].name}, 6 velocities</button>
          <button onClick={() => ladder('drums')}>All four drums</button>
          <button
            onClick={() => {
              change({ notes: [] });
              setSelected(null);
            }}
          >
            Clear
          </button>
          <span className="gap" />
          {Object.keys(VIEWS).map((v) => (
            <button key={v} aria-pressed={v === view} onClick={() => change({ view: v })}>
              {v}
            </button>
          ))}
        </div>

        <Roll notes={notes} loop={loop} drum={drum} selected={selected} onNotes={(notes) => change({ notes })} onSelect={setSelected} playhead={head} settings={JSON.stringify(sway)} />

        <div className="row">
          <span>{note ? 'This note is a' : 'Draw a'}</span>
          {(Object.keys(DRUMS) as Drum[]).map((d) => (
            <button
              key={d}
              data-drum={d}
              aria-pressed={d === picked}
              title={`MIDI note ${DRUMS[d].note}`}
              onClick={() => setState((s) => ({ ...s, drum: d, view: d === 'ride' ? 'Water' : s.view === 'Water' ? 'Close' : s.view, notes: s.notes.map((n) => (n.id === selected ? { ...n, drum: d } : n)) }))}
            >
              {DRUMS[d].name}: {DRUMS[d].moves}
            </button>
          ))}
          <span className="gap" />
          {note ? (
            <>
              <strong>Note {order.indexOf(note) + 1}</strong>
              <label>
                Velocity{' '}
                <input type="number" min={1} max={127} value={note.velocity} onChange={(e) => edit({ velocity: Math.min(127, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} />
              </label>
              <label>
                Length{' '}
                <input type="number" min={SHORTEST * 1000} step={10} value={Math.round(note.length * 1000)} onChange={(e) => edit({ length: Math.max(SHORTEST, Number(e.target.value) / 1000) })} /> ms
              </label>
              <button
                onClick={() => {
                  change({ notes: notes.filter((n) => n !== note) });
                  setSelected(null);
                }}
              >
                Delete
              </button>
            </>
          ) : (
            <span className="hint">Right for length, up for velocity. Drag to move, the right edge to stretch, right click to delete.</span>
          )}
        </div>

        {picked === 'kick' && (
          <Dials name="Fog" dials={FOG_DIALS} value={front} site={SITE_FOG} onChange={(front) => change({ front })}>
            {copyButton}
          </Dials>
        )}
        {picked === 'snare' && (
          <Dials name="Trees" dials={DIALS} value={sway} site={SITE} onChange={(sway) => change({ sway })}>
            {copyButton}
          </Dials>
        )}
        {picked === 'ride' && (
          <Dials name="Water" dials={WATER_DIALS} value={surge} site={SITE_WATER} onChange={(surge) => change({ surge })}>
            {copyButton}
          </Dials>
        )}
        {picked === 'crash' && <div className="row">{copyButton}</div>}
      </section>
    </div>
  );
}

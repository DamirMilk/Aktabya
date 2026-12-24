import { useMemo, useRef, type PointerEvent as Press } from 'react';
import { swayAt, treeOf, type Tree } from '../engine/music';
import { envelopeOf, roundsBefore, DRUMS, SHORTEST, SOME, type Drum, type Note } from './notes';

interface Props {
  notes: Note[];
  loop: number;
  /** What a new note is for. */
  drum: Drum;
  selected: number | null;
  onNotes: (notes: Note[]) => void;
  onSelect: (id: number | null) => void;
  /** Moved every frame from outside. */
  playhead: React.Ref<HTMLDivElement>;
  /** Changes when the trees' settings do, so the curve is drawn again. */
  settings: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const POINTS = 600;

/**
 * The timeline: a note's width is its length, its height its velocity. Draw on empty ground, drag a
 * note to move it and change its velocity, drag its right edge for its length, right click deletes it.
 * The strong line behind is what the average tree does, the thin ones five others: above the middle
 * thrown out, below it swinging back.
 */
export function Roll({ notes, loop, drum, selected, onNotes, onSelect, playhead, settings }: Props) {
  const box = useRef<HTMLDivElement>(null!);
  const drag = useRef<{ kind: 'draw' | 'move' | 'length'; note: Note; x: number; y: number } | null>(null);

  const order = [...notes].sort((a, b) => a.start - b.start);
  const at = (e: Press) => {
    const r = box.current.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1) * loop, y: clamp(1 - (e.clientY - r.top) / r.height, 0, 1) * 127 };
  };
  const velocityOf = (y: number) => Math.round(clamp(y, 1, 127));
  const put = (note: Note) => onNotes(notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note]);

  const down = (e: Press) => {
    if (e.button !== 0) return;
    const p = at(e);
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-note]');
    const hit = el && order.find((n) => n.id === Number(el.dataset.note));
    box.current.setPointerCapture(e.pointerId);
    if (hit) {
      drag.current = { kind: (e.target as HTMLElement).dataset.edge ? 'length' : 'move', note: hit, ...p };
      onSelect(hit.id);
      return;
    }
    const note: Note = { id: Math.max(0, ...notes.map((n) => n.id)) + 1, drum, start: Math.min(p.x, loop - SHORTEST), length: 0.06, velocity: velocityOf(p.y) };
    drag.current = { kind: 'draw', note, ...p };
    put(note);
    onSelect(note.id);
  };
  const move = (e: Press) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    const { note } = d;
    if (d.kind === 'move')
      put({ ...note, start: clamp(note.start + p.x - d.x, 0, loop - SHORTEST), velocity: velocityOf(note.velocity + p.y - d.y) });
    else if (d.kind === 'length') put({ ...note, length: Math.max(SHORTEST, note.length + p.x - d.x) });
    else put({ ...note, length: Math.max(0.06, p.x - note.start), velocity: velocityOf(p.y) });
  };
  const up = () => void (drag.current = null);

  const curves = useMemo(() => {
    const before = roundsBefore(notes, loop);
    const e = envelopeOf(notes, loop, before + 1);
    const line = (tree?: Tree) =>
      Array.from({ length: POINTS + 1 }, (_, i) => `${i},${(50 - 46 * clamp(swayAt(e, (before + i / POINTS) * loop, tree), -1, 1)).toFixed(1)}`).join(' ');
    return [...SOME.map(([height, a, b]) => line(treeOf(height, a, b))), line()];
  }, [notes, loop, settings]);

  const seconds = Array.from({ length: Math.floor(loop) + 1 }, (_, s) => s);
  return (
    <div className="roll">
      <div
        className="roll-box"
        ref={box}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => {
          e.preventDefault();
          const el = (e.target as HTMLElement).closest<HTMLElement>('[data-note]');
          if (el) onNotes(notes.filter((n) => n.id !== Number(el.dataset.note)));
        }}
      >
        {seconds.map((s) => (
          <i key={s} className="roll-second" style={{ left: `${(s / loop) * 100}%` }}>
            {s < loop && `${s} s`}
          </i>
        ))}
        <svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2={POINTS} y1="50" y2="50" />
          {curves.map((points, i) => (
            <polyline key={i} points={points} opacity={i < curves.length - 1 ? 0.4 : 1} />
          ))}
        </svg>
        {order.map((n, i) => (
          <div
            key={n.id}
            data-note={n.id}
            data-drum={n.drum}
            className="note"
            data-selected={n.id === selected}
            style={{ left: `${(n.start / loop) * 100}%`, width: `${(n.length / loop) * 100}%`, height: `${(n.velocity / 127) * 100}%` }}
          >
            <b>
              {i + 1} {DRUMS[n.drum].name[0]}
            </b>
            <span data-edge="1" />
          </div>
        ))}
        <div className="roll-head" ref={playhead} />
      </div>
    </div>
  );
}

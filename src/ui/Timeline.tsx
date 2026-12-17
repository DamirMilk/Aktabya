import { useEffect, useRef } from 'react';
import { journey } from '../engine/journey';
import type { Stop } from '../engine/types';

/**
 * The discography as a playback bar: every world is a mark with its title, every song a tick, and
 * the stretch from one tick to the next is as wide as that song is long. The playhead goes through a
 * song in step with its time, and otherwise follows the camera.
 */
export function Timeline({ stops, active, song, visible }: { stops: Stop[]; active: number; song: number | null; visible: boolean }) {
  const head = useRef<HTMLDivElement>(null!);

  useEffect(() => {
    let id = 0;
    const tick = () => {
      head.current.style.transform = `scaleX(${journey.bar(journey.playhead)})`;
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);

  const songCount = stops.reduce((n, s) => n + s.songs.length, 0);
  if (stops.length < 2 && songCount < 2) return <div ref={head} hidden />;

  // Songs as wide as they are long; the playhead goes through each in step with its time.
  const at = (i: number, j: number | null = null) => (i < stops.length ? journey.bar(journey.centreOf(i, j)) * 100 : 100);

  return (
    <nav className="timeline" aria-label="Releases" data-visible={visible} data-crowded={stops.length > 7} inert={!visible}>
      <div className="bar">
        <div className="played" ref={head} />
      </div>
      {stops.map((s, i) => (
        <a
          key={s.slug}
          className="world"
          href={`#${s.slug}`}
          aria-current={i === active ? 'true' : undefined}
          data-last={i === stops.length - 1 || undefined}
          style={{ left: `${at(i)}%`, width: `${at(i + 1) - at(i)}%` }}
          onClick={(e) => {
            e.preventDefault();
            // Picking an album takes you to its first song; an album without songs to its title.
            journey.goTo(i, s.songs.length ? 0 : null);
          }}
        >
          <span>{s.title}</span>
        </a>
      ))}
      {stops.flatMap((s, i) =>
        s.songs.map((t, j) => (
          <a
            key={`${s.slug}/${t.slug}`}
            className="song"
            href={`#${s.slug}/${t.slug}`}
            aria-current={i === active && j === song ? 'true' : undefined}
            style={{ left: `${at(i, j)}%` }}
            onClick={(e) => {
              e.preventDefault();
              journey.goTo(i, j);
            }}
          >
            <span>{t.title}</span>
          </a>
        )),
      )}
    </nav>
  );
}

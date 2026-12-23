import { useEffect, useRef } from 'react';
import { journey } from '../engine/journey';
import { sound } from '../engine/sound';
import type { Stop } from '../engine/types';

/** Play song `j` of world `i` from `share` of its length, the camera where it would be then. */
const seekSong = (i: number, j: number, share: number) => {
  journey.seekSong(i, j);
  sound.seek(i, j, share, journey.moves);
};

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
  // One song is enough to seek in. Only a lone world without songs has nothing to show.
  if (stops.length < 2 && songCount === 0) return <div ref={head} hidden />;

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
            // From the keyboard (no pointer position): the album's first song, or its title if it has none.
            if (e.detail === 0) {
              if (s.songs.length) seekSong(i, 0, 0);
              else journey.goTo(i);
              return;
            }
            // A click is a seek, as in a video: that song, at that moment, the camera where it would be.
            const box = e.currentTarget.parentElement!.getBoundingClientRect();
            const sought = journey.seek((e.clientX - box.left) / box.width);
            if (sought) sound.seek(sought.index, sought.song, sought.share, journey.moves);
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
              // A song's tick: that song from its start.
              seekSong(i, j, 0);
            }}
          >
            <span>{t.title}</span>
          </a>
        )),
      )}
    </nav>
  );
}

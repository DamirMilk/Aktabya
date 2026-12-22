import type { CSSProperties, ReactNode } from 'react';
import { Color } from 'three';
import { journey } from '../engine/journey';
import { isOut } from '../engine/releases';
import type { ReleaseLink, SongStop, Stop } from '../engine/types';
import { Lettering } from './Lettering';

export const TYPES = { single: 'Single', ep: 'EP', lp: 'Album' } as const;

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const when = (date: string) => `${isOut(date) ? 'Released' : 'Out'} ${formatDate(date)}`;

/** A soft patch behind the text in the place's own sky: the dark end under light ink, the bright end under dark ink. */
export function scrimOf(ink: string, sky: { zenith: string; horizon: string }): string {
  const luminance = (hex: string) => {
    const c = new Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  const [dark, bright] = [sky.zenith, sky.horizon].sort((a, b) => luminance(a) - luminance(b));
  return luminance(ink) > 0.3 ? dark : bright;
}

interface CardProps {
  stop: Stop;
  size?: 'album' | 'song';
  /** A song's own ink and sky, where it has them. */
  song?: SongStop;
  visible: boolean;
  facts: string[];
  title: string;
  tagline?: string;
  links?: ReleaseLink[];
  /** Shown above the links: the album's play button. */
  action?: ReactNode;
  children?: ReactNode;
}

function Card({ stop, size, song, visible, facts, title, tagline, links, action, children }: CardProps) {
  const scrim = scrimOf(song?.ink ?? stop.ink, { ...stop.atmosphere.sky, ...song?.atmosphere?.sky });
  return (
    <div className="release" data-align={stop.align ?? 'left'} data-visible={visible} inert={!visible} style={{ '--scrim': scrim } as CSSProperties}>
      <p className="facts">
        {facts.map((f) => (
          <span key={f}>{f}</span>
        ))}
      </p>
      <Lettering as="h2" text={title} visible={visible} size={size} lettering={stop.lettering} />
      {tagline && <p className="tagline">{tagline}</p>}
      {action}

      {!!links?.length && (
        <ul className="links">
          {links.map((l) => (
            <li key={l.label}>
              {l.href ? (
                <a className="button" href={l.href} target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              ) : (
                <span className="button" aria-disabled="true" title="Link not added yet">
                  {l.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

/** The world's own text, shown when you arrive: what the record is, and the songs in it so far. */
export function AlbumText({ stop, index, visible, onPlay }: { stop: Stop; index: number; visible: boolean; onPlay: (index: number) => void }) {
  return (
    <Card
      stop={stop}
      visible={visible}
      facts={[TYPES[stop.type], when(stop.date)]}
      title={stop.title}
      tagline={stop.tagline}
      links={stop.links}
      action={
        stop.songs.length > 0 && (
          <button className="button play" onClick={() => onPlay(index)}>
            Play {stop.songs.length > 1 ? (stop.type === 'lp' ? 'album' : stop.type.toUpperCase()) : 'single'}
          </button>
        )
      }
    >
      {stop.songs.length > 1 && (
        <details className="tracks">
          <summary>{stop.songs.length} songs</summary>
          <ol>
            {stop.songs.map((s, j) => (
              <li key={s.slug} value={s.number}>
                <a
                  href={`#${stop.slug}/${s.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    journey.goTo(index, j);
                  }}
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </details>
      )}
    </Card>
  );
}

/** Shown while the camera stands at a song. The album's name is in the header, so the song only says which track it is. */
export function SongText({ stop, song, visible }: { stop: Stop; song: SongStop; visible: boolean }) {
  const facts = stop.songs.length > 1 ? [`Track ${song.number}`, when(song.date)] : [when(song.date)];
  return <Card stop={stop} size="song" song={song} visible={visible} facts={facts} title={song.title} tagline={song.tagline} links={song.links} />;
}

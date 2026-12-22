import { useEffect, useState, type CSSProperties } from 'react';
import releaseModels from 'virtual:release-models';
import { hintModels } from '../engine/modelFiles';
import type { Band, Stop } from '../engine/types';
import { coverOf } from './covers';
import { anybody, Lettering } from './Lettering';
import { scrimOf, TYPES, when } from './ReleaseText';

/** The band's sign, a glyph of its own in the Aktabya font (tools/font). */
const KOLOVRAT = '\uE000';

interface Props {
  band: Band;
  stops: Stop[];
  soundOn: boolean;
  onSound: (on: boolean) => void;
  /** A release's slug, or null for everything. */
  onChoose: (slug: string | null) => void;
}

/**
 * First screen: every release as a cover, and Play all, the whole band from one end to the other.
 * Behind it the first world of Play all is already being built, blurred. Pointing at a cover starts
 * fetching that release's models, so it is ready sooner when clicked.
 */
export function Start({ band, stops, soundOn, onSound, onChoose }: Props) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const hint = (slug: string) => hintModels(releaseModels[slug] ?? []);

  return (
    <div className="start">
      <div className="start-inner">
        <Lettering as="h1" text={band.name} visible={shown} size="band" />
        <p>{band.intro}</p>
        <div className="start-actions">
          <button className="button" onClick={() => onChoose(null)}>
            Play all
          </button>
          <button className="text-button" aria-pressed={soundOn} onClick={() => onSound(!soundOn)}>
            {soundOn ? 'Sound on' : 'Sound off'}
          </button>
        </div>
        <ul className="covers" aria-label="Releases" style={{ '--count': stops.length } as CSSProperties}>
          {stops.map((s) => (
            <li key={s.slug}>
              <button
                className="cover"
                aria-label={`${s.title}, ${TYPES[s.type]}`}
                onClick={() => onChoose(s.slug)}
                onPointerEnter={() => hint(s.slug)}
                onFocus={() => hint(s.slug)}
              >
                <Cover stop={s} />
                <span className="cover-facts">
                  {TYPES[s.type]} · {when(s.date)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The release's picture with the band's kolovrat at the top and the title, small, at the bottom, in the
 * release's own lettering and ink, over a soft band of its sky so they read on any picture. The band's
 * own artwork (cover.jpg) is shown as it is: it carries its own.
 */
function Cover({ stop }: { stop: Stop }) {
  const art = coverOf(stop.slug);
  const { sky } = stop.atmosphere;
  const style = {
    '--zenith': sky.zenith,
    '--horizon': sky.horizon,
    '--cover-ink': stop.ink,
    '--cover-scrim': scrimOf(stop.ink, sky),
  } as CSSProperties;
  return (
    <span className="cover-art" data-artwork={art?.artwork ?? false} style={style} aria-hidden="true">
      {art && <img src={art.src} alt="" loading="lazy" decoding="async" />}
      {!art?.artwork && (
        <>
          <span className="cover-sign">{KOLOVRAT}</span>
          <span className="cover-name" style={anybody(stop.lettering)}>
            {stop.title}
          </span>
        </>
      )}
    </span>
  );
}

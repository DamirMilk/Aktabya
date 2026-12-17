import { useEffect, useState, type CSSProperties } from 'react';
import releaseModels from 'virtual:release-models';
import { hintModels } from '../engine/modelFiles';
import type { Band, Stop } from '../engine/types';
import { coverOf } from './covers';
import { Lettering } from './Lettering';
import { scrimOf, TYPES, when } from './ReleaseText';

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
        <Lettering as="h1" text={band.name} visible={shown} width={110} weight={800} />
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
                <Cover stop={s} band={band.name} />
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
 * The release's picture with the band's name at the top and the title at the bottom, in the release's
 * own lettering and ink, over a soft band of its sky so they read on any picture. The band's own
 * artwork (cover.jpg) is shown as it is: it carries its own.
 */
function Cover({ stop, band }: { stop: Stop; band: string }) {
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
          <span className="cover-band">{band}</span>
          <span className="cover-name" style={{ fontStretch: `${stop.lettering?.width ?? 100}%`, fontWeight: stop.lettering?.weight ?? 700 }}>
            {stop.title}
          </span>
        </>
      )}
    </span>
  );
}

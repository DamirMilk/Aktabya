import { useEffect, useState, type CSSProperties } from 'react';
import releaseModels from 'virtual:release-models';
import { hintModels } from '../engine/modelFiles';
import type { Band, Stop } from '../engine/types';
import { coverOf } from './covers';
import { Lettering } from './Lettering';
import { TYPES, when } from './ReleaseText';

interface Props {
  band: Band;
  stops: Stop[];
  soundOn: boolean;
  onSound: (on: boolean) => void;
  /** A release's slug, or null for everything. */
  onChoose: (slug: string | null) => void;
}

/**
 * First screen: every release as a cover, and Everything, the whole band from one end to the other.
 * Behind it the first world of Everything is already being built, blurred. Pointing at a cover starts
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
            Everything
          </button>
          <button className="text-button" aria-pressed={soundOn} onClick={() => onSound(!soundOn)}>
            {soundOn ? 'Sound on' : 'Sound off'}
          </button>
        </div>
        <ul className="covers" aria-label="Releases" style={{ '--count': stops.length } as CSSProperties}>
          {stops.map((s) => (
            <li key={s.slug}>
              <button className="cover" onClick={() => onChoose(s.slug)} onPointerEnter={() => hint(s.slug)} onFocus={() => hint(s.slug)}>
                <Cover stop={s} />
                <span className="cover-title">{s.title}</span>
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

function Cover({ stop }: { stop: Stop }) {
  const src = coverOf(stop.slug);
  if (src) return <img className="cover-art" src={src} alt="" loading="lazy" decoding="async" />;
  const { zenith, horizon } = stop.atmosphere.sky;
  return (
    <span className="cover-art" style={{ '--zenith': zenith, '--horizon': horizon, color: stop.ink } as CSSProperties}>
      <span>{stop.title}</span>
    </span>
  );
}

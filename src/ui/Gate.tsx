import { useEffect, useState } from 'react';
import { journey } from '../engine/journey';
import type { Band } from '../engine/types';
import { Lettering } from './Lettering';

const SCROLL_KEYS = ['ArrowDown', 'PageDown', 'End'];

/** First screen. Asks about sound, because browsers only allow it after a click. Scrolling also gets you in. */
export function Gate({ band, onEnter }: { band: Band; onEnter: (sound: boolean) => void }) {
  const [shown, setShown] = useState(false);
  const enter = (withSound: boolean) => {
    onEnter(withSound);
    journey.enter();
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => SCROLL_KEYS.includes(e.key) && journey.enter();
    const onScroll = () => journey.enter();
    addEventListener('wheel', onScroll, { passive: true });
    addEventListener('touchmove', onScroll, { passive: true });
    addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener('wheel', onScroll);
      removeEventListener('touchmove', onScroll);
      removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="gate">
      <Lettering as="h1" text={band.name} visible={shown} width={110} weight={800} />
      <p>{band.intro}</p>
      <div className="gate-actions">
        <button className="button" onClick={() => enter(true)}>
          Enter with sound
        </button>
        <button className="text-button" onClick={() => enter(false)}>
          Enter without sound
        </button>
      </div>
    </div>
  );
}

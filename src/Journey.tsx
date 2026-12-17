import { Component, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { installAtmosphere } from './engine/atmosphere';
import { journey, useJourney } from './engine/journey';
import { sound } from './engine/sound';
import { Stage } from './engine/Stage';
import type { Band, Stop } from './engine/types';
import { Gate } from './ui/Gate';
import { Header } from './ui/Header';
import { AlbumText, SongText } from './ui/ReleaseText';
import { Timeline } from './ui/Timeline';

installAtmosphere();

const hasWebGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
})();

/** Without 3D the page still works: texts and links over a gradient in the release's colours. */
function PlainStage() {
  useEffect(() => {
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      journey.update(Math.min((now - last) / 1000, 0.1));
      sound.update(journey);
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return null;
}

class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch(error: unknown) {
    console.error('[stage] 3D stopped, showing the plain version.', error);
  }
  render() {
    return this.state.failed ? <PlainStage /> : this.props.children;
  }
}

/** The whole site: scroll through every release, each with its own world. */
export function Journey({ band, stops }: { band: Band; stops: Stop[] }) {
  useState(() => {
    journey.init(stops);
    sound.init(stops);
  });
  const { active, settled, entered, album, song } = useJourney();
  const [soundOn, setSoundOn] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const stop = stops[active];

  const switchSound = (on: boolean) => {
    sound.setEnabled(on);
    setSoundOn(on);
  };

  const switchRepeat = (on: boolean) => {
    journey.repeat = on;
    setRepeat(on);
  };

  // A link such as /#foggy-valley opens on that world, /#foggy-valley/first-light on that song in it.
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    const follow = (instant: boolean) => {
      const [world, track] = decodeURIComponent(location.hash.slice(1)).split('/');
      const index = stops.findIndex((s) => s.slug === world);
      if (index < 0) return;
      const at = stops[index].songs.findIndex((s) => s.slug === track);
      journey.goTo(index, at >= 0 ? at : null, instant);
    };
    follow(true);
    const onHash = () => follow(false);
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [stops]);

  // Keep the address bar on the album or song in view, so copying it shares the right one.
  useEffect(() => {
    if (!entered || !settled || (!album && song === null)) return;
    const current = song === null ? null : stop.songs[song];
    const hash = current ? `#${stop.slug}/${current.slug}` : active === 0 ? '' : `#${stop.slug}`;
    history.replaceState(null, '', hash || location.pathname + location.search);
    document.title = `${current ? `${current.title} | ` : ''}${stop.title} | ${band.name}`;
  }, [entered, settled, album, song, active, stop, band]);

  // Scrolling by hand takes the lead back from a song that is moving the camera.
  useEffect(() => {
    const onScroll = () => journey.scrolled();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      journey.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      journey.pointer.y = 1 - (e.clientY / innerHeight) * 2;
    };
    addEventListener('pointermove', onMove);
    return () => removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let remove = () => {};
    let cancelled = false;
    void import('./engine/freeCamera').then((m) => {
      if (!cancelled) remove = m.installFreeCamera();
    });
    return () => {
      cancelled = true;
      remove();
    };
  }, []);

  const { sky } = stop.atmosphere;
  const ink = (song !== null && stop.songs[song]?.ink) || stop.ink;
  return (
    <div className="journey" style={{ '--ink': ink, '--zenith': sky.zenith, '--horizon': sky.horizon } as CSSProperties}>
      <div className="stage" aria-hidden="true">
        {hasWebGL ? (
          <StageBoundary>
            <Canvas flat dpr={[1, 1.75]} gl={{ antialias: false, powerPreference: 'high-performance' }}>
              <Stage stops={stops} />
            </Canvas>
          </StageBoundary>
        ) : (
          <PlainStage />
        )}
      </div>

      <Header band={band} visible={entered} soundOn={soundOn} onSound={switchSound} repeat={repeat} onRepeat={switchRepeat} />

      <main>
        {stops.map((s, i) => {
          const here = entered && settled && i === active;
          return (
            <section key={s.slug} id={s.slug} aria-label={s.title} style={{ height: `${journey.layouts[i].length * 100}svh` }}>
              <div className="cards">
                <AlbumText stop={s} index={i} visible={here && album} />
                {s.songs.map((t, j) => (
                  <SongText key={t.slug} stop={s} song={t} visible={here && song === j} />
                ))}
              </div>
            </section>
          );
        })}
      </main>

      <Timeline stops={stops} active={active} song={song} visible={entered} />
      {!entered && <Gate band={band} onEnter={switchSound} />}
    </div>
  );
}

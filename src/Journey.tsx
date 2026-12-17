import { Component, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Color } from 'three';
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
  const { active, settled, entered, album, song, paused } = useJourney();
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

  // Playing means sound: that is what a visitor who presses play expects.
  const playAlbum = (index: number) => {
    if (!soundOn) switchSound(true);
    journey.playAlbum(index);
  };
  const playing = !paused && (song !== null || (!settled && !album));
  const playOrPause = () => {
    if (playing) journey.paused = true;
    else if (song === null) playAlbum(active);
    else {
      if (!soundOn) switchSound(true);
      journey.paused = false;
    }
  };

  // Space plays and pauses, the arrows step to the previous or next album or song.
  useEffect(() => {
    if (!entered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest('a, button, summary, input, textarea, select')) return;
      if (e.key === ' ') playOrPause();
      else if (e.key === 'ArrowRight') journey.step(1);
      else if (e.key === 'ArrowLeft') journey.step(-1);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  // Dragging with the mouse turns the camera's head; let go and it drifts back. Touch scrolls instead.
  useEffect(() => {
    const look = journey.look;
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !journey.snapshot().entered) return;
      if (document.documentElement.classList.contains('free-camera')) return;
      // Text stays selectable, controls stay clickable.
      if ((e.target as HTMLElement).closest('a, button, summary, details, input, p, h1, h2, li, .header, .timeline')) return;
      e.preventDefault();
      last = { x: e.clientX, y: e.clientY };
      look.held = true;
      document.documentElement.classList.add('looking');
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      look.yaw = Math.max(-1.2, Math.min(1.2, look.yaw - (e.clientX - last.x) * 0.0035));
      look.pitch = Math.max(-0.6, Math.min(0.6, look.pitch - (e.clientY - last.y) * 0.003));
      last = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      if (!last) return;
      last = null;
      look.held = false;
      document.documentElement.classList.remove('looking');
    };
    addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, []);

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
  const inkColor = new Color(ink);
  // Text on a button filled with the ink: dark on light ink, light on dark.
  const onInk = 0.2126 * inkColor.r + 0.7152 * inkColor.g + 0.0722 * inkColor.b > 0.35 ? '#141816' : '#f1efea';
  return (
    <div className="journey" style={{ '--ink': ink, '--on-ink': onInk, '--zenith': sky.zenith, '--horizon': sky.horizon } as CSSProperties}>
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

      <Header band={band} visible={entered} soundOn={soundOn} onSound={switchSound} repeat={repeat} onRepeat={switchRepeat} playing={playing} onPlay={playOrPause} />

      <main>
        {stops.map((s, i) => {
          const here = entered && settled && i === active;
          return (
            <section key={s.slug} id={s.slug} aria-label={s.title} style={{ height: `${journey.layouts[i].length * 100}svh` }}>
              <div className="cards">
                <AlbumText stop={s} index={i} visible={here && album} onPlay={playAlbum} />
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

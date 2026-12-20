import { Component, useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Color } from 'three';
import { installAtmosphere } from './engine/atmosphere';
import { journey, snapshotMode, useJourney } from './engine/journey';
import { sound } from './engine/sound';
import { Stage } from './engine/Stage';
import { warming } from './engine/warm';
import { isBuilding } from './kit/buildQueue';
import type { Band, Stop } from './engine/types';
import { End } from './ui/End';
import { Header } from './ui/Header';
import { AlbumText, SongText } from './ui/ReleaseText';
import { Start } from './ui/Start';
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

/** `?snapshot`: only the world, for `npm run snapshots`. */
const snapshot = snapshotMode;

/** The world a link like /#foggy-valley/arrival names, if any. */
const linkedWorld = (stops: Stop[]) => {
  const [world, track] = decodeURIComponent(location.hash.slice(1)).split('/');
  const index = stops.findIndex((s) => s.slug === world);
  return index < 0 ? null : { index, song: stops[index].songs.findIndex((s) => s.slug === track) };
};

/**
 * The whole site. It opens on the start page (covers, and Play all); behind it Play all is
 * already loaded and blurred. A cover shows that release on its own; Play all plays all of them in a row.
 * A link to an album or song skips the start page and goes straight there, in Play all.
 */
export function Journey({ band, stops: all }: { band: Band; stops: Stop[] }) {
  /** The release shown on its own, or null for everything. */
  // A snapshot needs its own world only: no neighbours loading alongside.
  const [only, setOnly] = useState<string | null>(() => (snapshot ? (all[linkedWorld(all)?.index ?? -1]?.slug ?? null) : null));
  const stops = useMemo(() => (only ? all.filter((s) => s.slug === only) : all), [all, only]);
  // Before rendering: the sections below take their height from the journey's layouts.
  if (journey.stops !== stops) {
    journey.reset(stops);
    sound.init(stops);
  }
  const { active, settled, entered, album, song, paused, end } = useJourney();
  const [soundOn, setSoundOn] = useState(false);
  /** What the start page's sound switch says: entering turns sound on or off to match. */
  const [wantSound, setWantSound] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const [background, setBackground] = useState(sound.background);
  // For a render the published `active` can still belong to the list before.
  const stop = stops[active] ?? stops[0];

  const switchSound = (on: boolean) => {
    sound.setEnabled(on);
    setSoundOn(on);
  };

  const switchBackground = (on: boolean) => {
    sound.setBackground(on);
    setBackground(on);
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

  // A new list (one release, or all): start at its beginning, or where a link such as /#foggy-valley
  // (that world) or /#foggy-valley/arrival (that song in it) points.
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    journey.begin();
    const follow = (instant: boolean) => {
      const linked = linkedWorld(stops);
      if (linked) journey.goTo(linked.index, linked.song >= 0 ? linked.song : null, instant);
    };
    follow(true);
    const onHash = () => follow(false);
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [stops]);

  // A link into the site, and a snapshot, skip the start page. Sound stays off: nobody clicked yet.
  useLayoutEffect(() => {
    if (snapshot) {
      document.documentElement.classList.add('snapshot');
      // For npm run snapshots: what the world is still building, compiling or uploading, '' when done.
      Object.assign(window, { aktabyaBusy: () => [warming(), isBuilding() && 'landscape building'].filter(Boolean).join(', ') });
    }
    if (snapshot || linkedWorld(all)) journey.enter();
    // Nothing to fade in from: no blur from the start page in a snapshot.
    if (snapshot) journey.defocus = 0;
  }, [all]);

  /** From the start page into one release, or everything. The click lets sound start. */
  const choose = (slug: string | null, push = true) => {
    if (push) history.pushState({ view: slug ?? 'all' }, '', slug ? `#${slug}` : location.pathname + location.search);
    switchSound(wantSound);
    if (slug === only) journey.begin();
    setOnly(slug);
    journey.enter();
  };

  /** Back to the start page, with everything loading behind it again. */
  const showStart = () => {
    journey.leave();
    if (only === null) journey.begin();
    setOnly(null);
    history.replaceState(null, '', location.pathname + location.search);
    document.title = band.name;
  };

  // The browser's back button leads from a release back to the start page, forward into it again.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const view = (e.state as { view?: string } | null)?.view;
      if (!view) showStart();
      else choose(view === 'all' ? null : view, false);
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  });
  const goHome = () => ((history.state as { view?: string } | null)?.view ? history.back() : showStart());

  // Keep the address bar on the album or song in view, so copying it shares the right one.
  useEffect(() => {
    if (!entered || !settled || (!album && song === null)) return;
    const current = song === null ? null : stop.songs[song];
    // The first album of everything is the bare address, which opens the start page.
    const hash = current ? `#${stop.slug}/${current.slug}` : active === 0 && !only ? '' : `#${stop.slug}`;
    history.replaceState(history.state, '', hash || location.pathname + location.search);
    document.title = `${current ? `${current.title} | ` : ''}${stop.title} | ${band.name}`;
  }, [entered, settled, album, song, active, stop, band, only]);

  // A hidden tab gets no frames. To keep playing there, the journey and the sound run on a timer, so a
  // song that ends still hands over to the next one. Browsers run it about once a second.
  useEffect(() => {
    let timer = 0;
    const onVisibility = () => {
      clearInterval(timer);
      if (!document.hidden || !sound.background || !sound.enabled) return;
      let last = performance.now();
      timer = window.setInterval(() => {
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 2);
        last = now;
        journey.update(dt);
        sound.update(journey);
      }, 250);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, []);

  // Scrolling by hand takes the lead back from a song that is moving the camera. A resized window
  // keeps the visitor's place; the scroll that moves is not the visitor's.
  useEffect(() => {
    const onScroll = () => journey.scrolled();
    const onResize = () => journey.resized();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onResize);
    };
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
    void Promise.all([import('./engine/freeCamera'), import('./engine/musicMeter')]).then(([camera, meter]) => {
      if (cancelled) return;
      const removeCamera = camera.installFreeCamera();
      const removeMeter = meter.installMusicMeter();
      remove = () => {
        removeCamera();
        removeMeter();
      };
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

      <Header band={band} album={stop.title} visible={entered} onHome={goHome} soundOn={soundOn} onSound={switchSound} repeat={repeat} onRepeat={switchRepeat} background={background} onBackground={switchBackground} playing={playing} onPlay={playOrPause} />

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
      <End visible={entered && settled && end} single={only !== null} onHome={goHome} onPlayAll={() => choose(null)} />
      {!entered && !snapshot && <Start band={band} stops={all} soundOn={wantSound} onSound={setWantSound} onChoose={choose} />}
    </div>
  );
}

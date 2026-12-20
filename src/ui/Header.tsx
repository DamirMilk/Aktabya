import type { Band } from '../engine/types';

interface Props {
  band: Band;
  /** The world you are in, shown small under the band's name. */
  album: string;
  visible: boolean;
  /** Back to the start page. */
  onHome: () => void;
  soundOn: boolean;
  onSound: (on: boolean) => void;
  repeat: boolean;
  onRepeat: (on: boolean) => void;
  /** Keep playing while the tab is hidden. */
  background: boolean;
  onBackground: (on: boolean) => void;
  /** Something is playing (or gliding on): the button pauses it. Otherwise it plays. */
  playing: boolean;
  onPlay: () => void;
}

export function Header({ band, album, visible, onHome, soundOn, onSound, repeat, onRepeat, background, onBackground, playing, onPlay }: Props) {
  return (
    <header className="header" data-visible={visible} inert={!visible}>
      <div className="brand">
        <button className="band" onClick={onHome} title="Releases">
          {band.name}
        </button>
        <span className="album-name">{album}</span>
      </div>
      <nav aria-label="Band">
        {band.links.map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noreferrer">
            {l.label}
          </a>
        ))}
        <button aria-pressed={playing} onClick={onPlay} title={playing ? 'Pause (space)' : 'Play (space)'}>
          {playing ? 'Pause' : 'Play'}
        </button>
        {/* Songs only play on by themselves with sound, so repeating only means something then. */}
        {soundOn && (
          <button aria-pressed={repeat} onClick={() => onRepeat(!repeat)} title="Start the album over after its last song">
            Repeat<span className="wide"> album</span> {repeat ? 'on' : 'off'}
          </button>
        )}
        {soundOn && (
          <button
            aria-pressed={background}
            onClick={() => onBackground(!background)}
            title={background ? 'Keeps playing in another tab. Click to pause when you leave.' : 'Pauses when you leave the tab. Click to keep playing.'}
          >
            <span className="wide">Play in </span>background {background ? 'on' : 'off'}
          </button>
        )}
        <button aria-pressed={soundOn} onClick={() => onSound(!soundOn)}>
          {soundOn ? 'Sound on' : 'Sound off'}
        </button>
      </nav>
    </header>
  );
}

import type { Band } from '../engine/types';

interface Props {
  band: Band;
  visible: boolean;
  /** Back to the start page. */
  onHome: () => void;
  soundOn: boolean;
  onSound: (on: boolean) => void;
  repeat: boolean;
  onRepeat: (on: boolean) => void;
  /** Something is playing (or gliding on): the button pauses it. Otherwise it plays. */
  playing: boolean;
  onPlay: () => void;
}

export function Header({ band, visible, onHome, soundOn, onSound, repeat, onRepeat, playing, onPlay }: Props) {
  return (
    <header className="header" data-visible={visible} inert={!visible}>
      <button className="band" onClick={onHome} title="All releases">
        {band.name}
      </button>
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
        <button aria-pressed={soundOn} onClick={() => onSound(!soundOn)}>
          {soundOn ? 'Sound on' : 'Sound off'}
        </button>
      </nav>
    </header>
  );
}

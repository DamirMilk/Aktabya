import type { CSSProperties } from 'react';
import type { Release } from '../engine/types';

interface Props {
  text: string;
  as: 'h1' | 'h2';
  visible: boolean;
  /** The band's name on the start page is the biggest; an album title next; a song's title smaller still. */
  size?: 'band' | 'album' | 'song';
  /** A song's title is in Anybody, in its album's width and weight; the band's name and album titles in Aktabya. */
  lettering?: Release['lettering'];
}

/** Average advance of a letter in the Aktabya font, in em, from the widest real title words (AKTABYA, Bank). */
const LETTER = 0.56;
/** The gap between words (`.word` margin), in em. */
const GAP = 0.24;

/** Anybody's width and weight, for the album that sets them. */
export const anybody = (lettering: Release['lettering']) => ({
  fontStretch: `${lettering?.width ?? 100}%`,
  fontWeight: lettering?.weight ?? 700,
});

/**
 * Big title that comes into focus letter by letter. Scales down until its longest word fits the screen
 * (--fit), and a long title until the whole of it fits in about two lines of 70% of the screen (--fit-all).
 */
export function Lettering({ text, as: Tag, visible, size = 'album', lettering }: Props) {
  const song = size === 'song';
  // Anybody's average advance grows with its width.
  const letter = song ? 0.2 + (lettering?.width ?? 100) * 0.0052 : LETTER;
  const words = text.split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  const all = words.reduce((sum, w) => sum + w.length, 0) * letter + GAP * (words.length - 1);
  let n = 0;
  return (
    <Tag
      className="lettering"
      data-size={size}
      data-visible={visible}
      aria-label={text}
      style={{ '--fit': 100 / (longest * letter), '--fit-all': 140 / all, ...(song && anybody(lettering)) } as CSSProperties}
    >
      {words.map((word, i) => (
        <span key={i} className="word" aria-hidden="true">
          {[...word].map((letter, j) => (
            // Neighbours start at different moments, so it reads as focus and not as typing.
            <span key={j} style={{ '--delay': `${((n++ * 7) % 11) * 55}ms` } as CSSProperties}>
              {letter}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
}

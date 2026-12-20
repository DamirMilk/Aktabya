import type { CSSProperties } from 'react';

interface Props {
  text: string;
  as: 'h1' | 'h2';
  visible: boolean;
  /** A song's title is set much smaller than an album's. */
  size?: 'album' | 'song';
}

/** Average advance of a letter in the Aktabya font, in em, from the widest real title words (AKTABYA, Bank). */
const LETTER = 0.56;

/** Big title that comes into focus letter by letter. Scales down until its longest word fits. */
export function Lettering({ text, as: Tag, visible, size = 'album' }: Props) {
  const words = text.split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  let n = 0;
  return (
    <Tag
      className="lettering"
      data-size={size}
      data-visible={visible}
      aria-label={text}
      style={{ '--fit': 100 / (longest * LETTER) } as CSSProperties}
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

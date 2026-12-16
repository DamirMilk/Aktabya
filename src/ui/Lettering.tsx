import type { CSSProperties } from 'react';

interface Props {
  text: string;
  as: 'h1' | 'h2';
  visible: boolean;
  width?: number;
  weight?: number;
}

/** Big title that comes into focus letter by letter. Scales down until its longest word fits. */
export function Lettering({ text, as: Tag, visible, width = 100, weight = 700 }: Props) {
  const words = text.split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  let n = 0;
  return (
    <Tag
      className="lettering"
      data-visible={visible}
      aria-label={text}
      style={{ '--fit': 100 / (longest * (0.2 + width * 0.0052)), fontStretch: `${width}%`, fontWeight: weight } as CSSProperties}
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

# The Aktabya font

The band's lettering as a font, `Aktabya Regular`. The built files are in `public/fonts/`: `Aktabya.woff2` for the site, `Aktabya.otf` to install on a computer (Figma, Word, Photoshop). The site sets the band name, the album titles and the covers' kolovrat in it (`src/styles.css`); song titles and cover titles are in Anybody, everything else in Instrument Sans.

![Test sheet](specimen.png)

## What is in it

- **Capitals** traced from the logo letters A, K, T, B, Y (and the logo's three shapes of A). The other capitals, Č Ć Š Ž Đ, the digits and the punctuation are drawn in the same chisel-cut style (`drawn.py`, with the stroke engine in `strokes.py`). Round letters are angular: the O is a hexagon.
- **Lowercase** traced from Damir's handwritten pangram ("the quick brown fox jumps over the lazy dog") and made 20 units bolder. č ć š ž đ get the same pen's marks (`marks.py`).
- **AKTABYA** typed in capitals comes out as the logo: the spacing is measured from the logo, and an A after T or Y takes the logo's other A shapes (`calt`, also spread over other letters).
- **aktabya** typed in lowercase becomes the lowercase logo, traced as one piece (`liga`).
- **T before a lowercase letter** becomes a bolder T with the bar on top (`T.text`), so "The" holds together. Capitals-only text keeps the logo T.
- **h after that T** drops its flag (`h.T`): beside the T's bar the flag read as a 1, "T 1he".
- **t** has no crossbar: a flag down-left from the top, like the h and k, and a short tick to the right.
- **+ types the kolovrat.** The font has no plus sign. The kolovrat is also on U+E000.
- Kerning is measured from the outlines (`spacing.py`, `autokern`), plus the logo's own pairs.

Decisions Damir made on the way, so they are not undone by accident: lowercase without an outline; lowercase bolder by 20 units; the t without a crossbar and the bolder sentence T, from his sketch; the h's flag shortened so "that" does not read as "t hat" (`H_FLAG_CUT`), and gone after the sentence T (`H_AFTER_T`); the kolovrat on + rather than the apostrophe, which lyrics need.

## Build it again

Built with Python 3.14:

```sh
cd tools/font
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # macOS/Linux: .venv/bin/pip
.venv/Scripts/python build_font.py              # writes out/Aktabya.otf and out/Aktabya.woff2
.venv/Scripts/python specimen.py                # writes specimen.png from out/Aktabya.otf
cp out/Aktabya.otf out/Aktabya.woff2 ../../public/fonts/
```

`build_font.py` reads the traced outlines in `traced*.json`, so the drawings are not needed to rebuild. Look at `specimen.png` before copying; `gridview.py out/Aktabya.otf grid.png h,t,k` draws chosen glyphs large over a 50-unit grid.

## Trace the drawings again

Only when a drawing changes. The drawings are Damir's and are not in the repository; they are in `aktabya art/LOGO/Aktabya/` on his computer:

```sh
python trace.py aktabya_letters_well_apart.png aktabyaKolovrat.png   # capitals and kolovrat -> traced.json
python trace_pangram.py lowercase2.jpeg 3                            # lowercase, traced at 3x -> traced_pangram.json
python trace_lower.py lowercase.jpeg                                 # the lowercase logo -> traced_lower.json
```

The logo's spacing (`LOGO_KERN` in `spacing.py`) was measured from `aktabya003SLICK.png`.

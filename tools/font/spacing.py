"""Character tables, the logo's kerning and A variants, and the automatic kerning from outline profiles."""
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from PIL import Image, ImageDraw, ImageChops
from render import flat

UNI = {
    'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6', 'seven': '7',
    'eight': '8', 'nine': '9', 'period': '.', 'comma': ',', 'colon': ':', 'semicolon': ';', 'exclam': '!',
    'question': '?', 'quotesingle': "'", 'quotedbl': '"', 'quoteright': '\u2019', 'quoteleft': '\u2018',
    'quotedblright': '\u201d', 'quotedblleft': '\u201c', 'hyphen': '-', 'endash': '\u2013', 'emdash': '\u2014',
    'parenleft': '(', 'parenright': ')', 'slash': '/', 'plus': '+', 'ampersand': '&', 'ellipsis': '\u2026',
    'asterisk': '*', 'periodcentered': '\u00b7', 'Ccaron': '\u010c', 'Cacute': '\u0106', 'Scaron': '\u0160', 'Zcaron': '\u017d', 'Dcroat': '\u0110',
}
LOWER = {'Ccaron': '\u010d', 'Cacute': '\u0107', 'Scaron': '\u0161', 'Zcaron': '\u017e', 'Dcroat': '\u0111'}

# logo gaps in units, measured in aktabya003SLICK.png
LOGO_KERN = {('A', 'K'): -56, ('K', 'T'): -146, ('T', 'A.alt1'): -159, ('A', 'B'): 41, ('A.alt1', 'B'): 41,
             ('B', 'Y'): -99, ('Y', 'A.alt2'): -113}

# which A follows which letter: the logo has A after T -> alt1, after Y -> alt2; spread the rest for variety
A_ALT1_AFTER = 'T E H L N R W Ccaron Cacute A'.split()
A_ALT2_AFTER = 'Y F I M P S V X Scaron Zcaron Z'.split()


def profiles(path, names, band=20, step=10):
    """Left and right ink edges per height band, in font units."""
    tt = TTFont(path); gs = tt.getGlyphSet()
    S = 0.25; H0, H1 = -300, 1000
    out = {}
    for n in names:
        rec = RecordingPen(); gs[n].draw(rec)
        w = int(gs[n].width * S) + 4; h = int((H1 - H0) * S)
        g = Image.new('1', (w, h), 0)
        for p in flat(rec):
            if len(p) > 2:
                m = Image.new('1', (w, h), 0)
                ImageDraw.Draw(m).polygon([(x * S, (H1 - y) * S) for x, y in p], fill=1)
                g = ImageChops.logical_xor(g, m)
        import numpy as np
        arr = np.array(g, dtype=bool)
        rows = {}
        for r in np.nonzero(arr.any(axis=1))[0]:
            xs = np.nonzero(arr[r])[0]
            rows[int(r)] = (xs[0] / S, (xs[-1] + 1) / S)
        prof = {}
        for y in range(H0, H1, step):
            r0, r1 = int((H1 - (y + band)) * S), int((H1 - (y - band)) * S)
            got = [rows[r] for r in range(r0, r1 + 1) if r in rows]
            if got:
                prof[y] = (min(a for a, _ in got), max(b for _, b in got))
        out[n] = (gs[n].width, prof)
    return out


def autokern(prof, names, target=95, factor=0.55, limit=-170, threshold=14):
    pairs = {}
    for l in names:
        wl, pl = prof[l]
        for r in names:
            wr, pr = prof[r]
            ds = [(wl - pl[y][1]) + pr[y][0] for y in pl if y in pr]
            if not ds:
                continue
            k = round(factor * (target - min(ds)))
            k = max(limit, min(0, k))
            if k <= -threshold:
                pairs[(l, r)] = k
    return pairs

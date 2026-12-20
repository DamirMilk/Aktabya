"""Build the Aktabya font: out/Aktabya.otf and out/Aktabya.woff2. See README.md.

Capitals traced from the logo (traced.json) and drawn in its chisel style (drawn.py), lowercase traced from
Damir's pangram (traced_pangram.json) and made bolder, the lowercase logo "aktabya" as a ligature
(traced_lower.json), Serbian letters in both cases, digits, punctuation and the kolovrat on '+'.
"""
import json, sys
from shapely.geometry import Polygon
from shapely import affinity
import fontfile, spacing
from fontfile import flatten, SB
from drawn import drawn_glyphs
from strokes import to_contours
from marks import P, path, caron, acute


def geom(contours):
    polys = [Polygon(flatten(c, steps=10)).buffer(0) for c in contours]
    polys.sort(key=lambda p: -p.area)
    g = None
    for p in polys:
        if g is None:
            g = p
        elif g.contains(p):
            g = g.difference(p)
        else:
            g = g.union(p)
    return g


def ink_x(g, y0, y1):
    from shapely.geometry import box
    b = g.intersection(box(-1000, y0, 3000, y1)).bounds
    return (b[0] + b[2]) / 2


GROW = 20  # Damir chose +20 on 2026-12-20: lowercase stroke ~85 units
LOWER_NAMES = set('abcdefghijklmnopqrstuvwxyz') | {'ccaron', 'cacute', 'scaron', 'zcaron', 'dcroat', 'a_k_t_a_b_y_a', 'h.T'}


H_FLAG_CUT = 660  # height (units, before GROW) where the h's flag now ends
H_AFTER_T = None  # the h after the sentence T: None = no flag at all, a height = a short flag ending there


def shorten_flag(g, yc, stem_x=160):
    """Cut the flag that drops down-left from the stem top so its centre line ends at height yc, with a round end."""
    from shapely.geometry import box, Polygon, Point
    from shapely import affinity as _a
    sl = g.intersection(box(-100, yc - 1, stem_x, yc + 1))
    cx = (sl.bounds[0] + sl.bounds[2]) / 2
    # flag direction from its slice centres
    s2 = g.intersection(box(-100, yc + 79, stem_x, yc + 81)); cx2 = (s2.bounds[0] + s2.bounds[2]) / 2
    dx, dy = cx2 - cx, 80.0; n = (dx * dx + dy * dy) ** .5; dx, dy = dx / n, dy / n
    half = (sl.bounds[2] - sl.bounds[0]) * dy / 2  # horizontal slice width -> stroke half width
    # everything beyond the perpendicular through (cx, yc), on the tip side, left of the stem
    px, py = -dy, dx
    far = 2000
    cut = Polygon([(cx + px * far, yc + py * far), (cx - px * far, yc - py * far),
                   (cx - px * far - dx * far, yc - py * far - dy * far), (cx + px * far - dx * far, yc + py * far - dy * far)])
    cut = cut.intersection(box(-1000, -1000, stem_x, 2000))
    return g.difference(cut).union(Point(cx, yc).buffer(half, 32))


def main(out):
    import os
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    glyphs = {}
    for n, c in json.load(open('traced.json'))['glyphs'].items():
        glyphs[n] = {'contours': c}
    glyphs['kolovrat']['lsb'] = glyphs['kolovrat']['rsb'] = 60
    for n, c in drawn_glyphs().items():
        glyphs[n] = {'contours': c}
    for n in ('period', 'periodcentered', 'comma', 'colon', 'semicolon', 'exclam', 'quotesingle', 'quotedbl',
              'quoteright', 'quoteleft', 'quotedblright', 'quotedblleft'):
        glyphs[n]['lsb'] = glyphs[n]['rsb'] = 30
    # lowercase, traced
    pang = json.load(open('traced_pangram.json'))
    for ch, c in pang.items():
        glyphs[ch] = {'contours': c}
    G = {ch: geom(c) for ch, c in pang.items()}
    # Damir 2026-12-20: "that" read as "t hat": the h's flag hung down to the t's tick, so the kerning could not
    # pull the h in. Shorter flag, the same reach as the t's flag, round end.
    if H_FLAG_CUT:
        G['h'] = shorten_flag(G['h'], H_FLAG_CUT)
        glyphs['h'] = {'contours': to_contours(G['h'])}
    # Damir 2026-12-20: in "The" the h's flag stood just after the T's bar and read as "T 1he". After the
    # sentence T the h drops its flag.
    from shapely.geometry import box as _box
    G['h.T'] = shorten_flag(G['h'], H_AFTER_T) if H_AFTER_T else G['h'].difference(_box(-100, 540, 168, 1000)).buffer(0)
    glyphs['h.T'] = {'contours': to_contours(G['h.T'])}
    # Damir 2026-12-20, from his sketch (image.jpg): the t has no crossbar any more. It takes the flag of his h and k
    # (from the stem top down-left at their angle) and a short tick to the right at the x-height.
    # drawn at the final weight with round ends, like the grown h and k; kept out of the GROW step
    from shapely.geometry import LineString
    sx, top = 190, 650
    G['t'] = LineString([(sx - 128, top - 192), (sx, top), (sx - 4, -10)]).buffer(41, cap_style='round', join_style='mitre', mitre_limit=2.5).union(
             LineString([(sx - 6, 478), (sx + 150, 494)]).buffer(39, cap_style='round'))
    glyphs['t'] = {'contours': to_contours(G['t'])}
    # T for sentences: bar on top like a normal T, bold, short arms. AKTABYA and all caps keep the logo T.
    from strokes import stroke as cstroke, wobble, union as cunion
    Tg = wobble(cunion(cstroke((292, 690), (284, -8), w=[108, 124]),
                       cstroke((118, 640), (500, 678), w=112)), seed='T.text')
    glyphs['T.text'] = {'contours': to_contours(Tg.simplify(0.4))}
    cx = lambda g: (g.bounds[0] + g.bounds[2]) / 2
    top = lambda g: g.bounds[3]
    for name, base, mark in (('ccaron', 'c', 'caron'), ('cacute', 'c', 'acute'), ('scaron', 's', 'caron'), ('zcaron', 'z', 'caron')):
        g = G[base]
        m = caron(cx(g), top(g) + 120) if mark == 'caron' else acute(cx(g) - 10, top(g) + 120)
        glyphs[name] = {'contours': to_contours(g.union(m))}
    # the bar of the đ: a 36-unit pen, a little thinner than the letters, as approved in v7
    sx = ink_x(G['d'], 600, 640)
    glyphs['dcroat'] = {'contours': to_contours(G['d'].union(path(P(sx - 110, 600).L(sx + 110, 612), ('point', 'point'), w=36)))}
    # the lowercase logo, as one ligature glyph for "aktabya"
    tl = json.load(open('traced_lower.json'))
    x0 = tl['boxes']['a'][0]
    parts = []
    for name in tl['names']:
        g = geom(tl['glyphs'][name]).buffer((45 - 33) / 2, join_style='round')
        parts.append(affinity.translate(g, (tl['boxes'][name][0] - x0) * tl['scale'], 0))
    from shapely.ops import unary_union
    glyphs['a_k_t_a_b_y_a'] = {'contours': to_contours(unary_union(parts).simplify(0.4))}

    if GROW:
        for n in LOWER_NAMES - {'t'}:
            g0 = geom(glyphs[n]['contours'])
            g = g0.buffer(GROW, join_style='mitre', mitre_limit=2.0)
            # keep small counters (the k's loop, e, a) open: holes shrink by only part of the growth
            from shapely.geometry import Polygon as _P, MultiPolygon as _MP
            for pg in (g0.geoms if isinstance(g0, _MP) else [g0]):
                for r in pg.interiors:
                    g = g.difference(_P(r.coords).buffer(-GROW * 0.35, join_style='mitre'))
            glyphs[n] = {'contours': to_contours(g.simplify(0.4))}
    cmap = {}
    for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
        cmap[ord(ch)] = ch; cmap[ord(ch.lower())] = ch.lower()
    for n, ch in spacing.UNI.items():
        cmap[ord(ch)] = n
    for n, ch in spacing.LOWER.items():
        cmap[ord(ch)] = n.lower()
    cmap[0xE000] = 'kolovrat'; cmap[0xA0] = 'space'
    # Damir 2026-12-20: '+' types the kolovrat (the font has no plus sign); U+E000 stays as well
    glyphs.pop('plus', None); cmap[ord('+')] = 'kolovrat'
    fea = f"""
languagesystem DFLT dflt;
languagesystem latn dflt;
@AFTER1 = [{' '.join(spacing.A_ALT1_AFTER)}];
@AFTER2 = [{' '.join(spacing.A_ALT2_AFTER)}];
@LC = [a b c d e f g h i j k l m n o p q r s t u v w x y z ccaron cacute scaron zcaron dcroat];
feature calt {{
  lookup SENTENCE_T {{ sub T' @LC by T.text; }} SENTENCE_T;
  lookup H_AFTER_T {{ sub T.text h' by h.T; }} H_AFTER_T;
  sub @AFTER1 A' by A.alt1;
  sub @AFTER2 A' by A.alt2;
}} calt;
feature liga {{
  sub a k t a b y a by a_k_t_a_b_y_a;
}} liga;
"""
    fontfile.build(glyphs, cmap, fea, out + '-nokern')
    names = [n for n in glyphs if n not in ('kolovrat', 'a_k_t_a_b_y_a')]
    prof = spacing.profiles(out + '-nokern.otf', names)
    pairs = spacing.autokern(prof, names)
    for (l, r), gap in spacing.LOGO_KERN.items():
        pairs[(l, r)] = gap - 2 * SB
    kern = '\n'.join(f'  pos {l} {r} {k};' for (l, r), k in sorted(pairs.items()))
    fontfile.build(glyphs, cmap, fea + f"feature kern {{\n{kern}\n}} kern;\n", out)
    import os
    for ext in ('.otf', '.woff2'):
        os.remove(out + '-nokern' + ext)
    print(len(glyphs), 'glyphs,', len(pairs), 'kerning pairs')


if __name__ == '__main__':
    if len(sys.argv) > 2:
        H_AFTER_T = float(sys.argv[2])
    main(sys.argv[1] if len(sys.argv) > 1 else 'out/Aktabya')

"""Write a CFF OpenType font (.otf) and a .woff2 from glyph contours, a cmap and OpenType feature code."""
import json, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.ttLib import TTFont

UPM, CAP, ASC, DESC = 1000, 700, 950, -330
SB = 40  # default side bearing

def flatten(c, steps=8):
    pts, cur = [], None
    for op in c:
        if op[0] in 'ML':
            cur = op[1]; pts.append(cur)
        else:
            (x0, y0), (x1, y1), (x2, y2), (x3, y3) = cur, op[1], op[2], op[3]
            for i in range(1, steps + 1):
                t = i / steps; u = 1 - t
                pts.append((u**3*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3, u**3*y0 + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3))
            cur = op[3]
    return pts

def area(p):
    return sum(p[i][0]*p[(i+1)%len(p)][1] - p[(i+1)%len(p)][0]*p[i][1] for i in range(len(p))) / 2

def inside(pt, poly):
    x, y = pt; r = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[i-1]
        if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1) + x1: r = not r
    return r

def reverse(c):
    """Reverse a contour of M/L/C ops."""
    # build list of (start, op) segments
    segs, cur = [], c[0][1]
    for op in c[1:]:
        segs.append((cur, op)); cur = op[-1]
    out = [('M', cur)]
    for start, op in reversed(segs):
        if op[0] == 'L': out.append(('L', start))
        else: out.append(('C', op[2], op[1], start))
    return out

def orient(contours):
    """CFF: outer contours counter-clockwise, holes clockwise (y up)."""
    polys = [flatten(c) for c in contours]
    out = []
    for i, c in enumerate(contours):
        depth = sum(1 for j, p in enumerate(polys) if j != i and inside(polys[i][0], p))
        want_ccw = depth % 2 == 0
        out.append(c if (area(polys[i]) > 0) == want_ccw else reverse(c))
    return out

def bbox(contours):
    pts = [p for c in contours for p in flatten(c)]
    return min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)

def shifted(contours, dx):
    return [[[op[0]] + [(p[0] + dx, p[1]) for p in op[1:]] for op in c] for c in contours]

def charstring(contours, adv):
    pen = T2CharStringPen(adv, None)
    for c in contours:
        for op in c:
            r = [(round(x), round(y)) for x, y in op[1:]]
            if op[0] == 'M': pen.moveTo(r[0])
            elif op[0] == 'L':
                pen.lineTo(r[0])
            else: pen.curveTo(*r)
        pen.closePath()
    return pen.getCharString()

def build(glyphs, cmap, fea, out, family='Aktabya'):
    order = ['.notdef', 'space'] + list(glyphs)
    cs, metrics = {}, {}
    # .notdef: empty box
    nd = [[('M', (50, 0)), ('L', (450, 0)), ('L', (450, CAP)), ('L', (50, CAP))],
          [('M', (100, 50)), ('L', (100, CAP - 50)), ('L', (400, CAP - 50)), ('L', (400, 50))]]
    cs['.notdef'] = charstring(nd, 500); metrics['.notdef'] = (500, 50)
    cs['space'] = charstring([], 260); metrics['space'] = (260, 0)
    for name, g in glyphs.items():
        con = orient(g['contours'])
        x0, _, x1, _ = bbox(con)
        lsb, rsb = g.get('lsb', SB), g.get('rsb', SB)
        con = shifted(con, lsb - x0)
        adv = round(lsb + (x1 - x0) + rsb)
        cs[name] = charstring(con, adv)
        metrics[name] = (adv, round(bbox(con)[0]))
    XH = round(bbox(glyphs['x']['contours'])[3]) if 'x' in glyphs else CAP
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({0x20: 'space', **cmap})
    ps = family.replace(' ', '') + '-Regular'
    fb.setupCFF(ps, {'FullName': family + ' Regular', 'FamilyName': family, 'Weight': 'Regular'}, cs, {})
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASC, descent=DESC)
    fb.setupNameTable({'familyName': family, 'styleName': 'Regular', 'uniqueFontIdentifier': ps,
                       'fullName': family + ' Regular', 'psName': ps, 'version': 'Version 1.0',
                       'copyright': 'Copyright 2026 AKTABYA'})
    # Code pages 1252 (Latin 1) and 1250 (Latin 2, for Č Ć Đ). Left at 0, Windows lists the font under
    # the script "Other" only, and Word, which asks for a Western font, gets Courier New instead.
    fb.setupOS2(sTypoAscender=ASC, sTypoDescender=DESC, sTypoLineGap=0, usWinAscent=ASC + 50,
                usWinDescent=-DESC + 50, sCapHeight=CAP, sxHeight=XH, achVendID='AKTB', fsType=0,
                ulCodePageRange1=0b11)
    fb.setupPost()
    if fea: addOpenTypeFeaturesFromString(fb.font, fea)
    fb.save(out + '.otf')
    f = TTFont(out + '.otf'); f.flavor = 'woff2'; f.save(out + '.woff2')
    return out

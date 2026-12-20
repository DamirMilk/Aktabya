"""Trace the logo letters and the kolovrat into cubic contours in font units (y up)."""
import json, sys, cv2, numpy as np, potrace
from PIL import Image

UP = 1

def alpha(path):
    return np.array(Image.open(path).convert('RGBA'))[..., 3]

def trace_mask(a, alphamax=1.0):
    h, w = a.shape
    big = a
    bm = potrace.Bitmap(~(big > 127))  # potracer fills False
    plist = bm.trace(turdsize=10, alphamax=alphamax, opticurve=True, opttolerance=0.2)
    contours = []
    for curve in plist:
        segs = []
        start = curve.start_point
        cur = (start.x / UP, start.y / UP)
        c = [('M', cur)]
        for s in curve.segments:
            if s.is_corner:
                c.append(('L', (s.c.x / UP, s.c.y / UP)))
                c.append(('L', (s.end_point.x / UP, s.end_point.y / UP)))
            else:
                c.append(('C', (s.c1.x / UP, s.c1.y / UP), (s.c2.x / UP, s.c2.y / UP), (s.end_point.x / UP, s.end_point.y / UP)))
        contours.append(c)
    return contours

def to_units(contours, scale, x0, base_y):
    """pixel (y down) -> font units (y up), x shifted by x0, baseline at base_y."""
    out = []
    for c in contours:
        oc = []
        for op in c:
            pts = [((p[0] - x0) * scale, (base_y - p[1]) * scale) for p in op[1:]]
            oc.append([op[0]] + pts)
        out.append(oc)
    return out

letters_png = sys.argv[1]; kolo_png = sys.argv[2]
a = alpha(letters_png)
m = (a > 127).astype(np.uint8)
n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
comps = sorted([i for i in range(1, n) if stats[i][4] > 200], key=lambda i: stats[i][0])
names = ['A', 'K', 'T', 'A.alt1', 'B', 'Y', 'A.alt2']
CAP = 700
heights = sorted(stats[i][3] for i in comps)
# scale so the first A (the logo's lead letter) is CAP tall
scale = CAP / stats[comps[0]][3]
BASE = 376  # common bottom of the letters that sit on the line (A, T, Y)
glyphs = {}
for name, i in zip(names, comps):
    x, y, w, h, _ = stats[i]
    sub = np.where(lab == i, a, 0).astype(np.uint8)
    pad = 8
    crop = sub[max(0, y - pad):y + h + pad, max(0, x - pad):x + w + pad]
    cs = trace_mask(crop, alphamax=1.0)
    # shift crop coordinates back to page coords
    cs = [[[op[0]] + [(p[0] + x - pad, p[1] + y - pad) for p in op[1:]] for op in c] for c in cs]
    glyphs[name] = to_units(cs, scale, x, BASE)

k = alpha(kolo_png)
ys, xs = np.nonzero(k > 127)
kh = ys.max() - ys.min()
kscale = 760 / kh  # a bit taller than caps
cs = trace_mask(k, alphamax=1.0)
glyphs['kolovrat'] = to_units(cs, kscale, xs.min(), ys.max() + (kh * 0.04))  # dips slightly below baseline
json.dump({'scale': scale, 'glyphs': glyphs}, open('traced.json', 'w'))
for g, cs in glyphs.items():
    print(g, 'contours', len(cs), 'segments', sum(len(c) for c in cs))

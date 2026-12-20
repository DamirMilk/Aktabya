"""Trace the lowercase logo (lowercase.jpeg): a, k, t, a, b, y, a. White letters only."""
import json, sys, cv2, numpy as np, potrace
from PIL import Image

im = np.array(Image.open(sys.argv[1]).convert('L'))
soft = cv2.GaussianBlur(im, (5, 5), 0)
m = (soft > 128).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
comps = sorted([i for i in range(1, n) if st[i][4] > 500], key=lambda i: st[i][0])
names = ['a', 'k', 't', 'a.alt1', 'b', 'y', 'a.alt2']
scale = 480 / st[comps[0]][3]  # the first a is the x-height
YOFF = {'y': 480 + 8 - 553}     # y: arm tops at the x-height, the long arm drops below the line
out, boxes = {}, {}
for name, i in zip(names, comps):
    x, y, w, h, _ = st[i]
    pad = 8
    sub = np.where(lab == i, soft, 0)[y - pad:y + h + pad, x - pad:x + w + pad]
    bm = potrace.Bitmap(~(sub > 128))
    plist = bm.trace(turdsize=20, alphamax=1.1, opticurve=True, opttolerance=0.3)
    base = y + h
    yo = YOFF.get(name, 0)
    T = lambda p: ((p.x - pad) * scale, (base - (p.y + y - pad)) * scale + yo)
    cs = []
    for curve in plist:
        c = [('M', T(curve.start_point))]
        for s in curve.segments:
            if s.is_corner:
                c += [('L', T(s.c)), ('L', T(s.end_point))]
            else:
                c.append(('C', T(s.c1), T(s.c2), T(s.end_point)))
        cs.append(c)
    out[name] = cs
    boxes[name] = (int(x), int(x + w))
    print(name, 'h', round(h * scale), 'contours', len(cs))
gaps = [round((boxes[names[k + 1]][0] - boxes[names[k]][1]) * scale) for k in range(6)]
print('logo gaps', list(zip(names, names[1:], gaps)))
json.dump({'glyphs': out, 'gaps': gaps, 'names': names, 'boxes': boxes, 'scale': scale}, open('traced_lower.json', 'w'))

"""Trace all 26 lowercase letters from Damir's pangram (lowercase2.jpeg). White letters only.

Each letter keeps its height relative to its own line's baseline, so ascenders and descenders stay as drawn.
"""
import json, sys, cv2, numpy as np, potrace
from PIL import Image

UP = int(sys.argv[2]) if len(sys.argv) > 2 else 1
im = np.array(Image.open(sys.argv[1]).convert('L'))
soft = cv2.GaussianBlur(im, (3, 3), 0)
m = (soft > 120).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
comps = [i for i in range(1, n) if st[i][4] > 30]
lines = {1: [], 2: []}
for i in comps:
    cy = st[i][1] + st[i][3] / 2
    lines[1 if cy < 760 else 2].append(i)
TEXT = {1: 'thequickbrownfox', 2: 'jumpsoverthelazydog'}
BASE = {1: 656, 2: 1016}
XH_PX = 140
scale = 480 / XH_PX


def group(ids):
    """Merge a dot with the stem below it (i, j); return letter groups left to right."""
    ids = sorted(ids, key=lambda i: st[i][0])
    groups = []
    for i in ids:
        x, y, w, h, a = st[i]
        if a < 500 and groups:
            # a dot: attach to the group it overlaps horizontally, else hold it for the next stem
            for g in groups + [None]:
                if g is None:
                    groups.append([i]); break
                gx0 = min(st[k][0] for k in g); gx1 = max(st[k][0] + st[k][2] for k in g)
                if x < gx1 and x + w > gx0:
                    g.append(i); break
        elif groups and len(groups[-1]) == 1 and st[groups[-1][0]][4] < 500 and \
                st[groups[-1][0]][0] < x + w and st[groups[-1][0]][0] + st[groups[-1][0]][2] > x:
            groups[-1].append(i)
        else:
            groups.append([i])
    return groups


out = {}
for ln in (1, 2):
    gs = group(lines[ln])
    assert len(gs) == len(TEXT[ln]), (ln, len(gs))
    for ch, g in zip(TEXT[ln], gs):
        if ch in out:
            continue  # first occurrence of each letter
        x0 = min(st[k][0] for k in g); y0 = min(st[k][1] for k in g)
        x1 = max(st[k][0] + st[k][2] for k in g); y1 = max(st[k][1] + st[k][3] for k in g)
        pad = 6
        mask = np.isin(lab, g)
        sub = np.where(mask, soft, 0)[y0 - pad:y1 + pad, x0 - pad:x1 + pad].astype(np.uint8)
        if UP > 1:
            sub = cv2.resize(sub, None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC)
            sub = cv2.GaussianBlur(sub, (0, 0), UP * 0.6)
        bm = potrace.Bitmap(~(sub > 120))
        plist = bm.trace(turdsize=10 * UP * UP, alphamax=1.0, opticurve=True, opttolerance=0.4)
        T = lambda p: ((p.x / UP - pad) * scale, (BASE[ln] - (p.y / UP + y0 - pad)) * scale)
        cs = []
        for curve in plist:
            c = [('M', T(curve.start_point))]
            for s in curve.segments:
                if s.is_corner:
                    c += [('L', T(s.c)), ('L', T(s.end_point))]
                else:
                    c.append(('C', T(s.c1), T(s.c2), T(s.end_point)))
            cs.append(c)
        out[ch] = cs
        ys = [p[1] for c in cs for op in c for p in op[1:]]
        print(ch, 'from line', ln, 'y', round(min(ys)), '..', round(max(ys)), 'segs', sum(len(c) for c in cs))
print(len(out), 'letters:', ''.join(sorted(out)))
json.dump(out, open('traced_pangram.json', 'w'))

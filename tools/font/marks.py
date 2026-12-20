"""Thin pen strokes for the marks on the lowercase Serbian letters (caron, acute, the bar of the d)."""
import math
from strokes import chain

W = 45  # the pangram's stroke, in units
TAPER = 90  # length over which a pointed end narrows


class P:
    """Path builder: lines and curves sampled into a polyline."""
    def __init__(self, x, y):
        self.pts = [(x, y)]

    def L(self, x, y):
        self.pts.append((x, y)); return self

    def Q(self, cx, cy, x, y, n=14):
        x0, y0 = self.pts[-1]
        for i in range(1, n + 1):
            t = i / n; u = 1 - t
            self.pts.append((u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y))
        return self


def path(p, ends=('blunt', 'blunt'), w=W, closed=False):
    pts = p.pts if isinstance(p, P) else list(p)
    if closed:
        return chain(pts, closed=True, w=w)
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    tot = L[-1]
    ws = []
    for s in L:
        f = 1.0
        for end, d in ((ends[0], s), (ends[1], tot - s)):
            if end == 'point':
                f = min(f, 0.22 + 0.78 * min(1.0, d / TAPER))
        ws.append(w * f)
    def perp(a, b):
        return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) + 90
    return chain(pts, w=ws, start=perp(pts[0], pts[1]), end=perp(pts[-1], pts[-2]))


def caron(cx, y=560):
    return path(P(cx - 74, y + 104).L(cx, y).L(cx + 74, y + 104), ('point', 'point'), w=W * 0.95)


def acute(cx, y=560):
    return path(P(cx - 30, y).L(cx + 70, y + 120), ('blunt', 'point'), w=W * 0.95)

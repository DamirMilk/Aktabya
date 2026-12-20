"""Chisel-cut stroke construction, following the rules measured from the traced logo letters.

- stroke width ~95 units, a little wider at the bottom (88 at cap height, 102 at the baseline)
- stroke ends cut at a fixed chisel angle of 15 degrees, rising to the right;
  strokes that run close to that angle get a steep 72 degree cut instead (like the T's bar)
- joints are mitred; sharp apexes can be cut flat (apex cuts), like the top of the A
- a seeded wobble so the outlines feel cut by hand, not drawn by a machine
"""
import math, random
from shapely.geometry import Polygon, MultiPolygon, Point
from shapely.ops import unary_union
from shapely import affinity

CHISEL = 15.0
STEEP = 72.0
BIG = 5000.0


def width_at(y):
    return 98 + max(0.0, min(1.0, (700 - y) / 700)) * 16


def _unit(v):
    l = math.hypot(*v)
    return (v[0] / l, v[1] / l)


def _ang(d):
    return math.degrees(math.atan2(d[1], d[0]))


def _cut_angle_for(d):
    a = _ang(d) % 180
    diff = abs((a - CHISEL + 90) % 180 - 90)
    # too close to the chisel angle: cut nearly square across the stroke instead
    return CHISEL if diff >= 50 else a + 90 - 15


def _halfplane(p, ang, keep_point):
    """Polygon of the half plane bounded by the line through p at ang, on keep_point's side."""
    c = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
    n = (-c[1], c[0])
    side = 1 if (keep_point[0] - p[0]) * n[0] + (keep_point[1] - p[1]) * n[1] > 0 else -1
    a = (p[0] - c[0] * BIG, p[1] - c[1] * BIG)
    b = (p[0] + c[0] * BIG, p[1] + c[1] * BIG)
    return Polygon([a, b, (b[0] + n[0] * side * BIG, b[1] + n[1] * side * BIG),
                    (a[0] + n[0] * side * BIG, a[1] + n[1] * side * BIG)])


def _line_x(p1, d1, p2, d2):
    den = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(den) < 1e-9:
        return None
    t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
    return (p1[0] + d1[0] * t, p1[1] + d1[1] * t)


def chain(pts, closed=False, w=None, cuts=None, start=None, end=None, apex_off=0.55):
    """A polyline stroke.

    w: fixed width, a list of widths per point, or None for the taper rule.
    cuts: {vertex_index: angle or None} flat cuts across sharp joints (None = chisel angle).
    start/end: cut angle at the open ends (default: chisel rule).
    """
    n = len(pts)
    if w is None:
        ws = [width_at(p[1]) for p in pts]
    elif isinstance(w, (int, float)):
        ws = [w] * n
    else:
        ws = list(w)
    segs = [(i, (i + 1) % n) for i in range(n if closed else n - 1)]
    parts = []
    for si, (i, j) in enumerate(segs):
        a, b = pts[i], pts[j]
        d = _unit((b[0] - a[0], b[1] - a[1]))
        nn = (-d[1], d[0])
        ea = ws[i] * 1.5 if (not closed and si == 0) else 0
        eb = ws[j] * 1.5 if (not closed and si == len(segs) - 1) else 0
        a2 = (a[0] - d[0] * ea, a[1] - d[1] * ea)
        b2 = (b[0] + d[0] * eb, b[1] + d[1] * eb)
        q = Polygon([(a2[0] + nn[0] * ws[i] / 2, a2[1] + nn[1] * ws[i] / 2),
                     (b2[0] + nn[0] * ws[j] / 2, b2[1] + nn[1] * ws[j] / 2),
                     (b2[0] - nn[0] * ws[j] / 2, b2[1] - nn[1] * ws[j] / 2),
                     (a2[0] - nn[0] * ws[i] / 2, a2[1] - nn[1] * ws[i] / 2)])
        parts.append(q)
    # mitre fills at joints
    joints = range(n) if closed else range(1, n - 1)
    miters = {}
    for v in joints:
        u, x = pts[(v - 1) % n], pts[(v + 1) % n]
        p = pts[v]
        d1 = _unit((p[0] - u[0], p[1] - u[1]))
        d2 = _unit((x[0] - p[0], x[1] - p[1]))
        cr = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(cr) < 1e-6:
            continue
        s = -1 if cr > 0 else 1  # outer side of the turn
        hw = ws[v] / 2
        n1 = (-d1[1] * s, d1[0] * s)
        n2 = (-d2[1] * s, d2[0] * s)
        o1 = (p[0] + n1[0] * hw, p[1] + n1[1] * hw)
        o2 = (p[0] + n2[0] * hw, p[1] + n2[1] * hw)
        m = _line_x(o1, d1, o2, d2)
        if m is None:
            continue
        parts.append(Polygon([p, o1, m, o2]).buffer(0))
        miters[v] = (m, len(parts) - 1)
    # end cuts, applied to the end segments only so a curling chain is not sliced elsewhere
    if not closed:
        for idx, nxt, si, ang in ((0, 1, 0, start), (n - 1, n - 2, len(segs) - 1, end)):
            p, q = pts[idx], pts[nxt]
            d = (q[0] - p[0], q[1] - p[1])
            a = ang if ang is not None else _cut_angle_for(d)
            parts[si] = parts[si].intersection(_halfplane(p, a, q))
    # apex cuts, applied only to the two strokes meeting at the joint and its mitre
    for v, ang in (cuts or {}).items():
        if v not in miters:
            continue
        p, (m, mi) = pts[v], miters[v]
        out = _unit((m[0] - p[0], m[1] - p[1]))
        off = ws[v] * apex_off
        c = (p[0] + out[0] * off, p[1] + out[1] * off)
        a = CHISEL if ang is None else ang
        keep = _halfplane(c, a, p)
        for k in {mi, (v - 1) % len(segs) if closed else v - 1, v % len(segs)}:
            parts[k] = parts[k].intersection(keep)
    g = unary_union(parts)
    # close hairline slivers left between the pieces
    g = g.buffer(1.5, join_style='mitre').buffer(-1.5, join_style='mitre')
    return g


def stroke(a, b, w=None, start=None, end=None):
    return chain([a, b], w=w, start=start, end=end)


def quad(pts):
    return Polygon(pts)


def dot(cx, cy, s=108, rot=8):
    """A chisel-cut dot: a slightly skewed quadrilateral."""
    h = s / 2
    p = Polygon([(cx - h, cy - h * 0.9), (cx + h * 0.95, cy - h * 1.05), (cx + h * 1.05, cy + h * 0.95), (cx - h * 0.9, cy + h)])
    return affinity.rotate(p, rot, origin=(cx, cy))


def union(*gs):
    return unary_union(list(gs))


def wobble(geom, seed, jitter=3.5, wave=2.0, step=55, rot=1.2):
    """Hand-cut irregularity: small rotation, vertex jitter, slight waviness on long edges."""
    rnd = random.Random(seed)
    b = geom.bounds
    geom = affinity.rotate(geom, rnd.uniform(-rot, rot), origin=((b[0] + b[2]) / 2, 0))

    def ring(coords):
        coords = list(coords)[:-1]
        out = []
        for i, p in enumerate(coords):
            q = coords[(i + 1) % len(coords)]
            out.append((p[0] + rnd.uniform(-jitter, jitter), p[1] + rnd.uniform(-jitter, jitter)))
            L = math.hypot(q[0] - p[0], q[1] - p[1])
            k = int(L // step)
            if k >= 2:
                nx, ny = -(q[1] - p[1]) / L, (q[0] - p[0]) / L
                for t in range(1, k):
                    f = t / k
                    off = rnd.uniform(-wave, wave)
                    out.append((p[0] + (q[0] - p[0]) * f + nx * off, p[1] + (q[1] - p[1]) * f + ny * off))
        return out

    polys = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    res = []
    for pg in polys:
        pg = pg.simplify(0.6)
        res.append(Polygon(ring(pg.exterior.coords), [ring(r.coords) for r in pg.interiors]).buffer(0))
    return unary_union(res)


def to_contours(geom):
    """Shapely geometry -> contours of ('M'|'L', point) ops, as fontfile.py expects."""
    polys = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    out = []
    for pg in polys:
        for r in [pg.exterior] + list(pg.interiors):
            c = list(r.coords)[:-1]
            out.append([('M', c[0])] + [('L', p) for p in c[1:]])
    return out

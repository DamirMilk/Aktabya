"""Turns a painting into what a Departure window needs: <name>.webp, and <name>-map.png, which says how
it moves. Map: red and green the way the paint flows (128 is still, y up), blue how near it is.

    python tools/pictures/bake.py nebula <painting> gargantuan-nebula
    python tools/pictures/bake.py earth  <painting> earth

nebula: the flow follows the brush strokes (structure tensor), away from the dark gap in the middle.
earth:  clouds drift down from the limb, a cyclone turns; the numbers below are for that one painting.
Needs numpy, scipy and Pillow.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

N = 512
OUT = Path(__file__).resolve().parents[2] / 'public/pictures/departure'


def nebula(rgb):
    y, x = np.mgrid[0:N, 0:N] / (N - 1) * 2 - 1
    y = -y
    lum = rgb @ [0.3, 0.6, 0.1]
    gy, gx = np.gradient(blur(lum, 1.2))
    gy = -gy
    xx, yy, xy = (blur(a, 7) for a in (gx * gx, gy * gy, gx * gy))
    along = 0.5 * np.arctan2(2 * xy, xx - yy) + np.pi / 2
    sure = np.sqrt((xx - yy) ** 2 + 4 * xy**2) / (xx + yy + 1e-7)
    fx, fy = np.cos(along), np.sin(along)
    r = np.hypot(x, y) + 1e-3
    # A stroke has no front or back: it flows outwards and round, whichever way is nearer.
    ox, oy = x / r - 0.6 * y / r, y / r + 0.6 * x / r
    sign = np.tanh(3 * (fx * ox + fy * oy)) * sure
    fx, fy = blur(fx * sign + 0.25 * ox, 5), blur(fy * sign + 0.25 * oy, 5)
    near = np.clip(0.85 * r**1.3 + 0.35 * blur(lum, 12), 0, 1)
    return fx, fy, blur(near, 10)


def earth(rgb):
    y, x = np.mgrid[0:N, 0:N] / (N - 1)  # y down, 0-1
    # The limb: a circle through three points on it.
    (ax, ay), (bx, by), (cx, cy) = [(0, 0.414), (0.642, 0.3297), (1, 0.361)]
    d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    ux = ((ax**2 + ay**2) * (by - cy) + (bx**2 + by**2) * (cy - ay) + (cx**2 + cy**2) * (ay - by)) / d
    uy = ((ax**2 + ay**2) * (cx - bx) + (bx**2 + by**2) * (ax - cx) + (cx**2 + cy**2) * (bx - ax)) / d
    radius = np.hypot(ax - ux, ay - uy)
    below = np.clip((radius - np.hypot(x - ux, y - uy)) / 0.6, 0, 1)
    fx, fy = (x - ux) * 0.5 * below, below * 1.0
    # The cyclone, turning anticlockwise as seen.
    sx, sy = x - 0.725, (y - 0.69) * 1.3
    s = np.hypot(sx, sy)
    k = np.exp(-((s / 0.15) ** 2))
    fx = fx * (1 - k) + k * sy / 0.12
    fy = fy * (1 - k) - k * sx / 0.12
    return blur(fx, 3), blur(-fy, 3), blur(below, 3)


kind, source, name = sys.argv[1:]
picture = Image.open(source).convert('RGB')
small = np.asarray(picture.resize((N, N), Image.LANCZOS)) / 255
fx, fy, near = {'nebula': nebula, 'earth': earth}[kind](small)
most = np.percentile(np.hypot(fx, fy), 99.5)
pack = lambda f: np.clip(128 + 127 * f / most, 1, 255)
data = np.stack([pack(fx), pack(fy), near * 255], -1).round().astype(np.uint8)
OUT.mkdir(parents=True, exist_ok=True)
picture.save(OUT / f'{name}.webp', quality=90, method=6)
Image.fromarray(data).save(OUT / f'{name}-map.png', optimize=True)
for f in (f'{name}.webp', f'{name}-map.png'):
    print(f, (OUT / f).stat().st_size // 1024, 'KB')

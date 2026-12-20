"""Draw glyphs from a font big, with a 50-unit grid, to measure them."""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from PIL import Image, ImageDraw, ImageChops
from render import flat
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); names = sys.argv[3].split(',')
S = 0.5; W = sum(gs[n].width for n in names) * S + 100; H = 1100 * S + 60
im = Image.new('RGB', (int(W), int(H)), (0, 0, 0)); d = ImageDraw.Draw(im)
base = 60 + 850 * S
for u in range(-200, 901, 50):
    y = base - u * S; d.line([(0, y), (W, y)], fill=(60, 60, 60) if u % 100 else (110, 110, 110))
x = 50
for n in names:
    for u in range(0, gs[n].width + 1, 50):
        d.line([(x + u * S, 0), (x + u * S, H)], fill=(40, 40, 40))
    rec = RecordingPen(); gs[n].draw(rec)
    g = Image.new('1', im.size, 0)
    for p in flat(rec):
        m = Image.new('1', im.size, 0); ImageDraw.Draw(m).polygon([(x + px * S, base - py * S) for px, py in p], fill=1)
        g = ImageChops.logical_xor(g, m)
    im.paste((230, 230, 230), mask=g)
    d.text((x, 5), n, fill=(255, 80, 80))
    x += gs[n].width * S
d.line([(0, base), (W, base)], fill=(255, 0, 0)); d.line([(0, base - 700 * S), (W, base - 700 * S)], fill=(0, 160, 255))
im.save(sys.argv[2])

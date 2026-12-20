"""Render text with a font file through HarfBuzz shaping; draw outlines with PIL."""
import sys, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from PIL import Image, ImageDraw

def flat(rec, steps=12):
    polys, cur, start = [], [], None
    for op, args in rec.value:
        if op == 'moveTo': cur = [args[0]]
        elif op == 'lineTo': cur.append(args[0])
        elif op == 'curveTo':
            p0 = cur[-1]; (p1, p2, p3) = args
            for i in range(1, steps + 1):
                t = i / steps; u = 1 - t
                cur.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
        elif op == 'qCurveTo':
            for a in args: cur.append(a)
        elif op in ('closePath', 'endPath'): polys.append(cur); cur = []
    return polys

class Font:
    def __init__(self, path):
        blob = hb.Blob.from_file_path(path)
        self.hbfont = hb.Font(hb.Face(blob))
        self.tt = TTFont(path); self.gs = self.tt.getGlyphSet(); self.order = self.tt.getGlyphOrder()
    def shape(self, text, features=None):
        buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
        hb.shape(self.hbfont, buf, features or {})
        return [(self.order[i.codepoint], p.x_advance, p.x_offset, p.y_offset) for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

def render(lines, out, width=2400, pad=60, bg=(0,0,0), fg=(255,255,255)):
    """lines: list of (Font, text, px_size, features)"""
    SS = 3
    heights = [int(sz * 1.35) for _, _, sz, _ in lines]
    H = sum(heights) + 2 * pad
    im = Image.new('L', (width * SS, H * SS), 0); d = ImageDraw.Draw(im)
    y = pad
    for (font, text, sz, feats), lh in zip(lines, heights):
        s = sz / 1000 * SS; x = pad * SS; base = (y + sz * 0.95) * SS
        for name, adv, xo, yo in font.shape(text, feats):
            rec = RecordingPen(); font.gs[name].draw(rec)
            polys = [[(x + (px + xo) * s, base - (py + yo) * s) for px, py in p] for p in flat(rec) if len(p) > 2]
            if polys:
                from PIL import ImageChops
                xs = [q[0] for p in polys for q in p]; ys = [q[1] for p in polys for q in p]
                x0, y0 = int(min(xs)) - 2, int(min(ys)) - 2; x1, y1 = int(max(xs)) + 3, int(max(ys)) + 3
                glyph = Image.new('1', (x1 - x0, y1 - y0), 0)
                for p in polys:
                    m = Image.new('1', glyph.size, 0); ImageDraw.Draw(m).polygon([(a - x0, b - y0) for a, b in p], fill=1)
                    glyph = ImageChops.logical_xor(glyph, m)
                region = im.crop((x0, y0, x1, y1))
                im.paste(ImageChops.lighter(region, glyph.convert('L').point(lambda v: 255 if v else 0)), (x0, y0))
            x += adv * s
        y += lh
    im = im.resize((width, H), Image.LANCZOS)
    rgb = Image.composite(Image.new('RGB', im.size, fg), Image.new('RGB', im.size, bg), im)
    rgb.save(out)

if __name__ == '__main__':
    f = Font(sys.argv[1])
    render([(f, 'AKTABYA', 300, None), (f, '\ue000 AKTABYA', 160, None), (f, 'BABY KAT TAKY YAK', 120, None)], sys.argv[2])

"""Genera los PNG/ICO de KAZE a partir del mismo trazado que assets/icon.svg.
Uso: python scripts/make_icon.py
Requiere Pillow. El SVG es la fuente de diseño; este script produce el icono de Windows.
"""
from PIL import Image, ImageDraw
import os
import math

OUT = os.path.join(os.path.dirname(__file__), "..", "assets")
os.makedirs(OUT, exist_ok=True)
S = 2  # supersampling
W = 512 * S

def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))

def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def cubic(p0, p1, p2, p3, n=36):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t**3*p3[0]
        y = mt**3*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t**3*p3[1]
        pts.append((x * S, y * S))
    return pts

def draw_path(draw, segments, color_a, color_b, width):
    # segments: list of callables returning absolute logical points already
    all_pts = []
    for seg in segments:
        all_pts.extend(seg)
    w = int(width * S)
    r = w / 2
    for i in range(len(all_pts) - 1):
        p, q = all_pts[i], all_pts[i+1]
        t = (i / max(1, len(all_pts) - 2))
        col = lerp(color_a, color_b, t)
        draw.line([p, q], fill=col, width=w)
        draw.ellipse([p[0]-r, p[1]-r, p[0]+r, p[1]+r], fill=col)

# 1. Fondo con gradiente y máscara redondeada
bg_a, bg_b = hex_rgb("#fbfdfc"), hex_rgb("#bfd9df")
bg = Image.new("RGBA", (W, W), (0, 0, 0, 0))
px = bg.load()
for y in range(W):
    ty = y / (W - 1)
    for x in range(W):
        tx = x / (W - 1)
        t = max(0.0, min(1.0, 0.45 * tx + 0.55 * ty))
        col = lerp(bg_a, bg_b, t)
        px[x, y] = (col[0], col[1], col[2], 255)
mask = Image.new("L", (W, W), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([28*S, 28*S, 484*S, 484*S], radius=132*S, fill=255)
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
img.paste(bg, (0, 0), mask)

# 2. Brillo superior izquierdo + borde de cristal
glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
for i in range(180):
    rr = (360 - i * 1.6) * S
    alpha = int(46 * (1 - i / 180) ** 1.6)
    cx, cy = 190 * S, 130 * S
    gd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(255, 255, 255, alpha))
glow.putalpha(Image.composite(glow.getchannel("A"), Image.new("L", (W, W), 0), mask))
img = Image.alpha_composite(img, glow)
d = ImageDraw.Draw(img)
d.rounded_rectangle([34*S, 34*S, 478*S, 478*S], radius=126*S, outline=(255, 255, 255, 225), width=8*S)

# 3. Trazos de viento
c1, c2 = hex_rgb("#234f5c"), hex_rgb("#74b3c2")
c3, c4 = hex_rgb("#4f7b6a"), hex_rgb("#82ac99")
def line_seg(a, b, n=18):
    return [((a[0] + (b[0]-a[0]) * i / n) * S, (a[1] + (b[1]-a[1]) * i / n) * S) for i in range(n + 1)]

p1 = line_seg((122, 174), (286, 174)) + cubic((286, 174), (332, 174), (352, 140), (334, 116)) + cubic((334, 116), (320, 98), (290, 102), (280, 124))
p2 = line_seg((112, 256), (366, 256)) + cubic((366, 256), (410, 256), (424, 296), (400, 320)) + cubic((400, 320), (380, 340), (348, 330), (342, 304))
p3 = line_seg((150, 338), (276, 338)) + cubic((276, 338), (308, 338), (320, 364), (304, 382)) + cubic((304, 382), (290, 398), (262, 394), (254, 374))

draw_path(d, [p1], c1, c2, 38)
draw_path(d, [p2], c1, c2, 38)
draw_path(d, [p3], c3, c4, 38)

# 4. Semilla / destello
def circle(draw, x, y, r, fill):
    draw.ellipse([(x-r)*S, (y-r)*S, (x+r)*S, (y+r)*S], fill=fill)
circle(d, 384, 136, 15, hex_rgb("#7cb6c2") + (255,))
circle(d, 360, 164, 6, hex_rgb("#a8cfd6") + (220,))

final = img.resize((512, 512), Image.LANCZOS)
final.save(os.path.join(OUT, "icon-512.png"))
final.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "icon-256.png"))
sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)]
final.save(os.path.join(OUT, "icon.ico"), format="ICO", sizes=sizes)
print("iconos generados en", os.path.abspath(OUT))

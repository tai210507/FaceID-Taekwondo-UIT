# Builds the desktop app icon (glass style) from apps/web/public/logo.png:
# logo colour -> pure white, logo white -> transparent, on a cyan-to-blue squircle.
# Writes the same artwork for every OS: icon.png (Linux), icon.ico (Windows), icon.iconset (macOS).
# Run from anywhere: python apps/desktop/scripts/make-icon.py   (needs Pillow)
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
LOGO = ROOT.parent / "web" / "public" / "logo.png"

S = 2048  # supersampled canvas, downscaled to 1024 at the end
BODY = int(S * 824 / 1024)  # macOS icon grid: 824 px body inside 1024 canvas
PAD = (S - BODY) // 2
TOP, BOTTOM = (82, 214, 240), (8, 92, 178)  # light cyan / deep blue sampled from the logo


def squircle_mask(size: int) -> Image.Image:
    # Superellipse |x|^5 + |y|^5 = 1, the shape macOS app icons use.
    n, r = 5.0, size / 2
    pts = []
    for i in range(720):
        t = 2 * math.pi * i / 720
        c, s = math.cos(t), math.sin(t)
        pts.append((r + r * math.copysign(abs(c) ** (2 / n), c), r + r * math.copysign(abs(s) ** (2 / n), s)))
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m


def vertical(size: int, top, bottom) -> Image.Image:
    col = Image.new("RGB", (1, 256))
    for y in range(256):
        f = y / 255
        col.putpixel((0, y), tuple(round(a + (b - a) * f) for a, b in zip(top, bottom)))
    return col.resize((size, size), Image.BICUBIC)


def glyph(size: int) -> Image.Image:
    # Alpha = how coloured the pixel is: blue strokes stay, white/grey parts drop out.
    src = Image.open(LOGO).convert("RGBA")
    r, g, b, a = src.split()
    chroma = ImageChops.subtract(ImageChops.lighter(ImageChops.lighter(r, g), b), ImageChops.darker(ImageChops.darker(r, g), b))
    alpha = ImageChops.multiply(a, chroma.point(lambda v: min(255, max(0, (v - 40) * 255 // 80))))
    out = Image.new("RGBA", src.size, (255, 255, 255, 0))
    out.putalpha(alpha)
    return out.resize((size, size), Image.LANCZOS)


mask = squircle_mask(BODY)
body = Image.new("RGBA", (BODY, BODY))
body.paste(vertical(BODY, TOP, BOTTOM), (0, 0))

# Glass: soft sheen over the top half, then a bright rim that fades toward the bottom.
sheen = Image.new("RGBA", (BODY, BODY), (255, 255, 255, 0))
# 255->0 gradient remapped so the sheen is strongest at the top and gone by the middle.
sheen.putalpha(vertical(BODY, (255,), (0,)).convert("L").point(lambda v: max(0, 2 * v - 255) * 80 // 255))
body = Image.alpha_composite(body, sheen)

g = glyph(int(BODY * 0.74))
shadow = Image.new("RGBA", g.size, (0, 40, 90, 0))
shadow.putalpha(g.getchannel("A").point(lambda v: v * 70 // 255))
shadow = shadow.filter(ImageFilter.GaussianBlur(S / 160))
off = (BODY - g.width) // 2
body.alpha_composite(shadow, (off, off + S // 200))
body.alpha_composite(g, (off, off))

rim_w = max(4, BODY // 55)  # thick bright edge line
inner = squircle_mask(BODY - 2 * rim_w)
rim = mask.copy()
rim.paste(0, (rim_w, rim_w), inner)
# Light hits the top-left and bottom-right corners and fades out toward the other two.
diag = Image.new("L", (256, 256))
diag.putdata([round(180 * (abs(x + y - 255) / 255) ** 1.5) for y in range(256) for x in range(256)])
rim = ImageChops.multiply(rim, diag.resize((BODY, BODY), Image.BICUBIC))
body.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (BODY, BODY), "white").split(), rim)))
body.putalpha(ImageChops.multiply(body.getchannel("A"), mask))

canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
drop = Image.new("RGBA", (S, S), (0, 20, 50, 0))
drop.paste((0, 20, 50, 90), (PAD, PAD + S // 80), mask)
canvas = Image.alpha_composite(canvas, drop.filter(ImageFilter.GaussianBlur(S / 80)))
canvas.alpha_composite(body, (PAD, PAD))
icon = canvas.resize((1024, 1024), Image.LANCZOS)

icon.resize((256, 256), Image.LANCZOS).save(ASSETS / "icon.png")
# Electrobun rejects Windows icon entries above 256 px.
icon.save(ASSETS / "icon.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
iconset = ASSETS / "icon.iconset"
iconset.mkdir(exist_ok=True)
for s in (16, 32, 128, 256, 512):
    icon.resize((s, s), Image.LANCZOS).save(iconset / f"icon_{s}x{s}.png")
    icon.resize((s * 2, s * 2), Image.LANCZOS).save(iconset / f"icon_{s}x{s}@2x.png")

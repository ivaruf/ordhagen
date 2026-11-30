#!/usr/bin/env python3
"""Generate the Ordhagen icon set.

    python3 tools/make-icons.py

Writes icons/icon-192.png, icon-512.png, icon-180.png and
icon-maskable-512.png. Requires Pillow; no network, no fonts, no external
assets. The script is the source of truth, not the PNGs (hub CLAUDE.md §4).

THE MOTIF: a word that grows. One of the game's cream letter tiles - bevelled,
lit from the upper left, a bold O for Ordhagen pressed into it, the letter
drawn as two ellipses rather than set in a font - stands on the leaf-green of
the garden, and out of its top edge a sprout has come up: two leaves, and a
flower with lilac petals behind, rose in front and a sun-gold heart, the same
flower that blooms in the opening sting. A sparkle beside it. At 24 px what
survives is a pink flower over a cream square on green, which is the game.

Palette by DESIGN.md §2's names: leaf, leaf-dark, leaf-deep, cream, ink,
rose, sun, lilac.

Opaque to its corners (iOS paints transparent pixels black and a maskable
icon must fill its frame). The maskable copy draws the same picture smaller,
inside the 80 % safe circle. Rendered 4x and downsampled with LANCZOS; soft
shadows are blurred copies under the sharp shapes.
"""

import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")
LEAF = (95, 158, 58)
LEAF_LIGHT = (128, 190, 82)
LEAF_DARK = (63, 122, 42)
LEAF_DEEP = (36, 70, 26)
CREAM = (251, 243, 220)
CREAM_LIT = (255, 253, 244)
CREAM_EDGE = (204, 184, 138)
INK = (47, 59, 31)
ROSE = (232, 87, 122)
ROSE_DEEP = (176, 44, 76)
ROSE_TIP = (252, 184, 200)
SUN = (245, 197, 66)
SUN_DEEP = (196, 134, 26)
LILAC = (167, 130, 216)
LILAC_DEEP = (111, 74, 168)
LILAC_TIP = (220, 202, 244)
SS = 4
LIGHT = math.radians(-135)  # the light comes from the upper left


def blend(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def ellipse_poly(cx, cy, rx, ry, rot, n=64):
    c, s = math.cos(rot), math.sin(rot)
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        pts.append((cx + x * c - y * s, cy + x * s + y * c))
    return pts


def leaf_poly(bx, by, ang, length, width, n=40):
    """A leaf from its base along angle ang: pointed at both ends, widest past the middle."""
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    left, right = [], []
    for i in range(n + 1):
        s = i / n
        hw = width / 2 * math.sin(math.pi * s) ** 0.8 * (0.6 + 0.4 * s if s < 0.6 else 1)
        px, py = bx + dx * length * s, by + dy * length * s
        left.append((px + nx * hw, py + ny * hw))
        right.append((px - nx * hw, py - ny * hw))
    return left + right[::-1], left, right


def quad(p0, p1, p2, n=40):
    return [
        (
            (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
        )
        for t in (i / n for i in range(n + 1))
    ]


def soft(img, mask_draw, color, blur, alpha=255):
    """Paste a colour through a blurred mask drawn by mask_draw(ImageDraw)."""
    m = Image.new("L", img.size, 0)
    mask_draw(ImageDraw.Draw(m))
    m = m.filter(ImageFilter.GaussianBlur(blur))
    if alpha != 255:
        m = m.point(lambda v: v * alpha // 255)
    img.paste(Image.new("RGB", img.size, color), (0, 0), m)


def motif(size, safe):
    S = size * SS
    c = S / 2
    k = S * safe  # the picture's own size inside the safe zone

    def P(u, v):
        return (c + (u - 0.5) * k, c + (v - 0.5) * k)

    # The garden: leaf green, sunlit in the upper left, deeper towards the corners.
    img = Image.new("RGB", (S, S), LEAF_DARK)
    soft(img, lambda d: d.ellipse([-S * 0.25, -S * 0.25, S * 1.05, S * 1.05], fill=255), LEAF, S * 0.14)
    soft(img, lambda d: d.ellipse([-S * 0.2, -S * 0.2, S * 0.6, S * 0.6], fill=255), LEAF_LIGHT, S * 0.12)
    # A soft warm light behind the flower, so it stands off the green.
    fx, fy = P(0.47, 0.235)
    soft(img, lambda d: d.ellipse([fx - k * 0.27, fy - k * 0.27, fx + k * 0.27, fy + k * 0.27], fill=255), (214, 236, 168), k * 0.08, 150)

    # The tile's shadow, thrown down and to the right.
    t0, t1 = P(0.28, 0.48), P(0.72, 0.92)
    rad = k * 0.075
    sh = k * 0.025
    soft(img, lambda d: d.rounded_rectangle([t0[0] + sh, t0[1] + sh * 1.4, t1[0] + sh, t1[1] + sh * 1.4], radius=rad, fill=255), LEAF_DEEP, k * 0.025, 200)

    d = ImageDraw.Draw(img, "RGBA")

    # The stem, coming up out of the tile's top edge (drawn first, so the
    # tile covers its foot), and its two leaves.
    stem = quad(P(0.53, 0.52), P(0.58, 0.38), P(0.47, 0.27))
    w = max(2, int(k * 0.034))
    d.line(stem, fill=LEAF_DEEP, width=w + int(k * 0.01), joint="curve")
    d.line(stem, fill=LEAF_DARK, width=w, joint="curve")
    d.line([(x - w * 0.22, y) for x, y in stem], fill=(150, 205, 105), width=max(1, int(w * 0.3)), joint="curve")
    for side, (u, v) in ((-1, (0.549, 0.47)), (1, (0.556, 0.445))):
        bx, by = P(u, v)
        ang = math.radians(-90 + side * 66)
        poly, left, right = leaf_poly(bx, by, ang, k * 0.16, k * 0.08)
        d.polygon(poly, fill=LEAF)
        # The half turned from the light is darker.
        shade = right if side > 0 else left
        d.polygon(shade + [(bx, by)], fill=LEAF_DARK + (150,))
        d.line([(bx, by), (bx + math.cos(ang) * k * 0.16, by + math.sin(ang) * k * 0.15)], fill=(196, 231, 150, 200), width=max(1, int(k * 0.008)))
        d.line(poly + [poly[0]], fill=LEAF_DEEP + (170,), width=max(1, int(k * 0.006)))

    # The tile: a darker edge, a lit rim up and left, the face, a sheen.
    b = k * 0.02
    d.rounded_rectangle([t0[0], t0[1], t1[0], t1[1]], radius=rad, fill=CREAM_EDGE)
    d.rounded_rectangle([t0[0], t0[1], t1[0] - b, t1[1] - b], radius=rad, fill=CREAM_LIT)
    d.rounded_rectangle([t0[0] + b * 0.7, t0[1] + b * 0.7, t1[0] - b * 1.2, t1[1] - b * 1.2], radius=rad * 0.85, fill=CREAM)
    soft(img, lambda dd: dd.ellipse([t0[0] + k * 0.04, t0[1] + k * 0.03, t0[0] + k * 0.24, t0[1] + k * 0.13], fill=255), (255, 255, 255), k * 0.03, 150)
    d = ImageDraw.Draw(img, "RGBA")

    # The letter: a bold O, thick at the sides and thin at top and bottom,
    # pressed into the tile (a light edge below and right of the ink).
    ox, oy = (t0[0] + t1[0] - b * 0.5) / 2, (t0[1] + t1[1] - b * 0.5) / 2
    O = Image.new("L", img.size, 0)
    od = ImageDraw.Draw(O)
    od.ellipse([ox - k * 0.13, oy - k * 0.135, ox + k * 0.13, oy + k * 0.135], fill=255)
    od.ellipse([ox - k * 0.064, oy - k * 0.089, ox + k * 0.064, oy + k * 0.089], fill=0)
    lift = int(k * 0.007)
    img.paste(Image.new("RGB", img.size, (255, 255, 250)), (lift, lift), O)
    img.paste(Image.new("RGB", img.size, INK), (0, 0), O)
    d = ImageDraw.Draw(img, "RGBA")

    # The flower: eight lilac petals behind, eight rose in front, a sun-gold heart.
    def ring(n, off, length, width, base, mid, tip, shadow=False):
        for i in range(n):
            a = -math.pi / 2 + (i + off) * 2 * math.pi / n
            r0 = k * 0.02
            mx, my = fx + math.cos(a) * (r0 + length / 2), fy + math.sin(a) * (r0 + length / 2)
            if shadow:
                d.polygon(ellipse_poly(mx + k * 0.01, my + k * 0.014, length / 2, width / 2, a), fill=(60, 15, 35, 70))
                continue
            d.polygon(ellipse_poly(mx, my, length / 2, width / 2, a), fill=base)
            # Lighter towards the tip, in two steps.
            tx, ty = fx + math.cos(a) * (r0 + length * 0.6), fy + math.sin(a) * (r0 + length * 0.6)
            d.polygon(ellipse_poly(tx, ty, length * 0.38, width * 0.44, a), fill=mid)
            ux, uy = fx + math.cos(a) * (r0 + length * 0.75), fy + math.sin(a) * (r0 + length * 0.75)
            d.polygon(ellipse_poly(ux, uy, length * 0.2, width * 0.34, a), fill=tip + (150,))
            # Veins, then the light: brighter facing the upper left, shaded away from it.
            for f in (-0.18, 0, 0.18):
                ex = fx + math.cos(a + f * 0.5) * (r0 + length * 0.85)
                ey = fy + math.sin(a + f * 0.5) * (r0 + length * 0.85)
                d.line([(fx + math.cos(a) * r0 * 2, fy + math.sin(a) * r0 * 2), (ex, ey)], fill=base[:3] + (70,), width=max(1, int(k * 0.004)))
            lit = math.cos(a - LIGHT)
            veil = (255, 255, 255, int(70 * lit)) if lit > 0 else (40, 0, 20, int(-60 * lit))
            d.polygon(ellipse_poly(mx, my, length / 2, width / 2, a), fill=veil, outline=base[:3] + (140,))

    ring(8, 0.5, k * 0.152, k * 0.088, LILAC_DEEP, LILAC, LILAC_TIP)
    ring(8, 0, k * 0.13, k * 0.078, ROSE_DEEP, ROSE, ROSE_TIP, shadow=True)
    ring(8, 0, k * 0.13, k * 0.078, ROSE_DEEP, ROSE, ROSE_TIP)
    rc = k * 0.055
    d.ellipse([fx - rc + k * 0.006, fy - rc + k * 0.009, fx + rc + k * 0.006, fy + rc + k * 0.009], fill=(60, 15, 35, 80))
    d.ellipse([fx - rc, fy - rc, fx + rc, fy + rc], fill=SUN_DEEP)
    d.ellipse([fx - rc * 0.92, fy - rc * 0.94, fx + rc * 0.84, fy + rc * 0.82], fill=SUN)
    n = 60
    for j in range(1, n):
        r = rc * 0.78 * math.sqrt(j / n)
        a = j * 2.39996
        x, y = fx + math.cos(a) * r - rc * 0.04, fy + math.sin(a) * r - rc * 0.04
        s = rc * (0.035 + 0.035 * math.sqrt(j / n))
        d.ellipse([x - s, y - s, x + s, y + s], fill=(150, 90, 12, 150))
    d.ellipse([fx - rc * 0.62, fy - rc * 0.66, fx - rc * 0.12, fy - rc * 0.36], fill=(255, 255, 255, 110))

    # A sparkle up and to the right of the flower.
    sx, sy = P(0.76, 0.14)
    sr = k * 0.05
    soft(img, lambda dd: dd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=255), (255, 248, 210), sr * 0.4, 160)
    d = ImageDraw.Draw(img, "RGBA")
    star = []
    for i in range(8):
        a = i * math.pi / 4 - math.pi / 2
        r = sr if i % 2 == 0 else sr * 0.22
        star.append((sx + math.cos(a) * r, sy + math.sin(a) * r))
    d.polygon(star, fill=(255, 253, 240))

    return img.resize((size, size), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    for size, name, safe in [
        (192, "icon-192.png", 1.0),
        (512, "icon-512.png", 1.0),
        (180, "icon-180.png", 1.0),
        (512, "icon-maskable-512.png", 0.76),
    ]:
        motif(size, safe).save(os.path.join(OUT, name), optimize=True)
        print("wrote", name)


if __name__ == "__main__":
    main()

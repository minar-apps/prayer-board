#!/usr/bin/env python3
"""Render the app icon from public/icon-192.svg's design (same design, no
redesign) as PNGs, plus the 1024x500 Play feature graphic.

The SVG is simple vector shapes, reproduced exactly in PIL:
  - rounded-square background #062c33, radius 36/192
  - inner gold rounded-rect border #e3b952, stroke 4, inset 12, radius 26
  - dome #0a3d45 with gold #f0cc6b stroke 5 (cubic beziers from the SVG path)
  - gold crescent #f3d274 + small gold dot
Run: python3 scripts/render-play-assets.py
Outputs: public/icons/icon-512.png, public/icons/icon-192.png,
  android launcher mipmaps, docs/play-store/feature-graphic-1024x500.png
"""
import math
from PIL import Image, ImageDraw, ImageFont

TEAL = (0x06, 0x2C, 0x33, 255)
DOME = (0x0A, 0x3D, 0x45, 255)
GOLD = (0xE3, 0xB9, 0x52, 255)
GOLD_LIGHT = (0xF0, 0xCC, 0x6B, 255)
CRESCENT = (0xF3, 0xD2, 0x74, 255)

SERIF_BOLD = "/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def cubic(p0, p1, p2, p3, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def draw_icon(size):
    """Draw the icon at `size` px, in a 192-unit coordinate space scaled up."""
    S = size / 192.0
    # supersample 4x for smooth edges
    SS = 4
    img = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def sc(v):
        return v * S * SS

    # background rounded square, radius 36
    d.rounded_rectangle([0, 0, size * SS - 1, size * SS - 1], radius=sc(36), fill=TEAL)
    # inner gold border, inset 12, radius 26, stroke 4
    d.rounded_rectangle([sc(12), sc(12), sc(180), sc(180)], radius=sc(26),
                        outline=GOLD, width=max(1, round(sc(4))))
    # dome path: M96 36 C78 60 44 68 44 102 L44 156 L148 156 L148 102 C148 68 114 60 96 36 Z
    left = cubic((96, 36), (78, 60), (44, 68), (44, 102))
    right = cubic((148, 102), (148, 68), (114, 60), (96, 36))
    dome = [(sc(x), sc(y)) for x, y in left]
    dome += [(sc(44), sc(156)), (sc(148), sc(156))]
    dome += [(sc(x), sc(y)) for x, y in right]
    d.polygon(dome, fill=DOME)
    # gold stroke along the dome outline
    outline = [(sc(x), sc(y)) for x, y in left + [(44, 156), (148, 156)] + right]
    d.line(outline, fill=GOLD_LIGHT, width=max(1, round(sc(5))), joint="curve")
    # crescent: gold disc r22 at (104,100), dome-coloured disc r17 offset right
    d.ellipse([sc(104 - 22), sc(100 - 22), sc(104 + 22), sc(100 + 22)], fill=CRESCENT)
    d.ellipse([sc(112 - 17), sc(100 - 17), sc(112 + 17), sc(100 + 17)], fill=DOME)
    # small gold dot
    d.ellipse([sc(112 - 4), sc(96 - 4), sc(112 + 4), sc(96 + 4)], fill=CRESCENT)

    return img.resize((size, size), Image.LANCZOS)


def feature_graphic(path):
    W, H = 1024, 500
    img = Image.new("RGBA", (W, H), TEAL)
    d = ImageDraw.Draw(img)
    # No watermark: flat minimal design (Musty's preference — no ornament).
    # thin gold frame (drawn after the watermark so it stays unbroken)
    d.rectangle([14, 14, W - 15, H - 15], outline=GOLD, width=3)
    # icon, left
    icon = draw_icon(300)
    img.paste(icon, (72, 100), icon)
    # title
    title_font = ImageFont.truetype(SERIF_BOLD, 64)
    sub_font = ImageFont.truetype(SERIF, 34)
    small_font = ImageFont.truetype(SANS, 24)
    d.text((420, 130), "Baitul Ghaff\u0101r", font=title_font, fill=(0xF3, 0xD2, 0x74, 255))
    d.text((420, 215), "3D Mosque Prayer Board", font=sub_font, fill=(255, 255, 255, 255))
    d.text((420, 275), "Prayer times \u00b7 Azan reminders \u00b7 Kleinburg, ON",
           font=small_font, fill=(0x9D, 0xB8, 0xBC, 255))
    d.line([(420, 330), (940, 330)], fill=GOLD, width=2)
    d.text((420, 350), "Fajr 6:30 AM  \u00b7  Zuhr 2:00 PM  \u00b7  Maghrib 4:55 PM",
           font=small_font, fill=(0xE3, 0xB9, 0x52, 255))
    img.save(path)
    print("wrote", path)


if __name__ == "__main__":
    import os
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs(os.path.join(root, "public/icons"), exist_ok=True)
    draw_icon(512).save(os.path.join(root, "public/icons/icon-512.png"))
    draw_icon(192).save(os.path.join(root, "public/icons/icon-192.png"))
    print("wrote public/icons/icon-512.png, icon-192.png")
    # Launcher mipmaps (replace Capacitor defaults with the real design).
    # Foreground: icon drawn on a full-bleed teal square (adaptive icon safe
    # zone: keep the dome inside the centre 66dp of the 108dp viewport).
    for density, px, fg in [("mdpi", 48, 108), ("hdpi", 72, 162),
                            ("xhdpi", 96, 216), ("xxhdpi", 144, 324),
                            ("xxxhdpi", 192, 432)]:
        mdir = os.path.join(root, "android/app/src/main/res/mipmap-" + density)
        draw_icon(px).save(os.path.join(mdir, "ic_launcher.png"))
        draw_icon(px).save(os.path.join(mdir, "ic_launcher_round.png"))
        fg_img = Image.new("RGBA", (fg, fg), TEAL)
        icon = draw_icon(int(fg * 0.66))
        fg_img.paste(icon, ((fg - icon.width) // 2, (fg - icon.height) // 2), icon)
        fg_img.save(os.path.join(mdir, "ic_launcher_foreground.png"))
        print("wrote mipmap-" + density)
    feature_graphic(os.path.join(root, "docs/play-store/feature-graphic-1024x500.png"))

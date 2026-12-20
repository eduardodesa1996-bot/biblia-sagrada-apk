#!/usr/bin/env python3
"""Gera os PNGs do app Android (ícone e splash) a partir do desenho da Bíblia.

Por que este script existe: os PNGs são binários e o fluxo de publicação
via GitHub não aceita binários — por isso eles NÃO ficam no repositório.
O GitHub Actions roda este script antes de compilar o APK.

Uso:  python3 scripts/generate-android-assets.py
      (roda a partir da raiz do repositório; precisa do Pillow: pip install pillow)
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

NAVY = (26, 43, 74, 255)
NAVY_DARK = (18, 32, 58, 255)
GOLD = (201, 162, 39, 255)
CREAM = (247, 245, 239, 255)
WHITE = (255, 255, 255, 255)


def draw_book(draw, cx, cy, w, h):
    """Desenha um livro aberto com uma cruz dourada, centrado em (cx, cy)."""
    x0, y0 = cx - w // 2, cy - h // 2
    x1, y1 = cx + w // 2, cy + h // 2
    draw.rounded_rectangle([x0, y0, x1, y1], radius=w // 10, fill=CREAM)
    draw.line([cx, y0, cx, y1], fill=GOLD, width=max(2, w // 18))
    # cruz
    t = max(3, w // 12)  # espessura da cruz
    ch, cw = h // 2, w // 3
    draw.rectangle([cx - t // 2, cy - ch // 2, cx + t // 2, cy + ch // 2], fill=NAVY)
    draw.rectangle([cx - cw // 2, cy - ch // 6, cx + cw // 2, cy - ch // 6 + t], fill=NAVY)


def draw_cross(draw, cx, cy, size, color=GOLD, width=None):
    t = width or max(3, size // 12)
    draw.rectangle([cx - t // 2, cy - size // 2, cx + t // 2, cy + size // 2], fill=color)
    draw.rectangle([cx - size // 3, cy - size // 6, cx + size // 3, cy - size // 6 + t], fill=color)


def launcher(size, round_icon=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if round_icon:
        d.ellipse([0, 0, size - 1, size - 1], fill=NAVY)
    else:
        d.rectangle([0, 0, size - 1, size - 1], fill=NAVY)
    draw_book(d, size // 2, size // 2, int(size * 0.62), int(size * 0.72))
    return img


def foreground(size):
    """Ícone adaptativo (fundo transparente, conteúdo na área segura central)."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    draw_book(d, size // 2, size // 2, int(size * 0.45), int(size * 0.52))
    return img


def splash(w, h):
    img = Image.new("RGB", (w, h), NAVY)
    d = ImageDraw.Draw(img)
    s = min(w, h)
    draw_cross(d, w // 2, h // 2 - s // 8, s // 4)
    try:
        font = ImageFont.truetype(
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", max(16, s // 12)
        )
        text = "Bíblia Sagrada"
        box = d.textbbox((0, 0), text, font=font)
        tw = box[2] - box[0]
        d.text(((w - tw) // 2, h // 2 + s // 8), text, font=font, fill=GOLD)
    except Exception:
        pass
    return img


def main():
    densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for dens, size in densities.items():
        folder = os.path.join(RES, f"mipmap-{dens}")
        os.makedirs(folder, exist_ok=True)
        launcher(size).save(os.path.join(folder, "ic_launcher.png"))
        launcher(size, round_icon=True).save(os.path.join(folder, "ic_launcher_round.png"))
        foreground(size * 9 // 4).save(os.path.join(folder, "ic_launcher_foreground.png"))

    splash_sizes = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (w, h) in splash_sizes.items():
        path = os.path.join(RES, folder)
        os.makedirs(path, exist_ok=True)
        splash(w, h).save(os.path.join(path, "splash.png"))

    print("Ícones e telas de abertura gerados em android/app/src/main/res/")


if __name__ == "__main__":
    main()

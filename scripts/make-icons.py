"""Generates the PWA icons into public/. Run: python3 -I scripts/make-icons.py"""
import os, sys
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
BG = (17, 17, 20)
A = (96, 165, 250)   # blue ring
B = (244, 114, 182)  # pink ring

def draw(size, pad_ratio):
    s = size * 4  # supersample
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    pad = s * pad_ratio
    inner = s - 2 * pad
    r = inner * 0.30
    w = max(2, int(inner * 0.085))
    cy = s / 2
    off = r * 0.62
    for cx, col in ((s / 2 - off, A), (s / 2 + off, B)):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=w)
    return img.resize((size, size), Image.LANCZOS)

def main():
    os.makedirs(os.path.join(ROOT, "icons"), exist_ok=True)
    draw(192, 0.10).save(os.path.join(ROOT, "icons", "icon-192.png"))
    draw(512, 0.10).save(os.path.join(ROOT, "icons", "icon-512.png"))
    draw(512, 0.22).save(os.path.join(ROOT, "icons", "maskable-512.png"))
    draw(180, 0.10).save(os.path.join(ROOT, "apple-touch-icon.png"))
    draw(48, 0.06).save(os.path.join(ROOT, "favicon.ico"), sizes=[(48, 48), (32, 32), (16, 16)])

if __name__ == "__main__":
    sys.exit(main())

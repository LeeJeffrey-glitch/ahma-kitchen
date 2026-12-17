#!/usr/bin/env python3
"""Combine the e2e screenshots into one contact sheet per storefront and screen.

Run after `node tests/e2e.mjs`:  python3 tools/contact_sheets.py
Output: docs/screenshots/<version>-<screen>.jpg
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tests" / "artifacts" / "screens"
OUT = ROOT / "docs" / "screenshots"
DESKTOP = ["1920x1080", "1536x864", "1440x900", "1366x768", "1280x720"]
SMALL = ["1024x768", "768x1024", "430x932", "390x844", "375x812", "360x800"]
SCREENS = ["01-home", "02-carousel", "03-menu", "04-customise", "05-cart", "06-checkout", "07-confirmation"]


def row(version, screen, sizes, height):
    tiles = []
    for vp in sizes:
        f = SRC / version / vp / f"{screen}.png"
        if not f.exists():
            continue
        im = Image.open(f).convert("RGB")
        im = im.resize((round(im.width * height / im.height), height), Image.LANCZOS)
        canvas = Image.new("RGB", (im.width, height + 26), "white")
        canvas.paste(im, (0, 26))
        ImageDraw.Draw(canvas).text((4, 6), vp, fill=(30, 30, 30))
        tiles.append(canvas)
    return tiles


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for version in ("v1", "v2"):
        for screen in SCREENS:
            rows = [row(version, screen, DESKTOP, 300), row(version, screen, SMALL, 420)]
            rows = [r for r in rows if r]
            if not rows:
                continue
            width = max(sum(t.width for t in r) + 12 * (len(r) - 1) for r in rows)
            height = sum(r[0].height for r in rows) + 16 * (len(rows) - 1)
            sheet = Image.new("RGB", (width, height), (238, 238, 238))
            y = 0
            for r in rows:
                x = 0
                for t in r:
                    sheet.paste(t, (x, y))
                    x += t.width + 12
                y += r[0].height + 16
            path = OUT / f"{version}-{screen}.jpg"
            sheet.save(path, "JPEG", quality=82, optimize=True)
            print(path.relative_to(ROOT), sheet.size)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Extract and prepare image assets from the original single-file HTML builds.

Reproducible: reads only originals/*.html and writes into public/.
Run:  python3 tools/extract_assets.py

Requires: Pillow, numpy, opencv-python-headless (only for hero arrow inpainting).

Source images found in the originals
  V1 img0  1254x1254 RGBA webp  2x2 sprite: specialty bowl, laksa bowl,
                                scallop mee sua bowl, wooden table (transparent)
  V1 img1   110x116  RGB  webp  grandma logo
  V2 img0  1536x1024 RGB  webp  full website mock-up screenshot (header, hero
                                copy, arrows and menu cards baked in). Only the
                                photographic regions are cropped out of it; all
                                UI is rebuilt in HTML/CSS.
"""
import base64
import io
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
SHARED = PUB / "shared" / "img"
V1 = PUB / "v1" / "assets"
V2 = PUB / "v2" / "assets"


def embedded(name):
    html = (ROOT / "originals" / name).read_text(encoding="utf-8")
    return [base64.b64decode(b) for b in re.findall(r"data:image/webp;base64,([A-Za-z0-9+/=]+)", html)]


def save_webp(img, path, lossless=False, quality=90):
    path.parent.mkdir(parents=True, exist_ok=True)
    if lossless:
        img.save(path, "WEBP", lossless=True, quality=100, method=6, exact=True)
    else:
        img.save(path, "WEBP", quality=quality, method=6, alpha_quality=100)
    print(f"  {path.relative_to(ROOT)}  {img.size[0]}x{img.size[1]}  {path.stat().st_size // 1024} KB")


def feather_mask(shape, rects, blur):
    """Union of rectangles (x0,y0,x1,y1) as a soft alpha mask."""
    h, w = shape
    m = Image.new("L", (w, h), 0)
    px = np.zeros((h, w), np.uint8)
    for x0, y0, x1, y1 in rects:
        px[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = 255
    m = Image.fromarray(px).filter(ImageFilter.GaussianBlur(blur))
    return m


def card_crop(src, box, scale=2):
    """Crop a photo region from the mock-up and upscale with Lanczos + mild
    unsharp mask (better than browser bilinear scaling of a tiny crop)."""
    c = src.crop(box)
    c = c.resize((c.width * scale, c.height * scale), Image.LANCZOS)
    return c.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))


def main():
    v1 = embedded("AhMaChiMian_V1.html")
    v2 = embedded("AhMaChiMian_V2.html")
    assert len(v1) == 2 and len(v2) == 1, "unexpected embedded image count"

    print("logo (original bytes, not re-encoded)")
    (SHARED / "logo.webp").write_bytes(v1[1])
    print("  public/shared/img/logo.webp")

    print("V1 sprite -> four transparent tiles (q94, lossless alpha)")
    sprite = Image.open(io.BytesIO(v1[0])).convert("RGBA")
    q = sprite.width // 2
    tiles = {
        "bowl-specialty": (0, 0),
        "bowl-laksa": (q, 0),
        "bowl-meesua": (0, q),
    }
    for name, (x, y) in tiles.items():
        save_webp(sprite.crop((x, y, x + q, y + q)), SHARED / f"{name}.webp", quality=94)
    save_webp(sprite.crop((q, q, 2 * q, 2 * q)), V1 / "table.webp", quality=94)

    print("V2 mock-up -> photographic regions only")
    shot = Image.open(io.BytesIO(v2[0])).convert("RGB")

    # 1) Remove the two arrow buttons that are baked into the photo.
    import cv2
    arr = cv2.cvtColor(np.array(shot), cv2.COLOR_RGB2BGR)
    mask = np.zeros(arr.shape[:2], np.uint8)
    for cx in (1411, 1475):
        cv2.circle(mask, (cx, 590), 30, 255, -1)
    clean = cv2.inpaint(arr, mask, 9, cv2.INPAINT_TELEA)
    clean = Image.fromarray(cv2.cvtColor(clean, cv2.COLOR_BGR2RGB))

    # 2) Hero: crop the photo area below the header line and above the
    #    porcelain trim. The baked-in headline/description/button live at
    #    x<560 (y<472) and x<385 (y<560); they are made fully transparent and the
    #    edge is feathered so the photo melts into the page background.
    X0, Y0, X1, Y1 = 290, 84, 1536, 645
    hero = clean.crop((X0, Y0, X1, Y1)).convert("RGBA")
    w, h = hero.size
    keep = [
        (560 - X0, 0, w, h),              # bowls + chopsticks
        (395 - X0, 478 - Y0, w, h),       # shophouse line art + chilli dish
        (300 - X0, 572 - Y0, w, h),       # low shophouses on the far left
    ]
    m = np.array(feather_mask((h, w), keep, 14)).astype(np.float32) / 255
    # Hard-exclude the baked-in headline ("...Yang" ends at x=552, the bowl rim
    # starts at x=557) and the red seal so no glyph fragments survive feathering.
    text = [(0, 0, 554 - X0, 270 - Y0), (450 - X0, 272 - Y0, 542 - X0, 364 - Y0)]
    m *= 1 - np.array(feather_mask((h, w), text, 1.2)).astype(np.float32) / 255
    # left-to-right fade over the shophouse illustration
    ramp = np.clip((np.arange(w) - 20) / 220, 0, 1)[None, :]
    # gentle fade at the top so the photo does not show a hard edge under the header
    top = np.clip(np.arange(h) / 18, 0, 1)[:, None]
    alpha = (m * ramp * top * 255).astype(np.uint8)
    hero.putalpha(Image.fromarray(alpha))
    save_webp(hero, V2 / "hero-yuanyang.webp", quality=92)

    # 3) Shophouse + chilli-dish vignette reused as the backdrop of the other
    #    hero slides (the bowls there come from the transparent V1 photography).
    SX0, SY0, SX1, SY1 = 300, 398, 832, 645
    shop = clean.crop((SX0, SY0, SX1, SY1)).convert("RGBA")
    w, h = shop.size
    keep = [(395 - SX0, 478 - SY0, w, h), (0, 572 - SY0, w, h)]
    m = np.array(feather_mask((h, w), keep, 10)).astype(np.float32) / 255
    # Colour-to-alpha: the beige paper becomes transparent, the blue ink stays,
    # so the drawing sits on any background without a visible rectangle.
    px = np.asarray(shop.convert("RGB")).astype(np.float32)
    bg = np.median(px[:40, :60].reshape(-1, 3), axis=0)          # paper colour of the photo
    ink = np.clip((bg[0] - px[..., 0]) / 150, 0, 1)                 # red channel drops on blue ink
    # Keep the chilli dish (and its soft shadow) as an opaque photographic patch.
    yy, xx = np.mgrid[0:h, 0:w]
    dcx, dcy, drx, dry = 718 - SX0, 470 - SY0, 96, 70
    dish = np.clip((1.0 - np.sqrt(((xx - dcx) / drx) ** 2 + ((yy - dcy) / dry) ** 2)) / 0.18, 0, 1)
    a = np.maximum(ink * m, dish)
    ramp = np.clip(np.arange(w) / 160, 0, 1)[None, :] * np.clip((w - np.arange(w)) / 70, 0, 1)[None, :]
    a = a * ramp
    # un-premultiply against the paper so semi-transparent ink keeps its colour
    safe = np.maximum(a, 1e-3)[..., None]
    rgb = np.clip((px - (1 - a[..., None]) * bg) / safe, 0, 255)
    rgb = np.where(a[..., None] > 0.02, rgb, px)
    shop = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), "RGBA")
    save_webp(shop, V2 / "shophouse.webp", quality=92)

    # 4) Menu card photos: inset 7px inside each card's rounded photo area so no
    #    card chrome or corner background is included.
    cards = {
        "card-fishball": (47, 760, 398, 930),
        "card-specialty": (425, 760, 755, 930),
        "card-laksa": (782, 760, 1113, 930),
        "card-meesua": (1139, 760, 1490, 930),
    }
    for name, box in cards.items():
        target = SHARED if name == "card-fishball" else V2
        save_webp(card_crop(clean, box), target / f"{name}.webp", quality=90)
    # Yuan Yang card from the (arrow-free) hero photography, 2:1
    save_webp(card_crop(clean, (655, 105, 1495, 525), scale=1), V2 / "card-yuanyang.webp", quality=88)


if __name__ == "__main__":
    main()

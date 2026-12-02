from pathlib import Path

from PIL import Image
import numpy as np

src = Path(r"C:\Users\Administrator\.cursor\projects\f-casino-bc-game\assets")
dst = Path(r"F:\casino\bc.game\public\img\games")
dst.mkdir(parents=True, exist_ok=True)

# src_name -> (out_name, threshold, feather) — None threshold means background plate
jobs = {
    "limbo-rocket.jpg": ("limbo-rocket.png", 18, 28),
    "limbo-flame.jpg": ("limbo-flame.png", 12, 36),
    "limbo-space-bg.jpg": ("limbo-space-bg.jpg", None, None),
    "limbo-explode.jpg": ("limbo-explode.png", 14, 40),
    "plinko-ball.jpg": ("plinko-ball.png", 16, 26),
    "plinko-peg.jpg": ("plinko-peg.png", 16, 24),
    "plinko-bucket.jpg": ("plinko-bucket.png", 14, 28),
    "plinko-board-bg.jpg": ("plinko-board-bg.jpg", None, None),
}


def to_rgba_knockout(im: Image.Image, thr: int, feather: int) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.asarray(rgba).astype(np.float32)
    rgb = arr[..., :3]
    lum = rgb.max(axis=2)
    alpha = np.clip((lum - thr) / max(feather, 1), 0, 1)
    out = arr.copy()
    out[..., 3] = alpha * 255
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def trim_transparent(im: Image.Image, pad: int = 8) -> Image.Image:
    alpha = im.split()[-1]
    bbox = alpha.getbbox()
    if not bbox:
        return im
    left, top, right, bottom = bbox
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(im.width, right + pad)
    bottom = min(im.height, bottom + pad)
    return im.crop((left, top, right, bottom))


for src_name, (out_name, thr, feather) in jobs.items():
    path = src / src_name
    if not path.exists():
        print("missing", path)
        continue
    im = Image.open(path)
    if thr is None:
        out = im.convert("RGB")
        # Keep web-friendly size for stage backgrounds
        out.thumbnail((1600, 1200), Image.Resampling.LANCZOS)
        out.save(dst / out_name, quality=90, optimize=True)
        print("bg", out_name, out.size)
    else:
        cut = to_rgba_knockout(im, thr, feather)
        cut = trim_transparent(cut, pad=10)
        # Cap sprite resolution for crisp UI without huge payloads
        cut.thumbnail((900, 900), Image.Resampling.LANCZOS)
        cut.save(dst / out_name, optimize=True)
        print("sprite", out_name, cut.size)

print("done")

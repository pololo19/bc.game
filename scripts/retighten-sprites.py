from pathlib import Path

import numpy as np
from PIL import Image

src_dir = Path(r"C:\Users\Administrator\.cursor\projects\f-casino-bc-game\assets")
dst_dir = Path(r"F:\casino\bc.game\public\img\games")

jobs = [
    ("limbo-flame.jpg", "limbo-flame.png", 10, 40),
    ("limbo-explode.jpg", "limbo-explode.png", 12, 42),
    ("plinko-ball.jpg", "plinko-ball.png", 14, 28),
    ("plinko-peg.jpg", "plinko-peg.png", 14, 26),
    ("plinko-bucket.jpg", "plinko-bucket.png", 12, 30),
]


def process(src_name: str, out_name: str, thr: int, feather: int) -> None:
    im = Image.open(src_dir / src_name).convert("RGBA")
    arr = np.asarray(im).astype(np.float32)
    lum = arr[..., :3].max(axis=2)
    alpha = np.clip((lum - thr) / feather, 0, 1)
    arr[..., 3] = alpha * 255
    arr[lum < thr, :3] = 0
    out = Image.fromarray(arr.astype(np.uint8), "RGBA")
    bbox = out.split()[-1].getbbox()
    if bbox:
        left, top, right, bottom = bbox
        out = out.crop(
            (
                max(0, left - 8),
                max(0, top - 8),
                min(out.width, right + 8),
                min(out.height, bottom + 8),
            )
        )
    out.thumbnail((900, 900), Image.Resampling.LANCZOS)
    out.save(dst_dir / out_name, optimize=True)
    print("ok", out_name, out.size)


for job in jobs:
    process(*job)

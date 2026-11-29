"""Compare fixed game cameras at their native screen resolution, then make a contact sheet."""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont

report = Path(sys.argv[1])
cameras = {
    "crossroads": "盟重十字路口", "interface": "魔血石升级", "world-map": "世界地图预览",
    "actors": "森林人物与怪物", "northwest": "西北", "northeast": "东北", "southwest": "西南", "southeast": "东南",
}
font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
metrics = {}
for width in (390, 1280):
    scores = {}
    gallery = Image.new("RGB", (1094, 1050), "#f3f0ea")
    draw = ImageDraw.Draw(gallery)
    draw.text((18, 12), f"H5 画面对照  ·  {width} CSS px  ·  上排为高清原图，下排为发布版", font=font, fill="#272727")
    for i, (name, title) in enumerate(cameras.items()):
        pair = []
        for row, folder in enumerate(("original", "player")):
            with Image.open(report / folder / f"{width}-{name}.png") as screen:
                # Desktop renders a centred portrait canvas with gutters on both sides.
                game_width = min(screen.width, round(screen.height * 9 / 16))
                left = (screen.width - game_width) // 2
                im = screen.convert("RGB").crop((left, 0, left + game_width, screen.height))
            pair.append(im)
            if i < 4:
                x = 16 + i * 267
                if row == 0:
                    draw.text((x, 48), title, font=font, fill="#272727")
                thumb = im.copy()
                thumb.thumbnail((248, 466), Image.Resampling.LANCZOS)
                gallery.paste(thumb, (x, 83 + 482 * row))
        if pair[0].size != pair[1].size:
            raise ValueError(f"Camera dimensions changed: {width}/{name}")
        hist = ImageChops.difference(*pair).histogram()
        error = sum(n * (i % 256) ** 2 for i, n in enumerate(hist)) / sum(hist)
        scores[name] = round(10 * math.log10(255 ** 2 / error), 2) if error else 100
    gallery.save(report / f"comparison-{width}.jpg", quality=92, subsampling=0)
    metrics[str(width)] = scores
(report / "visual.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
print("Matched game-camera PSNR (dB):", metrics, flush=True)
for width, scores in metrics.items():
    for name, score in scores.items():
        if score < 30:
            raise ValueError(f"Inspect mismatched camera: {width}/{name}, {score} dB")

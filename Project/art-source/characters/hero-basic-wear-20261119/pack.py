"""Extract and register this outfit's authored art on the existing hero atlas."""
import json
import re
from pathlib import Path

from PIL import Image, ImageChops


ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parents[2]
BASE = PROJECT / "assets/resources/spine/outfits/cloth-male-r2-20261028"
OUT = ROOT / "packed"
ATLAS = (BASE / "human.atlas").read_text(encoding="utf-8")


def region(name):
    match = re.search(
        rf"^{name}\n  rotate: (true|false)\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)\n",
        ATLAS,
        re.MULTILINE,
    )
    rotation, x, y, width, height = match.groups()
    return rotation == "true", (int(x), int(y)), (int(width), int(height))


def premultiply(sprite):
    red, green, blue, alpha = sprite.split()
    return Image.merge("RGBA", (
        ImageChops.multiply(red, alpha),
        ImageChops.multiply(green, alpha),
        ImageChops.multiply(blue, alpha),
        alpha,
    ))


def export():
    fit = json.loads((ROOT / "fit.json").read_text(encoding="utf-8"))
    sheet = Image.open(ROOT / fit["sheet"]).convert("RGBA")
    columns, rows = fit["grid"]
    assert sheet.width % columns == sheet.height % rows == 0
    width, height = sheet.width // columns, sheet.height // rows
    atlas = Image.open(BASE / "human.png").convert("RGBA")
    OUT.mkdir(exist_ok=True)
    parts = OUT / "parts"
    parts.mkdir(exist_ok=True)
    for name, part in fit["regions"].items():
        rotate, position, native_size = region(name)
        frame = Image.new("RGBA", native_size)
        if part:
            if "part" in part:
                sprite = Image.open(ROOT / part["part"]).convert("RGBA")
            else:
                index = part["cell"]
                x, y = (index % columns) * width, (index // columns) * height
                sprite = sheet.crop((x, y, x + width, y + height))
            alpha = sprite.getchannel("A")
            # Suppress low-alpha background specks around the generated art.
            sprite.putalpha(alpha.point(lambda v: 0 if v < 32 else v))
            sprite = sprite.crop(sprite.getbbox())
            if "crop" in part:
                sprite = sprite.crop(tuple(part["crop"]))
            left, top, right, bottom = part["bounds"]
            assert 0 <= left < right <= native_size[0]
            assert 0 <= top < bottom <= native_size[1]
            sprite = sprite.resize((right - left, bottom - top), Image.Resampling.LANCZOS)
            frame.paste(sprite, (left, top))
        frame.save(parts / f"{name}.png")
        if rotate:
            frame = frame.transpose(Image.Transpose.ROTATE_90)
        atlas.paste(premultiply(frame), position)
    atlas.save(OUT / "human.png")


if __name__ == "__main__":
    export()

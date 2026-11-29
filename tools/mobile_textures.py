"""Pixel layouts shared by the player staging and its original-art checks."""
import json
from pathlib import Path

from PIL import Image


UI_LAYOUTS_FILE = Path(__file__).with_name("mobile-ui-layouts.json")
UI_LAYOUTS = json.loads(UI_LAYOUTS_FILE.read_text(encoding="utf-8"))
ZUMA_PAGE = "spine/zuma-leader-frames/ZumaLeaderFrames"
ZUMA_PAGE_SIZE = (1280, 4096)
PREVIEW_MAX_WIDTH = 1080  # 360 CSS px, the travel card's upper bound, at DPR 3.


def resize_region_preview(source):
    if source.width <= PREVIEW_MAX_WIDTH:
        return source.copy()
    height = max(1, round(source.height * PREVIEW_MAX_WIDTH / source.width))
    return source.convert("RGBA").resize((PREVIEW_MAX_WIDTH, height), Image.Resampling.LANCZOS)


def pack_image(source, key):
    if key == ZUMA_PAGE:
        width, height = ZUMA_PAGE_SIZE
        rgba = source.convert("RGBA")
        if rgba.size != (4096, height) or rgba.getchannel("A").crop((width, 0, rgba.width, height)).getbbox():
            raise ValueError(f"Cannot trim the right edge of {key}")
        return rgba.crop((0, 0, width, height))

    layout = UI_LAYOUTS[key]
    packed = Image.new("RGBA", tuple(layout["size"]))
    # The two source pixels around each rectangle preserve its bilinear sampling at the edges.
    for x, y, w, h, dx, dy in layout["regions"]:
        if (min(x, y, dx, dy) < 2 or x+w+2 > source.width or y+h+2 > source.height
                or dx+w+2 > packed.width or dy+h+2 > packed.height):
            raise ValueError(f"Invalid packed UI rectangle in {key}")
        packed.paste(source.crop((x-2, y-2, x+w+2, y+h+2)).convert("RGBA"), (dx-2, dy-2))
    return packed

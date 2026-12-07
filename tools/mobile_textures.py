"""Pixel layouts shared by the player staging and its original-art checks."""
import json
from pathlib import Path

from PIL import Image


UI_LAYOUTS_FILE = Path(__file__).with_name("mobile-ui-layouts.json")
UI_LAYOUTS = json.loads(UI_LAYOUTS_FILE.read_text(encoding="utf-8"))
ZUMA_PAGE = "spine/zuma-leader-frames/ZumaLeaderFrames"
ZUMA_PAGE_SIZE = (1280, 4096)
PREVIEW_MAX_WIDTH = 1080  # 360 CSS px, the travel card's upper bound, at DPR 3.

# Original cell pitch, columns and number of authored poses in the combat renderer.
SWORD_SHEETS = {
    "art/gongsha-frames": (512, 8, 48), "art/liehuo-frames": (640, 3, 6),
    "art/kaitian-long-blade": (320, 7, 26), "art/kaitian-long-wave": (320, 7, 25),
    "art/zhuri": (768, 3, 6),
}


def pack_sword_sheet(source, key):
    cell, columns, count = SWORD_SHEETS[key]
    rgba = source.convert("RGBA")
    tiles = []
    for i in range(count):
        x, y = i % columns * cell, i // columns * cell
        if x + cell > rgba.width or y + cell > rgba.height:
            raise ValueError(f"Combat frame {i} exceeds {key}")
        tile = rgba.crop((x, y, x + cell, y + cell))
        bounds = tile.getchannel("A").getbbox() or (0, 0, 1, 1)
        left, top, right, bottom = bounds
        # Keep transparent edge pixels for linear filtering on the painted outline.
        left, top = max(0, left - 2), max(0, top - 2)
        tiles.append((i, left, top, tile.crop((left, top, min(cell, right + 2), min(cell, bottom + 2)))))

    frames = [None] * count
    x = y = row_height = width = 0
    for i, left, top, tile in sorted(tiles, key=lambda entry: -entry[3].height):
        if x and x + tile.width + 2 > 1024:
            y += row_height
            x = row_height = 0
        frames[i] = [x + 1, y + 1, tile.width, tile.height, left, top]
        x += tile.width + 2
        width = max(width, x)
        row_height = max(row_height, tile.height + 2)
    packed = Image.new("RGBA", (width, y + row_height))
    for i, _, _, tile in tiles:
        packed.paste(tile, tuple(frames[i][:2]))
    return packed, {"size": packed.size, "cell": cell, "frames": frames}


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

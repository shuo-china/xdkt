"""Bake north-up HUD textures from the same ground, pivots and draw order as SharedMapScene."""
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import shutil
import uuid

from PIL import Image, ImageEnhance, ImageFilter

PROJECT = Path(__file__).resolve().parents[1]
RES = PROJECT / "assets/resources"
REVISION = "combat-minimap-20261129"
SOURCE = PROJECT / "art-source/ui" / REVISION
RUNTIME = RES / "art/combat-minimap"
DETAIL_ONLY = {"floor-gravel", "masonry-chips", "ground-scatter", "dry-grass", "bones-small", "decor"}


def read(path):
    return json.loads(path.read_bytes())


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bake_scene(scene, map_width, map_height):
    sw, sh = scene["sourceWidth"], scene["sourceHeight"]
    pixels_per_unit = min(8, 2048 / max(map_width, map_height))
    w, h = round(map_width * pixels_per_unit), round(map_height * pixels_per_unit)
    sx, sy = w / sw, h / sh
    canvas = Image.new("RGBA", (w, h), tuple(scene["background"]) + (255,))

    @lru_cache(maxsize=256)
    def tile(texture, width, height):
        with Image.open(RES / (texture + ".png")) as raw:
            return raw.convert("RGBA").resize((width, height), Image.Resampling.LANCZOS, reducing_gap=2)

    @lru_cache(maxsize=64)
    def prop_image(texture):
        with Image.open(RES / (texture + ".png")) as raw:
            return raw.convert("RGBA")

    @lru_cache(maxsize=512)
    def prop_tile(texture, width, height, flip, angle):
        im = prop_image(texture).resize((width, height), Image.Resampling.LANCZOS, reducing_gap=2)
        if flip:
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        return im.rotate(angle, Image.Resampling.BICUBIC, expand=True) if angle else im

    for chunk in scene["floorChunks"]:
        x, y = round(chunk["x"] * sx), round(chunk["y"] * sy)
        cw = round((chunk["x"] + chunk["width"]) * sx) - x
        ch = round((chunk["y"] + chunk["height"]) * sy) - y
        canvas.alpha_composite(tile(chunk["texture"], cw, ch), (x, y))

    for prop in sorted(scene["props"], key=lambda p: (p["layer"] != "rear", p["depth"])):
        if prop.get("role") in DETAIL_ONLY:
            continue
        asset = scene["assets"][prop["assetId"]]
        pw = max(1, round(prop.get("width", asset["width"] * prop["scale"]) * sx))
        ph = max(1, round(prop.get("height", asset["height"] * prop["scale"]) * sy))
        flip, angle = prop.get("flipX", False), prop["rotation"]
        im = prop_tile(asset["texture"], pw, ph, flip, angle)
        px, py = prop["pivot"]
        # Offset from the source pivot to the tile centre, including flip and Cocos rotation.
        dx, dy = (0.5 - px) * pw * (-1 if flip else 1), (0.5 - py) * ph
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        x = prop["x"] * sx + dx * c + dy * s - im.width / 2
        y = prop["y"] * sy - dx * s + dy * c - im.height / 2
        canvas.alpha_composite(im, (round(x), round(y)))

    # Edit the tonal detail down to legible shapes while preserving geographic boundaries.
    smooth = canvas.convert("RGB").filter(ImageFilter.MedianFilter(3))
    flat = smooth.quantize(48, dither=Image.Dither.NONE).convert("RGB")
    return Image.blend(smooth, flat, 0.78)


def write_image_meta(runtime):
    data = read(RES / "art/boss-overhead-badge.png.meta")
    uid = str(uuid.uuid5(uuid.NAMESPACE_URL, "project/combat-minimap/" + runtime.name))
    data = json.loads(json.dumps(data).replace(data["uuid"], uid).replace("boss-overhead-badge", runtime.stem))
    with Image.open(runtime) as im:
        w, h = im.size
    frame = data["subMetas"]["f9941"]["userData"]
    frame.update(width=w, height=h, rawWidth=w, rawHeight=h, trimType="none", packable=False)
    frame["vertices"].update(rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
                             uv=[0,h,w,h,0,0,w,0], minPos=[-w/2,-h/2,0], maxPos=[w/2,h/2,0])
    write(runtime.with_suffix(".png.meta"), data)


def main():
    RUNTIME.mkdir(parents=True, exist_ok=True)
    folder_meta = read(RES / "art/backpack.meta")
    folder_meta["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, "project/combat-minimap"))
    write(RUNTIME.with_suffix(".meta"), folder_meta)
    receipts, inputs = [], {}
    masters = [SOURCE / "skin.png"]
    for entry in read(RES / "data/map-catalog.json")["maps"]:
        if entry["mode"] != "field":
            continue
        path = RES / (entry["resource"] + ".json")
        data = read(path)
        if entry["id"] == "squareForest":
            with Image.open(SOURCE / "trial-approved.png") as approved:
                im = approved.convert("RGB")
        else:
            im = bake_scene(data["scene"], data["width"], data["height"])
        # Slight desaturation is shared by both approved HUD states.
        master = SOURCE / (path.stem + ".png")
        ImageEnhance.Color(im).enhance(.72).save(master)
        inputs[entry["id"]] = {"map": path.relative_to(PROJECT).as_posix(), "sha256": digest(path)}
        masters.append(master)
        print(entry["id"], im.size, flush=True)
    for master in masters:
        runtime = RUNTIME / master.name
        shutil.copyfile(master, runtime)
        write_image_meta(runtime)
        receipts.append({"master": master.relative_to(PROJECT).as_posix(),
                         "runtime": runtime.relative_to(PROJECT).as_posix(), "sha256": digest(runtime)})
    write(SOURCE / "source.json", {"revision": REVISION, "design": "../outputs/minimap-design-20261129-v2",
          "approvedForestSha256": digest(SOURCE / "trial-approved.png"), "inputs": inputs, "receipts": receipts})


if __name__ == "__main__":
    main()

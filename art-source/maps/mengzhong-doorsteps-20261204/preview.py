"""Render the production layers at a common scale and export the navigation preview."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

from layout import HERE, OUT, PRIOR, RES, read, save, sha


def render(data, scale):
    scene = data["scene"]
    size = tuple(round(scene[key] * scale) for key in ("sourceWidth", "sourceHeight"))
    canvas = Image.new("RGBA", size, tuple(scene["background"]) + (255,))
    for tile in scene["floorChunks"]:
        x, y = tile["x"], tile["y"]
        l, t = round(x * scale), round(y * scale)
        r, b = round((x + tile["width"]) * scale), round((y + tile["height"]) * scale)
        with Image.open(RES / (tile["texture"] + ".png")) as image:
            canvas.paste(image.resize((r - l, b - t), Image.Resampling.LANCZOS), (l, t))
    for prop in sorted(scene["props"], key=lambda p: (p["layer"] != "rear", p["depth"])):
        asset = scene["assets"][prop["assetId"]]
        if "animation" in asset:
            anim = asset["animation"]
            frame = anim["frames"][0]
            w, h = anim["frameWidth"], anim["frameHeight"]
            with Image.open(RES / (anim["texture"] + ".png")) as sheet:
                image = sheet.crop((frame["x"], frame["y"], frame["x"] + w, frame["y"] + h))
            sx, sy = anim["anchor"]
            dx, dy = anim["offset"]
            if prop["flipX"]:
                sx, dx = w - sx, -dx
            s = anim["pixelScale"]
            l, t = prop["x"] + dx - sx * s, prop["y"] - dy - sy * s
            w, h = w * s, h * s
        else:
            with Image.open(RES / (asset["texture"] + ".png")) as source:
                image = source.convert("RGBA")
            w = prop.get("width", asset["width"] * prop["scale"])
            h = prop.get("height", asset["height"] * prop["scale"])
            l, t = prop["x"] - prop["pivot"][0] * w, prop["y"] - prop["pivot"][1] * h
        if prop.get("flipX"):
            image = ImageOps.mirror(image)
        # Shared boundaries use the same rounded endpoint, including the wall slices.
        x, y = round(l * scale), round(t * scale)
        sz = max(1, round((l + w) * scale) - x), max(1, round((t + h) * scale) - y)
        canvas.alpha_composite(image.resize(sz, Image.Resampling.LANCZOS), (x, y))
    return canvas.convert("RGB")


def crop(image, bounds, scale):
    return image.crop(tuple(round(k * scale) for k in bounds))


def contact_sheet(im, data, scale):
    labels = {"smith-building": "武器铺 · 强化铁匠与武器商人", "tailor-building": "服装店",
              "gemshop-building": "首饰店", "cottage-west": "会员小屋",
              "merchant-building": "回收商人小屋", "cottage-east": "血石坊"}
    sheet = Image.new("RGB", (1176, 690), "#f3eddf")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 19)
    for i, prop in enumerate(p for p in data["scene"]["props"] if p["role"] == "building"):
        x, y = prop["x"], prop["y"]
        tile = crop(im, (x - 360, y - 436, x + 360, y + 136), scale)
        l, t = 8 + (i % 3) * 390, 6 + (i // 3) * 343
        sheet.paste(tile.resize((380, 302), Image.Resampling.LANCZOS), (l, t))
        draw.text((l + 6, t + 306), labels[prop["editorId"]], font=font, fill="#3d3027")
    sheet.save(OUT / "shop-doorsteps.jpg", quality=94)


def main():
    data, layout = read(HERE / "installed-map.json"), read(HERE / "layout.json")
    scale = .50
    view = render(data, scale)
    extent = layout["extentMultiplier"]
    town = crop(view, [k * extent for k in (180, 1275, 5964, 4960)], scale)
    town.resize((1680, 1070), Image.Resampling.LANCZOS).save(OUT / "town-overview.jpg", quality=94)
    contact_sheet(view, data, scale)
    # Use one world-unit scale for both halves so the difference in distance is visible.
    old = read(PRIOR / "installed-map.json")
    before = render(old, .25)
    bounds = (180, 1275, 5964, 4960)
    before_town = crop(before, bounds, .25)
    after_town = town.resize((round(before_town.width * extent), round(before_town.height * extent)),
                             Image.Resampling.LANCZOS)
    comparisons = Image.new("RGB", (1600, 560), "#f3eddf")
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 22)
    draw = ImageDraw.Draw(comparisons)
    for i, (picture, title) in enumerate(((before_town, "调整前　96 × 96"), (after_town, "调整后　124.8 × 124.8"))):
        k = 788 / after_town.width
        scaled = picture.resize((round(picture.width * k), round(picture.height * k)), Image.Resampling.LANCZOS)
        comparisons.paste(scaled, (i * 800 + (800 - scaled.width) // 2, 7 + (504 - scaled.height) // 2))
        draw.text((i * 800 + 400, 530), title, font=font, anchor="mm", fill="#3d3027")
    comparisons.save(OUT / "town-comparison.jpg", quality=94)

    size = 2000
    view.resize((size, size), Image.Resampling.LANCZOS).save(OUT / "scene-preview-image.png")
    walk = np.uint8([[int(c) for c in row] for row in data["collisionGrid"]["passable"]])
    Image.fromarray(walk).save(OUT / "native-material-mask.png")
    projector = size / data["width"]
    def screen(p):
        return dict(x=size / 2 + p["x"] * projector, y=size / 2 - p["y"] * projector)
    nav = read(OUT / "navigation.json")
    bundle = dict(schema="generate2dmap.map_bundle.v2", id="mengzhong", name="盟重土城",
        world=dict(width=size, height=size, unit="px"),
        layers=[dict(name="Town", kind="image", image="scene-preview-image.png", sha256=sha(OUT / "scene-preview-image.png"))],
        collision=dict(actorRadius=nav["radius"] * projector, ySquash=1), nav=dict(cell=4),
        material_map=dict(image="native-material-mask.png", materials={
            "blocked": {"class": "solid", "index": 0}, "walkable": {"class": "decor", "index": 1}}),
        spawns=[dict(id="start", **screen(data["heroSpawn"]))],
        interactions=[dict(id=r["name"], reach=12, **screen(r["approach"])) for r in nav["routes"]],
        provenance=dict(art_source="existing", route="Existing registered town textures and animation poses",
            tool="preview.py", version=HERE.name, params=dict(nativeGrid=True), inputs=[
                dict(path="scene-preview-image.png", sha256=sha(OUT / "scene-preview-image.png"))]))
    save(OUT / "map-bundle.json", bundle)


if __name__ == "__main__":
    main()

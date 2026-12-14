"""Install the selected Mengzhong façades and their ground footprints."""

from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import shutil
import uuid

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage


ART = Path(__file__).resolve().parent
PROJECT = ART.parents[2]
REVISION = ART.name
OUTPUT = PROJECT.parent / "outputs" / REVISION
RESOURCES = PROJECT / "assets/resources"
MAP = RESOURCES / "data/maps/mengzhong.json"
TEXTURES = RESOURCES / "maps" / REVISION
TEMPLATE = RESOURCES / "maps/mengzhong-open-inn-court-20261205"
ATTACHMENTS = Path(r"C:\Users\ADMINI~1\AppData\Local\Temp")

# The anchor is the front of the steps. Footprint values are horizontal
# fractions of the trimmed sprite, followed by the stone base depth in scene pixels.
BUILDINGS = [
    ("town-inn", "客栈", "07dc7b81-3cf9-44d2-8e5e-12869c9cc2ef",
     5618, 3822, 734, (.095, .960, .365, .640, 128, 14)),
    ("town-home-wide", "双窗平房", "f41b8adf-4893-4a4e-bfeb-b6ae87ab9e70",
     5545, 5820, 640, (.049, .951, .378, .625, 111, 14)),
    ("town-home-balcony", "双层带侧屋民居", "b3e87298-c003-464c-b7a9-4dce9406359c",
     3905, 3780, 800, (.050, .966, .311, .551, 126, 16)),
]

OLD_PROPS = {
    "subject-merchant-building", "south-residence",
    "court-inn-plate", "court-inn-roofs",
    "court-home-plate", "court-home-main", "court-home-wing", "court-home-tea",
    "court-home-wall-left", "court-home-wall-right", "court-home-gate",
    "court-home-blossom", "courtyard-stepping-stone", "laundry-line",
}
OLD_ENTITIES = {"cottage-west", "cottage-east", "vip-yard", "merchant-building"}
OLD_BLOCKERS = {
    "cottage-west", "vip-wing", "cottage-east", "workshop-wing",
    "merchant-building", "south-residence", "vip-left", "vip-right",
    "vip-fence-left", "vip-fence-right", "inn-left", "inn-right",
    "inn-front-left", "inn-front-right", "inn-table-west", "inn-table-east",
    "inn-cookware", "courtyard-north-tree", "courtyard-front-left-tree",
    "courtyard-front-right-tree", "laundry-west", "laundry-east",
}
OLD_PAVING = [(763, 266, 1012, 361), (821, 348, 879, 372), (839, 368, 867, 412),
              (799, 929, 879, 958), (800, 1032, 858, 1061), (811, 1048, 847, 1068)]
OLD_SHADOWS = [(363, 265, 166), (267, 335, 120), (912, 292, 155),
               (886, 350, 223), (889, 935, 249), (826, 1037, 133)]
OLD_STEPPING_ROUTE = [(904, 1050), (923, 1021), (949, 985), (976, 950)]


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def identifier(name):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{REVISION}/{name}"))


def trim_attachment(source):
    source = Image.open(source).convert("RGBA")
    pixels = np.array(source)
    alpha = pixels[:, :, 3]
    labels, count = ndimage.label(alpha >= 96)
    assert count > 0
    areas = np.bincount(labels.ravel())
    areas[0] = 0
    subject = labels == areas.argmax()
    # Keep the original soft edges around the connected silhouette. The first
    # three attachments also have sparse stray alpha far from the building.
    margin = ndimage.binary_dilation(subject, iterations=5)
    pixels[~margin] = 0
    inner = ndimage.binary_erosion(subject, iterations=5)
    near_edge = margin & ~inner
    r, g, b = (pixels[:, :, channel].astype(np.int16) for channel in range(3))
    hi = np.maximum(np.maximum(r, g), b)
    lo = np.minimum(np.minimum(r, g), b)
    fringe = near_edge & (alpha > 0) & ((hi - lo > 110) | ((lo > 221) & (alpha < 128)))
    if fringe.any():
        clean_y, clean_x = ndimage.distance_transform_edt(
            ~inner, return_distances=False, return_indices=True
        )
        pixels[fringe, :3] = pixels[clean_y[fringe], clean_x[fringe], :3]
    image = Image.fromarray(pixels)
    bounds = image.getchannel("A").getbbox()
    assert bounds is not None
    return image.crop(bounds), bounds


def save_texture(name, sprite):
    target = TEXTURES / f"{name}.png"
    sprite.save(target, optimize=True)
    meta = read(TEMPLATE / "court-inn-roofs.png.meta")
    meta = json.loads(json.dumps(meta).replace(meta["uuid"], identifier(name)))
    width, height = sprite.size
    for child in meta["subMetas"].values():
        child["displayName"] = name
    frame = meta["subMetas"]["f9941"]["userData"]
    frame.pop("vertices", None)
    frame.update(width=width, height=height, rawWidth=width, rawHeight=height,
                 trimX=0, trimY=0, offsetX=0, offsetY=0, trimType="none")
    meta["userData"]["hasAlpha"] = sprite.mode == "RGBA"
    write(target.with_suffix(".png.meta"), meta)
    return {"texture": f"maps/{REVISION}/{name}", "width": width,
            "height": height, "sha256": digest(target)}


def footprint(name, x, y, width, dimensions):
    left, right, stair_left, stair_right = [
        round(x - width / 2 + width * part, 2) for part in dimensions[:4]
    ]
    depth, step = dimensions[4:]
    return {"id": name, "kind": "polygon", "points": [
        [left, y - depth], [right, y - depth], [right, y - step],
        [stair_right, y - step], [stair_right, y - 2], [stair_left, y - 2],
        [stair_left, y - step], [left, y - step],
    ]}


def add_laundry(scene):
    original = ART / "originals/town-laundry-rack.png"
    sprite, crop = trim_attachment(original)
    sprite.thumbnail((640, 480), Image.Resampling.LANCZOS)
    name = "town-laundry-rack"
    asset = save_texture(name, sprite)
    scene["assets"][name] = asset
    x, y, width = 5915.52, 6112.08, 235
    scale = width / sprite.width
    height = round(sprite.height * scale, 3)
    alpha = np.array(sprite.getchannel("A"))
    feet = []
    for side, (left, right) in (("west", (0, sprite.width // 2)),
                                ("east", (sprite.width // 2, sprite.width))):
        rows, _ = np.nonzero(alpha[:, left:right] > 128)
        bottom = int(rows.max())
        _, foot_x = np.nonzero(alpha[bottom - 7:bottom + 1, left:right] > 128)
        cx = x + (left + np.median(foot_x) - sprite.width / 2) * scale
        cy = y - (sprite.height - bottom) * scale
        feet.append({"id": f"{name}-{side}", "kind": "polygon", "points": [
            [round(cx - 9, 2), round(cy - 21, 2)], [round(cx + 9, 2), round(cy - 21, 2)],
            [round(cx + 9, 2), round(cy - 1, 2)], [round(cx - 9, 2), round(cy - 1, 2)],
        ]})
    scene["props"].append({
        "assetId": name, "x": x, "y": y, "width": width, "height": height,
        "depth": y - 6, "scale": round(scale, 6), "pivot": [.5, 1],
        "role": "courtyard-detail", "rotation": 0, "flipX": False, "layer": "objects",
    })
    return feet, {"id": name, "art_source": "host_image", "route": "Built-in ImageGen",
                  "original": original.relative_to(ART).as_posix(),
                  "originalSha256": digest(original), "sourceCrop": crop,
                  "prompt": "laundry-prompt.txt", "runtime": asset, "postFootprints": feet}


def rasterize(blockers, grid):
    mask = np.zeros((grid["rows"], grid["columns"]), np.uint8)
    step = np.array([grid["cellWidth"], grid["cellHeight"]]) * 64
    for b in blockers:
        if b["kind"] == "polygon":
            points = np.rint((np.array(b["points"]) / step - .5) * 256).astype(np.int32)
            cv2.fillPoly(mask, [points], 1, shift=8)
        else:
            assert b["kind"] == "circle"
            center = np.rint((np.array(b["center"]) / step - .5) * 256).astype(int)
            cv2.circle(mask, tuple(center), round(b["radius"] / step[0] * 256), 1, -1, shift=8)
    return mask.astype(bool)


def update_collision(data, additions):
    grid = data["collisionGrid"]
    prior = np.array([list(row) for row in grid["passable"]]) == "1"
    blockers = data["landscape"]["blockers"]
    removed = [b for b in blockers if b["id"] in OLD_BLOCKERS]
    kept = [b for b in blockers if b["id"] not in OLD_BLOCKERS]
    assert {b["id"] for b in removed} == OLD_BLOCKERS
    clear = rasterize(removed, grid) & ~rasterize(kept, grid)
    solid = rasterize(additions, grid)
    assert np.all((prior | clear)[solid]), "New buildings overlap retained collision."
    updated = (prior | clear) & ~solid
    data["landscape"]["blockers"] = kept + additions
    grid["passable"] = ["".join(row) for row in np.where(updated, "1", "0")]
    return {"reopenedCells": int((updated & ~prior).sum()),
            "newlyBlockedCells": int((prior & ~updated).sum())}


def replace_old_footings(scene):
    grass_path = RESOURCES / "maps/mengzhong-unified-town-20261205/floor-meadow.png"
    with Image.open(grass_path) as im:
        grass = np.array(im.convert("RGB"), dtype=np.float32)
    changed = []
    for tile in scene["floorChunks"]:
        # All town floor tiles use this native density. The reference lattice lets
        # the exact same grass and shadow correction continue across each tile seam.
        count = grass.shape[0]
        x = ((tile["x"] + np.arange(count)[None, :] * tile["width"] / count
              - scene["sourceWidth"] / 2) / 3.12 + 627).astype(np.float32)
        y = ((tile["y"] + np.arange(count)[:, None] * tile["height"] / count
              - scene["sourceHeight"] / 2) / 3.12 + 616).astype(np.float32)
        if x.max() < 175 or x.min() > 1030 or y.max() < 240 or y.min() > 1080:
            continue
        paving = np.zeros((count, count), np.float32)
        for left, top, right, bottom in OLD_PAVING:
            dx = np.maximum(np.maximum(left - x, x - right), 0)
            dy = np.maximum(np.maximum(top - y, y - bottom), 0)
            weight = np.clip(1 - np.hypot(dx, dy) / 7, 0, 1)
            paving = np.maximum(paving, weight ** 2 * (3 - 2 * weight))
        for (ax, ay), (bx, by) in zip(OLD_STEPPING_ROUTE, OLD_STEPPING_ROUTE[1:]):
            dx, dy = bx - ax, by - ay
            progress = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
            distance = np.hypot(x - ax - progress * dx, y - ay - progress * dy)
            weight = np.clip((18 - distance) / 6, 0, 1)
            paving = np.maximum(paving, weight ** 2 * (3 - 2 * weight))
        old_shadow = np.zeros_like(paving)
        for cx, cy, width in OLD_SHADOWS:
            dx = np.maximum(abs(x - cx - 4) - width * .41, 0)
            dy = y - cy - 4
            shadow = .17 * np.exp(-(dx / 9) ** 2 - (dy / 6.4) ** 2)
            shadow += .095 * np.exp(-(dx / 15) ** 2 - (dy / 12) ** 2)
            old_shadow = np.maximum(old_shadow, shadow)
        old_shadow[old_shadow < .004] = 0
        new_shadow = np.zeros_like(paving)
        for _, _, _, cx, cy, width, _ in BUILDINGS:
            rx = (cx - scene["sourceWidth"] / 2) / 3.12 + 627
            ry = (cy - 18 - scene["sourceHeight"] / 2) / 3.12 + 616
            dx = np.maximum(abs(x - rx) - width / 3.12 * .41, 0)
            shadow = .13 * np.exp(-(dx / 9) ** 2 - ((y - ry) / 7) ** 2)
            new_shadow = np.maximum(new_shadow, shadow)
        new_shadow[new_shadow < .004] = 0
        if not (paving.any() or old_shadow.any() or new_shadow.any()):
            continue
        shade = .025 * np.cos(x * .014 + y * .003) + .023 * np.sin(x * .019 - y * .011)
        bare = grass * (1 + shade[..., None])
        previous = tile["texture"]
        with Image.open(RESOURCES / (previous + ".png")) as im:
            prior = np.array(im.convert("RGB"))
        assert prior.shape == bare.shape
        unshaded = prior / (1 - old_shadow[..., None])
        result = (unshaded * (1 - paving[..., None]) + bare * paving[..., None])
        result *= 1 - new_shadow[..., None]
        repaired = np.uint8(np.rint(np.clip(result, 0, 255)))
        coordinate = (round(tile["x"] / tile["width"]), round(tile["y"] / tile["height"]))
        texture = save_texture("ground-%d-%d" % coordinate, Image.fromarray(repaired))
        tile.update(texture=texture["texture"], sha256=texture["sha256"])
        changed.append({"tile": coordinate, "previous": previous,
                        "changedPixels": int(np.any(repaired != prior, axis=2).sum())})
    return changed


def render_layers(scene, size=2400):
    factor = size / scene["sourceWidth"]
    canvas = Image.new("RGBA", (size, size))
    for tile in scene["floorChunks"]:
        x, y = round(tile["x"] * factor), round(tile["y"] * factor)
        w = round((tile["x"] + tile["width"]) * factor) - x
        h = round((tile["y"] + tile["height"]) * factor) - y
        with Image.open(RESOURCES / (tile["texture"] + ".png")) as img:
            canvas.paste(img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS), (x, y))
    ordered = sorted(scene["props"], key=lambda p: (p["layer"] == "objects", p["depth"]))
    for p in ordered:
        a = scene["assets"][p["assetId"]]
        if a.get("animation"):
            continue
        with Image.open(RESOURCES / (a["texture"] + ".png")) as img:
            sprite = img.convert("RGBA").resize((max(1, round(p["width"] * factor)),
                                                  max(1, round(p["height"] * factor))),
                                                 Image.Resampling.LANCZOS)
        if p.get("flipX"):
            sprite = sprite.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        u, v = p["pivot"]
        x = round((p["x"] - u * p["width"]) * factor)
        y = round((p["y"] - v * p["height"]) * factor)
        canvas.alpha_composite(sprite, (x, y))
    return canvas.convert("RGB")


def main():
    before_file = ART / "baseline-map.json"
    baseline = read(before_file)
    installed = ART / "installed-map.json"
    allowed = [digest(before_file)] + ([digest(installed)] if installed.exists() else [])
    live = read(MAP)
    gate_art = {name: live["scene"]["assets"][name] for name in ("north-gate", "south-gate")}
    if digest(MAP) not in allowed:
        latest_install = read(installed)
        comparable = deepcopy(live)
        comparable["revision"] = latest_install["revision"]
        comparable["scene"]["registrySha256"] = latest_install["scene"]["registrySha256"]
        for name in (*gate_art, "laundry-line"):
            comparable["scene"]["assets"][name] = latest_install["scene"]["assets"][name]
        assert comparable == latest_install, "The active town contains additional changes."
    data = deepcopy(baseline)
    scene = data["scene"]
    scene["assets"].update(gate_art)
    assert {p["assetId"] for p in scene["props"] if p["assetId"] in OLD_PROPS} == OLD_PROPS
    scene["props"] = [p for p in scene["props"] if p["assetId"] not in OLD_PROPS]
    for identity in OLD_PROPS:
        del scene["assets"][identity]

    TEXTURES.mkdir(exist_ok=True)
    originals = ART / "originals"
    originals.mkdir(exist_ok=True)
    directory_meta = read(TEMPLATE.with_suffix(".meta"))
    directory_meta["uuid"] = identifier("directory")
    write(TEXTURES.with_suffix(".meta"), directory_meta)

    records, additions = [], []
    layout = data["approvedLayout"]
    layout["entities"] = [e for e in layout["entities"] if e["id"] not in OLD_ENTITIES]
    for name, title, attachment, x, y, width, base in BUILDINGS:
        original = originals / f"{name}.png"
        if not original.exists():
            shutil.copyfile(ATTACHMENTS / f"codex-clipboard-{attachment}.png", original)
        sprite, crop = trim_attachment(original)
        asset = save_texture(name, sprite)
        scene["assets"][name] = asset
        height = round(width * sprite.height / sprite.width, 3)
        scene["props"].append({
            "assetId": name, "x": x, "y": y, "width": width, "height": height,
            "depth": y - 2, "scale": round(width / sprite.width, 6),
            "pivot": [.5, 1], "role": "building", "rotation": 0, "flipX": False,
            "layer": "objects",
        })
        layout["entities"].append({"id": name, "kind": "building", "x": x, "y": y,
                                   "hidden": False, "rotation": 0, "facingAxis": "south"})
        additions.append(footprint(name, x, y, width, base))
        records.append({"id": name, "name": title, "art_source": "existing",
                        "original": original.relative_to(ART).as_posix(),
                        "attachment": f"codex-clipboard-{attachment}.png",
                        "originalSha256": digest(original), "sourceCrop": crop,
                        "runtime": asset, "doorApproach": [round(x + width * ((base[2] + base[3]) / 2 - .5), 2), y + 53]})
    rack_blockers, rack_art = add_laundry(scene)
    collision = update_collision(data, additions + rack_blockers)
    changed_floor = replace_old_footings(scene)
    layout_file = ART / "layout.json"
    write(layout_file, {"revision": REVISION,
                        "previousSource": layout["source"],
                        "entities": layout["entities"]})
    layout.update(source=layout_file.relative_to(PROJECT).as_posix(), sha256=digest(layout_file))
    packed = json.dumps([scene["floorChunks"], scene["props"], scene["assets"]],
                        ensure_ascii=False, separators=(",", ":"))
    scene["registrySha256"] = sha256(packed.encode()).hexdigest()
    data.update(revision=REVISION, buildingLayoutRevision=REVISION)
    assert [{k: t[k] for k in ("x", "y", "width", "height")} for t in scene["floorChunks"]] == [
        {k: t[k] for k in ("x", "y", "width", "height")} for t in baseline["scene"]["floorChunks"]
    ]
    assert all(p in scene["props"] for p in baseline["scene"]["props"] if p["assetId"] not in OLD_PROPS)
    assert len([p for p in scene["props"] if p["role"] in {"building", "courtyard-building"}]) == 7

    write(installed, data)
    write(ART / "registration.json", {
        "revision": REVISION, "baselineRevision": baseline["revision"],
        "art_source": "existing", "route": "User-supplied transparent artwork",
        "removedProps": sorted(OLD_PROPS), "removedBlockers": sorted(OLD_BLOCKERS),
        "buildings": records, "laundryRack": rack_art, "collision": collision, "floorRepairs": changed_floor,
        "omittedAttachments": ["codex-clipboard-d87d2422-f7e4-401f-8bb8-30d589db3341.png",
                               "codex-clipboard-e626df13-d3c4-4da7-9692-0af9edb6af39.png"],
    })
    render_layers(scene).save(OUTPUT / "scene.png")
    assert read(MAP) == live, "The active town changed during installation."
    stage = MAP.with_suffix(".buildings-staging")
    shutil.copyfile(ART / "installed-map.json", stage)
    stage.replace(MAP)
    print(json.dumps(collision))


if __name__ == "__main__":
    main()

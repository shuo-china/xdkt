"""Expand the existing Mengzhong town and register its seven staffed doorsteps."""
import argparse
from copy import deepcopy
import hashlib
import json
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
PRIOR = HERE.parent / "mengzhong-dragon-square-20261203"
MAP = RES / "data/maps/mengzhong.json"
OUT = PROJECT.parent / "outputs" / HERE.name
FACTOR = 1.3
YARDS = {"tailor-yard": "tailor-building", "accessory-yard": "gemshop-building"}
# Thresholds are measured on the actual displayed (including flipped) storefront.
# The last offset places the animated feet just beyond the step or work counter.
DOORS = {
    "smith-npc": ("smith-building", (.32, .94), (-13, 53), False),
    "weapon-seller-npc": ("smith-building", (.66, .91), (26, 55), True),
    "bloodstone-npc": ("cottage-east", (.70, .92), (22, 40), False),
    "vip-npc": ("cottage-west", (.30, .86), (-26, 46), True),
    "tailor-visitor": ("tailor-building", (.77, .81), (27, 49), False),
    "gemshop-npc": ("gemshop-building", (.72, .87), (26, 48), False),
    "recycle-npc": ("merchant-building", (.32, .85), (-24, 49), True),
}


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def save(path, data):
    raw = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()
    if path.exists() and path.read_bytes() == raw:
        return
    temp = path.with_suffix(path.suffix + ".writing")
    temp.write_bytes(raw)
    temp.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def shift_prop(prop, dx, dy):
    prop["x"] += dx
    prop["y"] += dy
    prop["depth"] += dy


def scaled_shift(x, y):
    return x * (FACTOR - 1), y * (FACTOR - 1)


def translate_scenery(data):
    scene = data["scene"]
    for field in ("sourceWidth", "sourceHeight"):
        scene[field] = round(scene[field] * FACTOR, 8)
    for chunk in scene["floorChunks"]:
        for key in ("x", "y", "width", "height"):
            chunk[key] *= FACTOR

    entities = {e["id"]: e for e in data["approvedLayout"]["entities"]}
    shifts = {key: scaled_shift(e["x"], e["y"]) for key, e in entities.items()}
    for yard, house in YARDS.items():
        shifts[yard] = shifts[house]
    shifts["noticeboard-base"] = shifts["noticeboard"]
    blockers = data["landscape"]["blockers"]
    roots = [b for b in blockers if b["id"].startswith("fixed-")]
    fronts = {}
    for prop in scene["props"]:
        role = prop["role"]
        if role == "city-wall":
            for key in ("x", "y", "depth", "scale", "width", "height"):
                if key in prop:
                    prop[key] *= FACTOR
            continue
        if role == "npc":
            continue
        key = prop.get("editorId")
        delta = shifts.get(key, scaled_shift(prop["x"], prop["depth"]))
        if role in ("tree", "boulder"):
            blocker_id = prop.get("decorationId")
            if not blocker_id:
                # Legacy trunks predate decoration IDs; their contact planes are explicit.
                foot = (prop["x"], prop["depth"])
                root = min(roots, key=lambda b: math.dist(b["center"], foot))
                assert math.dist(root["center"], foot) < 10
                roots.remove(root)
                blocker_id = root["id"]
            shifts[blocker_id] = delta
        shift_prop(prop, *delta)
        if role == "building":
            fronts[key] = prop
    assert not roots

    for block in blockers:
        if block["id"] == "pond-south":
            block["points"] = (np.array(block["points"]) * FACTOR).tolist()
            continue
        delta = shifts[block["id"]]
        keys = {"polygon": ["points"], "circle": ["center"], "segment": ["a", "b"]}[block["kind"]]
        for key in keys:
            block[key] = (np.array(block[key]) + delta).tolist()
    for pond in data["ponds"].values():
        if isinstance(pond, dict):
            pond["placement"] = [v * FACTOR for v in pond["placement"]]
    for key, entity in entities.items():
        if key not in DOORS:
            dx, dy = shifts[key]
            entity["x"] += dx
            entity["y"] += dy
    return entities, fronts


def place_services(scene, entities, fronts):
    doors = {}
    for prop in (p for p in scene["props"] if p["role"] == "npc"):
        key = prop["editorId"]
        house_id, (u, v), (dx, dy), flip = DOORS[key]
        house = fronts[house_id]
        step_x = house["x"] + (u - house["pivot"][0]) * house["width"]
        step_y = house["y"] + (v - house["pivot"][1]) * house["height"]
        x, y = step_x + dx, step_y + dy
        entity = entities[key]
        shift_x, shift_y = x - prop["x"], y - prop["y"]
        shift_prop(prop, shift_x, shift_y)
        # One building sprite sorts on its near corner. A person at a side door
        # must render in front of that facade even when the step is higher up.
        prop.update(flipX=flip, depth=max(prop["depth"], house["depth"] + 2))
        entity.update(x=entity["x"] + shift_x, y=entity["y"] + shift_y,
                      flip=flip, facingAxis="v+" if flip else "u+")
        doors[key] = dict(shop=house_id, step=[step_x, step_y], feet=[x, y])
    assert set(doors) == set(DOORS)
    return doors


def water_mask(old, pond):
    left, top, width, height = pond["placement"]
    bank = Image.new("RGB", (width, height))
    for tile in old["scene"]["floorChunks"]:
        x, y = tile["x"], tile["y"]
        if x < left + width and x + tile["width"] > left and y < top + height and y + tile["height"] > top:
            with Image.open(RES / (tile["texture"] + ".png")) as im:
                bank.paste(im.convert("RGB"), (x - left, y - top))
    r, g, b = np.moveaxis(np.array(bank, dtype=np.int16), -1, 0)
    water = ndimage.binary_fill_holes((b > r + 20) & (g > r + 10))
    return left, top, water


def rebuild_collision(data, old):
    grid = data["collisionGrid"]
    grid.update(columns=round(old["collisionGrid"]["columns"] * FACTOR),
                rows=round(old["collisionGrid"]["rows"] * FACTOR),
                originX=-data["width"] / 2, originY=data["height"] / 2)
    grid.update(cellWidth=data["width"] / grid["columns"], cellHeight=data["height"] / grid["rows"])
    cell = data["scene"]["sourceWidth"] / grid["columns"]
    axis = (np.arange(grid["columns"]) + .5) * cell
    x, y = np.meshgrid(axis, axis)
    # Carry the actual perimeter through the expansion. Rebuild the interior
    # from moved solid feet so the additional space between shops is walkable.
    old_x, old_y = x / FACTOR, y / FACTOR
    du, dv = (old_x - 3072) / 2700, (old_y - 1520) / (3170.974025974026 - 1520)
    u, v = (dv + du) / 2, (dv - du) / 2
    boundary = np.minimum.reduce([u, v, 1 - u, 1 - v]) <= old["landscape"]["outsideCollisionFrozenMarginUV"]
    old_walk = np.array([[c == "1" for c in row] for row in old["collisionGrid"]["passable"]])
    walk = np.ones(x.shape, bool)
    walk[boundary] = old_walk[(old_y[boundary] / 32).astype(int), (old_x[boundary] / 32).astype(int)]
    for pond in ("existing", "south"):
        left, top, wet = water_mask(old, old["ponds"][pond])
        ry, rx = np.nonzero(wet)
        walk[((top + ry + .5) * FACTOR / cell).astype(int), ((left + rx + .5) * FACTOR / cell).astype(int)] = False
    for block in data["landscape"]["blockers"]:
        if block["kind"] == "circle":
            cx, cy = block["center"]
            walk &= np.hypot(x - cx, y - cy) > block["radius"] + 12
        elif block["kind"] == "segment":
            ax, ay = block["a"]
            dx, dy = np.subtract(block["b"], block["a"])
            t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
            walk &= np.hypot(x - ax - t * dx, y - ay - t * dy) > block["radius"] + 13
        elif block["id"] != "pond-south":
            poly = np.float32(block["points"])
            lo, hi = poly.min(axis=0) - 12, poly.max(axis=0) + 12
            for row, col in np.argwhere((x >= lo[0]) & (x <= hi[0]) & (y >= lo[1]) & (y <= hi[1])):
                if cv2.pointPolygonTest(poly, (x[row, col], y[row, col]), True) >= -12:
                    walk[row, col] = False

    # At this cell pitch a radius-.54 actor centred in a cell touches exactly
    # its eight neighbours. Remove enclosed pockets only, then test with Battle.
    assert math.sqrt(.5) < .54 / grid["cellWidth"] < 1.5
    stands = ndimage.binary_erosion(walk, np.ones((3, 3), bool))
    groups, _ = ndimage.label(stands)
    spawn = data["heroSpawn"]
    row = int((grid["originY"] - spawn["y"]) / grid["cellHeight"])
    col = int((spawn["x"] - grid["originX"]) / grid["cellWidth"])
    main = groups[row, col]
    assert main and np.count_nonzero((groups > 0) & (groups != main)) < 64
    walk[(groups > 0) & (groups != main)] = False
    grid["passable"] = ["".join("1" if c else "0" for c in row) for row in walk]


def prepare():
    old = read(PRIOR / "installed-map.json")
    data = deepcopy(old)
    scene = data["scene"]
    for key in ("width", "height"):
        data[key] = round(data[key] * FACTOR, 8)
    entities, fronts = translate_scenery(data)
    doors = place_services(scene, entities, fronts)
    prior_layout = read(PRIOR / "layout.json")
    center = np.array(prior_layout["center"]) * FACTOR
    axis = np.array(prior_layout["sourceAxes"])
    for entity in entities.values():
        col, row = np.linalg.solve(axis.T, np.array([entity["x"], entity["y"]]) - center)
        entity.update(col=round(col), row=round(row))
    data["portalPlacementOverride"]["roadCenterSource"] = center.tolist()
    ppu = scene["scaleBasis"]["sceneSourcePixelsPerWorldUnit"]
    # Keep the original arrival distance and the framing of the stone.
    offset = (np.array(prior_layout["center"]) - np.array([
        old["scene"]["sourceWidth"] / 2, old["scene"]["sourceHeight"] / 2])) * (FACTOR - 1) / ppu
    data["heroSpawn"]["x"] += offset[0]
    data["heroSpawn"]["y"] -= offset[1]
    scene["scaleBasis"].update(floorTextureDensity=1 / FACTOR,
        policy="64 logical scene units per world unit. Source floor tiles span 1.3 times their native size.")
    rebuild_collision(data, old)
    plan = dict(previousSource=old["approvedLayout"]["source"], previousSha256=old["approvedLayout"]["sha256"],
                world=[data["width"], data["height"]], extentMultiplier=FACTOR, center=center.tolist(),
                sourceAxes=prior_layout["sourceAxes"], squareSide=prior_layout["squareHalfSide"] * 2 * FACTOR,
                streetWidth=prior_layout["streetWidth"] * FACTOR, doors=doors, entities=list(entities.values()))
    save(HERE / "layout.json", plan)
    data["approvedLayout"].update(source=(HERE / "layout.json").relative_to(PROJECT).as_posix(),
                                  sha256=sha(HERE / "layout.json"))
    data["doorstepRevision"] = HERE.name
    scene["registrySha256"] = hashlib.sha256(json.dumps(
        [scene["props"], scene["floorChunks"], scene["assets"]], sort_keys=True).encode()).hexdigest()
    save(HERE / "installed-map.json", data)
    print(data["width"], "x", data["height"], "world units;", len(doors), "staffed doorsteps")


def install():
    before = PRIOR / "installed-map.json"
    current = HERE / "installed-map.json"
    assert sha(MAP) in (sha(before), sha(current)), "The live town has changed since the layout was prepared"
    target = MAP.relative_to(PROJECT).as_posix()
    manifest = PROJECT / "resource-manifest.json"
    catalog = read(manifest)
    row = next(row for row in catalog["resources"] if row["path"] == target)
    if row["artSource"] != HERE.name:
        assert row["sha256"] == sha(before), "Town manifest points to a different source"
        row["previousSource"] = dict(row)
    row.update(sha256=sha(current), source=current.as_posix(), sourceSha256=sha(current), artSource=HERE.name)
    save(MAP, read(current))
    assert sha(MAP) == sha(current)
    save(manifest, catalog)
    registration = HERE / "registration.json"
    save(registration, dict(revision=HERE.name, previous=PRIOR.name,
                            beforeSha256=sha(before), mapSha256=sha(MAP), layoutSha256=sha(HERE / "layout.json"),
                            reference=dict(path="user-reference.png", sha256=sha(HERE / "user-reference.png")),
                            art_source="existing", route="existing registered town textures and animations",
                            scale=FACTOR, newImageCalls=0))
    active = HERE.parent / "mengzhong-active.json"
    saved = read(active)
    saved.update(doorstepRevision=HERE.name, doorstepSource=registration.relative_to(PROJECT).as_posix())
    save(active, saved)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("prepare", "install"))
    action = parser.parse_args().action
    (prepare if action == "prepare" else install)()

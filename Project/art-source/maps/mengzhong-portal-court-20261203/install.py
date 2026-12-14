"""Place the seven existing services on a paved court at the town crossroads."""
from copy import deepcopy
from pathlib import Path
import hashlib
import importlib.util
import json
import shutil
import uuid

from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
REV = HERE.name
OUT = PROJECT.parent / "outputs" / REV
ARCHIVE = HERE.parent / "mengzhong-frontier-market-20261129"
MAP = RES / "data/maps/mengzhong.json"
DEST = RES / "maps" / REV
PRIOR = HERE.parent / "town-taller-walls-life-20261119"
POSITIONS = {
    "smith-npc": (-167, -174),
    "weapon-seller-npc": (132, -184),
    "bloodstone-npc": (344, -42),
    "vip-npc": (258, 125),
    "recycle-npc": (130, 191),
    "gemshop-npc": (-162, 175),
    "tailor-visitor": (-330, 30),
}


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def save(path, value):
    data = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
    if path.exists() and path.read_bytes() == data:
        return
    temp = path.with_suffix(path.suffix + ".writing")
    temp.write_bytes(data)
    temp.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def town_tools():
    spec = importlib.util.spec_from_file_location("previous_town", PRIOR / "town-life.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def project_art():
    textures = HERE / "textures"
    textures.mkdir(exist_ok=True)
    with Image.open(HERE / "workshop-neighbours-master.png") as sheet:
        for name, box, size in [
            ("cottage-east", (0, 0, 1030, sheet.height), (735, 790)),
            ("ambient-neighbours", (1030, 0, sheet.width, sheet.height), (340, 242)),
        ]:
            sprite = sheet.crop(box)
            sprite = sprite.crop(sprite.getchannel("A").point(lambda a: 255 if a > 10 else 0).getbbox())
            sprite.thumbnail(size, Image.Resampling.LANCZOS)
            sprite.save(textures / (name + ".png"))
    with Image.open(HERE / "paving-master.png") as master:
        # The source is an overhead plan. Orient its courses along the town's ground axes.
        rotated = master.rotate(-45, resample=Image.Resampling.BICUBIC, expand=True)
        bbox = rotated.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox()
        return rotated.crop(bbox).resize((810, 492), Image.Resampling.LANCZOS)


def prepare(data):
    paving = project_art()
    source_files = {}
    scene = data["scene"]
    cx, cy = data["portalPlacementOverride"]["roadCenterSource"]
    archive_scene = read(ARCHIVE / "installed-map.json")["scene"]
    archive_props = {p["assetId"]: p for p in archive_scene["props"] if p["role"] == "building"}
    archive_hashes = read(ARCHIVE / "registration.json")["textures"]
    layout = data["approvedLayout"]
    entities = {entry["id"]: entry for entry in layout["entities"]}

    def bind(name, old_key, painted=False):
        source = (HERE if painted else ARCHIVE) / "textures" / (name + ".png")
        if not painted:
            assert sha(source) == archive_hashes["maps/" + ARCHIVE.name + "/" + name]
        source_files[name] = (source, RES / (old_key + ".png.meta"))
        return "maps/" + REV + "/" + name

    for prop in scene["props"]:
        key = prop["assetId"]
        if prop["role"] not in ("building", "npc", "ambience") and key != "town-noticeboard":
            continue
        asset = scene["assets"][key]
        painted = key in ("ambient-neighbours", "cottage-east")
        asset["texture"] = bind(key, asset["texture"], painted)
        source = source_files[key][0]
        asset["sha256"] = sha(source)
        with Image.open(source) as image:
            asset["width"], asset["height"] = image.size
        if prop["role"] == "building":
            if painted:
                prop.update(width=325, height=325 * asset["height"] / asset["width"])
            else:
                prop.update({dim: archive_props[key][dim] for dim in ("width", "height")})
        if prop["role"] != "npc":
            continue
        animation = asset["animation"]
        animation["texture"] = bind(key + "-frames", animation["texture"])
        animation["pixelScale"] = archive_scene["assets"][key]["animation"]["pixelScale"]
        editor_id = prop["editorId"]
        dx, dy = POSITIONS[editor_id]
        x, y = cx + dx, cy + dy
        # depth is the actor's original contact plane. Keep the anchor-to-contact offset.
        shift_x, shift_y = x - prop["x"], y - prop["depth"]
        prop.update(x=x, y=prop["y"] + shift_y, depth=y, flipX=dx > 0)
        entry = entities[editor_id]
        entry.update(x=entry["x"] + shift_x, y=entry["y"] + shift_y,
                     flip=prop["flipX"], facingAxis="v+" if prop["flipX"] else "u+")
        u = (entry["x"] - cx) / 114.75
        v = (entry["y"] - cy) / 70.16639610389612
        entry.update(col=round((v+u)/2), row=round((v-u)/2))

    left, top = round(cx - paving.width / 2), round(cy - paving.height / 2)
    for chunk in scene["floorChunks"]:
        x, y = chunk["x"], chunk["y"]
        crop = (max(0,x-left), max(0,y-top),
                min(paving.width,x+chunk["width"]-left), min(paving.height,y+chunk["height"]-top))
        if crop[0] >= crop[2] or crop[1] >= crop[3]:
            continue
        key = Path(chunk["texture"]).name
        original = RES / (chunk["texture"] + ".png")
        with Image.open(original) as image:
            tile = image.convert("RGBA")
        tile.alpha_composite(paving.crop(crop), (left+crop[0]-x, top+crop[1]-y))
        tile.save(HERE / "textures" / (key + ".png"))
        chunk["texture"] = bind(key, chunk["texture"], painted=True)
        chunk["sha256"] = sha(source_files[key][0])

    layout_source = HERE / "layout.json"
    save(layout_source, dict(previousSource=layout["source"], previousSha256=layout["sha256"],
                             court=dict(center=[cx, cy], width=paving.width, height=paving.height),
                             entities=layout["entities"]))
    layout.update(source=layout_source.relative_to(PROJECT).as_posix(), sha256=sha(layout_source))
    data["portalCourtRevision"] = REV
    scene["registrySha256"] = hashlib.sha256(json.dumps(
        [scene["assets"], scene["floorChunks"], scene["props"]], sort_keys=True).encode()).hexdigest()
    return source_files


def install():
    before = read(HERE / "before-map.json")
    data = deepcopy(before)
    current = read(MAP)
    assert current == before or current == read(HERE / "installed-map.json"), "Town changed during preparation"
    sources = prepare(data)
    helper = town_tools()
    helper.REV = REV
    DEST.mkdir(exist_ok=True)
    rows = {}

    def record(target, source):
        key = target.relative_to(PROJECT).as_posix()
        rows[key] = dict(path=key, sha256=sha(target), source=source.as_posix(),
                         sourceSha256=sha(source), artSource=REV)

    folder_meta = read(DEST.parent / "town-art-redraw-20261118.meta")
    folder_meta["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, REV + "/directory"))
    save(DEST.with_suffix(".meta"), folder_meta)
    record(DEST.with_suffix(".meta"), DEST.with_suffix(".meta"))
    for key, (source, template) in sources.items():
        target = DEST / source.name
        if not target.exists() or sha(target) != sha(source):
            shutil.copyfile(source, target)
        with Image.open(source) as im:
            meta = helper.texture_meta(template, key, *im.size)
        target_meta = target.with_suffix(".png.meta")
        save(target_meta, meta)
        record(target, source)
        record(target_meta, target_meta)
    assert read(MAP) == current
    save(HERE / "installed-map.json", data)
    save(MAP, data)
    record(MAP, HERE / "installed-map.json")
    manifest_path = PROJECT / "resource-manifest.json"
    manifest = read(manifest_path)
    for i, previous in enumerate(manifest["resources"]):
        if previous["path"] in rows:
            updated = rows.pop(previous["path"])
            if previous.get("artSource") != REV:
                updated["previousSource"] = previous
            elif "previousSource" in previous:
                updated["previousSource"] = previous["previousSource"]
            manifest["resources"][i] = updated
    manifest["resources"].extend(rows.values())
    manifest["resourceCount"] = len(manifest["resources"])
    save(manifest_path, manifest)
    save(HERE / "registration.json", dict(revision=REV, beforeSha256=sha(HERE / "before-map.json"),
         mapSha256=sha(MAP), archive=(ARCHIVE / "registration.json").relative_to(PROJECT).as_posix(),
         art_source=["existing", "host_image"], route="built-in image_gen", estimateUsd=None,
         masters={p.name: sha(p) for p in HERE.glob("*-master.png")},
         prompts="generation-prompts.json", textures={k: sha(src) for k,(src,_) in sources.items()}))
    active_path = HERE.parent / "mengzhong-active.json"
    active = read(active_path)
    active.update(portalCourtRevision=REV, portalCourtSource=(HERE / "registration.json").relative_to(PROJECT).as_posix())
    save(active_path, active)
    print(f"Installed {len(sources)} textures and {len(POSITIONS)} ring positions")


if __name__ == "__main__":
    install()

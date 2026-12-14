"""Prepare a taller city wall and decorative town scenes from registered artwork."""

import argparse
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import shutil
import sys
import uuid

import cv2
import numpy as np
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RES = ROOT / "assets/resources"
REV = HERE.name
OUT = ROOT.parent / "outputs" / REV
PREVIOUS = "town-environment-axes-20261118"
OLD_OUT = OUT.parent / PREVIOUS
RUNTIME = RES / "maps" / REV
TEXTURES = HERE / "textures"
MAP_FILE = RES / "data/maps/mengzhong.json"
NPC_FILE = RES / "data/mengzhong-npcs.json"
ACTIVE_FILE = ROOT / "art-source/maps/mengzhong-active.json"
MANIFEST = ROOT / "resource-manifest.json"
ASSET_PREFIX = f"maps/{REV}/"
SIZE = 6144
TILE = 1024

sys.path.insert(0, str(HERE.parent / PREVIOUS))
from art import SLOPE, align_band, resized, sprites  # noqa: E402


def read(file):
    return json.loads(file.read_text(encoding="utf-8-sig"))


def save(file, data):
    tmp = file.with_name(file.name + ".writing")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(file)


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def pack_asset(key, image, art_source):
    file = TEXTURES / (key + ".png")
    image.save(file)
    return dict(texture=ASSET_PREFIX + key, width=image.width, height=image.height, sha256=sha(file),
                art_source=art_source)


def tall_wall_module():
    section, tower = sprites("masonry", 2)
    aligned, intercept = align_band(section, (.14, .84), 1)
    spacing = 2700 / 11
    scale = spacing / (aligned.width * .94)
    wall = resized(aligned, (aligned.width * scale, aligned.height * scale))
    bed = intercept * scale
    # Flatten the isometric axis while working on the stone courses.
    level = 115
    width = wall.width
    flat = cv2.warpAffine(np.asarray(wall.convert("RGBa")),
                          np.float32([[1, 0, 0], [-SLOPE, 1, level-bed]]),
                          (width, 132), flags=cv2.INTER_CUBIC)
    bottom = 131 - np.argmax((flat[:, :, 3] > 110)[::-1], axis=0)
    bottom = np.minimum(bottom, level + 1)
    x, y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(-16, 148, dtype=np.float32))
    cut = bottom - 20
    course_height = 12
    extra_courses = 3
    raise_by = course_height * extra_courses
    band = (y >= cut - raise_by) & (y < cut)
    course = np.floor((y - cut + raise_by) / course_height)
    # Offset the joints in adjacent courses. The terminal bevel retains its own shape.
    offsets = np.array([17, 0, 9], dtype=np.float32)
    shifted = 2 + (x - 2 + offsets[np.clip(course.astype(int), 0, 2)]) % 235
    shifted = np.where((x >= 2) & (x < 237), shifted, x)
    sample_x = np.where(band, shifted, x).astype(np.float32)
    sample_y = np.where(y < cut, y + raise_by, y)
    sample_y[band] = ((y - cut) % course_height + bottom[np.rint(sample_x).astype(int)] - 28)[band]
    flat = cv2.remap(flat, sample_x, sample_y.astype(np.float32), cv2.INTER_CUBIC)
    # Both ends of this 180-pixel run cut through the same phase of the coping.
    # Project the continuous strip once so individual runs share the same bed line.
    flat = np.tile(flat[:, 46:226], (1, 15, 1))
    inset = 144
    run = 2700
    array = cv2.warpAffine(flat, np.float32([[1, 0, 0], [SLOPE, 1, inset-level-16]]),
                           (run, round(inset + SLOPE * run + 12)), flags=cv2.INTER_CUBIC)
    module = Image.fromarray(array, "RGBa").convert("RGBA")
    tower_scale = 118 / tower.width
    tower = resized(tower, (tower.width * tower_scale, tower.height * tower_scale))
    return module, tower, inset


def walls(data):
    scene = data["scene"]
    old = {p["assetId"]: p for p in scene["props"] if p["role"] == "city-wall"}
    scene["props"] = [p for p in scene["props"] if p["role"] != "city-wall"]
    for key in old:
        scene["assets"].pop(key)
    module, tower, inset = tall_wall_module()
    mirrored = ImageOps.mirror(module)
    top = np.array([3072., 1520.])
    right = top + [2700, 2700 * SLOPE]
    left = top + [-2700, 2700 * SLOPE]
    bottom = top + [0, 5400 * SLOPE]
    report = {}
    for layer, prefix, sides, corners in (
        ("rear", "rear", ((top, right), (top, left)), (top,)),
        ("objects", "front", ((left, bottom), (right, bottom)), (left, right, bottom)),
    ):
        whole = Image.new("RGBA", (SIZE, SIZE))
        for start, end in sides:
            x = round(min(start[0], end[0]))
            piece = module if end[0] > start[0] else mirrored
            whole.alpha_composite(piece, (x, round(start[1] - inset)))
        for x, y in corners:
            whole.alpha_composite(tower, (round(x - tower.width / 2), round(y - tower.height)))
        original = Image.new("RGBA", whole.size)
        source_scene = read(HERE / "before-map.json")["scene"]
        for p in old.values():
            if p["layer"] == layer:
                asset = source_scene["assets"][p["assetId"]]
                original.alpha_composite(Image.open(RES / (asset["texture"]+".png")).convert("RGBA"),
                                         (round(p["x"]), round(p["y"])))
        previous = np.asarray(original.getchannel("A")) > 96
        current = np.asarray(whole.getchannel("A")) > 96
        cols = np.r_[700:2500, 3600:5400]
        old_top = previous[:, cols].argmax(axis=0)
        new_top = current[:, cols].argmax(axis=0)
        old_foot = SIZE - 1 - previous[::-1, cols].argmax(axis=0)
        new_foot = SIZE - 1 - current[::-1, cols].argmax(axis=0)
        raise_median = float(np.median(old_top-new_top))
        foot_median = float(np.median(np.abs(new_foot-old_foot)))
        assert raise_median > 35 and foot_median <= 2, (raise_median, foot_median)
        painted = 0
        for row in range(SIZE // TILE):
            for col in range(SIZE // TILE):
                x, y = col * TILE, row * TILE
                part = whole.crop((x, y, x+TILE, y+TILE))
                trimmed = part.getbbox()
                if trimmed is None:
                    continue
                key = f"{prefix}-wall-{col}-{row}"
                part = part.crop(trimmed)
                scene["assets"][key] = pack_asset(key, part, "existing")
                scene["props"].append(dict(assetId=key, x=x+trimmed[0], y=y+trimmed[1], scale=1,
                                           pivot=[0, 0], rotation=0, layer=layer,
                                           depth=0 if layer == "rear" else 6000, role="city-wall"))
                painted += np.count_nonzero(np.asarray(part.getchannel("A")) > 96)
        assert painted == np.count_nonzero(current), "A wall crop lost painted pixels"
        report[layer] = dict(medianCrestLiftPx=raise_median, medianFootShiftPx=foot_median,
                             medianOldHeightPx=float(np.median(old_foot-old_top)),
                             medianNewHeightPx=float(np.median(new_foot-new_top)),
                             paintedPixels=int(painted))
    report["addedCourses"] = 3
    report["towerArtWidthPx"] = tower.width
    save(OUT / "wall-measurements.json", report)


def ambience(data):
    sheet = Image.open(HERE / "ambient-original.png")
    assert sheet.mode == "RGBA" and sheet.size == (1536, 1024)
    placements = [
        ("ambient-neighbours", 2770, 3650, 121),
        ("ambient-angler", 2817, 4368, 91),
        ("ambient-hens", 1635, 3145, 115),
        ("ambient-supplies", 2680, 2630, 124),
    ]
    scene = data["scene"]
    for index, (key, x, y, height) in enumerate(placements):
        left = (index % 2) * 768
        top = (index // 2) * 512
        pixels = np.array(sheet.crop((left, top, left+768, top+512)))
        assert max(pixels[0, :, 3].max(), pixels[-1, :, 3].max(),
                   pixels[:, 0, 3].max(), pixels[:, -1, 3].max()) < 12, key
        # Discard isolated almost-transparent grain outside the feathered silhouette.
        pixels[pixels[:, :, 3] < 9] = 0
        image = Image.fromarray(pixels)
        image = image.crop(image.getbbox())
        width = round(height * image.width / image.height)
        image = resized(image, (width*2, height*2))
        scene["assets"][key] = pack_asset(key, image, "host_image")
        # The seated fisher's stool rather than the rod registers to the bank.
        pivot = [.36 if key == "ambient-angler" else .5, .98]
        scene["props"].append(dict(assetId=key, x=x, y=y, scale=.5, pivot=pivot,
                                   rotation=0, layer="objects", depth=y, role="ambience"))


def render(data):
    scene = data["scene"]
    floor = Image.new("RGBA", (SIZE, SIZE))
    for chunk in scene["floorChunks"]:
        with Image.open(RES / (chunk["texture"]+".png")) as tile:
            floor.paste(tile,(chunk["x"],chunk["y"]))
    for prop in sorted(scene["props"], key=lambda p: (p["layer"] != "rear", p["depth"])):
        asset = scene["assets"][prop["assetId"]]
        key = asset["texture"]
        source = TEXTURES / (prop["assetId"]+".png") if key.startswith(ASSET_PREFIX) else RES / (key+".png")
        if "animation" in asset:
            ani = asset["animation"]
            fr = ani["frames"][0]
            with Image.open(RES / (ani["texture"]+".png")) as sheet:
                im = sheet.crop((fr["x"], fr["y"], fr["x"]+ani["frameWidth"], fr["y"]+ani["frameHeight"]))
            scale = ani["pixelScale"]
            px, py = ani["anchor"]
            dx, dy = ani["offset"]
            if prop.get("flipX"):
                dx = -dx
                px = im.width-px
            x, y = prop["x"]+dx-px*scale, prop["y"]-dy-py*scale
            w, h = round(im.width*scale), round(im.height*scale)
        else:
            im = Image.open(source).convert("RGBA")
            w, h = (round(prop.get(dim, asset[dim]*prop["scale"])) for dim in ("width", "height"))
            x, y = prop["x"]-w*prop["pivot"][0], prop["y"]-h*prop["pivot"][1]
        if prop.get("flipX"):
            im = ImageOps.mirror(im)
        floor.alpha_composite(resized(im, (w,h)), (round(x),round(y)))
    return floor


def prepare():
    TEXTURES.mkdir(exist_ok=True)
    old = read(HERE/"before-map.json")
    data = deepcopy(old)
    walls(data)
    ambience(data)
    scene = data["scene"]
    own = [a for a in scene["assets"].values() if a["texture"].startswith(ASSET_PREFIX)]
    scene["registrySha256"] = hashlib.sha256(
        (old["scene"]["registrySha256"] + json.dumps(own, sort_keys=True)).encode()).hexdigest()
    data["ambienceRevision"] = REV
    save(HERE/"installed-map.json", data)
    for name, source in (("before", old), ("after", data)):
        overview = render(source)
        overview.crop((180, 1130, 5964, 5010)).resize((1735, 1164), Image.Resampling.LANCZOS).convert("RGB").save(
            OUT / f"overview-{name}.jpg", quality=94)
        if name == "after":
            overview.resize((1536, 1536), Image.Resampling.LANCZOS).save(OUT/"scene-preview-image.png")
            for p in scene["props"]:
                if p["role"] == "ambience":
                    x, y = round(p["x"]), round(p["y"])
                    overview.crop((x-220, y-200, x+220, y+130)).convert("RGB").save(
                        OUT / (p["assetId"]+".jpg"), quality=94)
    shutil.copyfile(OLD_OUT/"native-material-mask.png", OUT/"native-material-mask.png")
    bundle = read(OLD_OUT/"map-bundle.json")
    bundle["name"] = "Mengzhong taller wall and village life"
    bundle["layers"][0]["sha256"] = sha(OUT/"scene-preview-image.png")
    bundle["provenance"].update(tool="town-life.py", version=REV, art_source="mixed",
                                route="existing painted masonry and built-in image_gen",
                                scope="24 wall slices and four decorative groups; collision grid unchanged.",
                                limits="Static scene adapter; Cocos renders separate native placements.",
                                inputs=[dict(path="ambient-original.png", sha256=sha(HERE/"ambient-original.png")),
                                        dict(path="masonry.png", sha256=sha(OLD_OUT/"originals/masonry.png"))])
    save(OUT/"map-bundle.json", bundle)
    for name, src in (("ambient-original.png", HERE/"ambient-original.png"), ("masonry.png", OLD_OUT/"originals/masonry.png")):
        shutil.copyfile(src, OUT/name)


def texture_meta(template, key, w, h):
    meta = read(template)
    uid = str(uuid.uuid5(uuid.NAMESPACE_URL, REV+"/"+key))
    meta = json.loads(json.dumps(meta).replace(meta["uuid"], uid))
    for sub in meta["subMetas"].values():
        sub["displayName"] = key
    frame = meta["subMetas"]["f9941"]["userData"]
    frame.update(width=w, height=h, rawWidth=w, rawHeight=h)
    frame["vertices"].update(
        rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
        uv=[0,h,w,h,0,0,w,0], minPos=[-w/2,-h/2,0], maxPos=[w/2,h/2,0])
    return meta


def assets_for(data):
    return {k: a for k, a in data["scene"]["assets"].items() if a["texture"].startswith(ASSET_PREFIX)}


def install():
    before = HERE / "before-map.json"
    assert MAP_FILE.read_bytes() == before.read_bytes(), "Town changed since the art pass began"
    assert ACTIVE_FILE.read_bytes() == (HERE/"before-active.json").read_bytes()
    data = read(HERE/"installed-map.json")
    verify_delta(read(before), data)
    manifest = read(MANIFEST)
    map_key = MAP_FILE.relative_to(ROOT).as_posix()
    current_row, = [row for row in manifest["resources"] if row["path"] == map_key]
    assert current_row["sha256"] == sha(MAP_FILE)
    assert not RUNTIME.exists() and not RUNTIME.with_suffix(".meta").exists(), "Revision is already present"
    RUNTIME.mkdir()
    directory = read(RUNTIME.parent / (PREVIOUS+".meta"))
    directory["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, REV+"/directory"))
    save(RUNTIME.with_suffix(".meta"), directory)
    rows = manifest["resources"]

    def record(path, source):
        return dict(path=path.relative_to(ROOT).as_posix(), sha256=sha(path), source=source.as_posix(),
                    sourceSha256=sha(source), artSource=REV)

    template = RUNTIME.parent / PREVIOUS / "rear-wall-2-1.png.meta"
    for key, asset in assets_for(data).items():
        source = TEXTURES / (key+".png")
        target = RUNTIME / source.name
        shutil.copyfile(source, target)
        meta = target.with_suffix(".png.meta")
        save(meta, texture_meta(template, key, asset["width"], asset["height"]))
        rows.extend((record(target, source), record(meta, meta)))
    rows.append(record(RUNTIME.with_suffix(".meta"), RUNTIME.with_suffix(".meta")))
    save(MAP_FILE, data)
    assert MAP_FILE.read_bytes() == (HERE/"installed-map.json").read_bytes()
    rows[rows.index(current_row)] = dict(record(MAP_FILE, HERE/"installed-map.json"), previousSource=current_row)
    manifest["resourceCount"] = len(rows)
    save(MANIFEST, manifest)
    active = read(ACTIVE_FILE)
    active.update(ambienceRevision=REV, ambienceSource=(HERE/"registration.json").relative_to(ROOT).as_posix())
    save(ACTIVE_FILE, active)
    save(HERE/"registration.json", dict(
        status="installed", revision=REV, beforeSha256=sha(before), mapSha256=sha(MAP_FILE),
        npcConfigurationSha256=sha(NPC_FILE), beforeSource=active["noticeboardSource"],
        assetCount=len(assets_for(data)), wallSourceSha256=sha(OLD_OUT/"originals/masonry.png"),
        ambience=dict(art_source="host_image", route="built-in image_gen", estimateUsd=None,
                      original="ambient-original.png", sha256=sha(HERE/"ambient-original.png"),
                      prompt="ambient-prompt.txt", references={"npc-style.png":sha(HERE/"npc-style.png"),
                                                             "game-390-pond.png":sha(OLD_OUT/"game-390-pond.png")})))


def verify_delta(before, data):
    prev, current = deepcopy(before), deepcopy(data)
    assert current.pop("ambienceRevision") == REV
    for d in (prev, current):
        scene = d["scene"]
        del scene["registrySha256"]
        ignored = {p["assetId"] for p in scene["props"] if p["role"] in ("city-wall","ambience")}
        scene["props"] = [p for p in scene["props"] if p["assetId"] not in ignored]
        scene["assets"] = {k: a for k, a in scene["assets"].items() if k not in ignored}
    assert prev == current, "Gameplay or unrelated scenery changed"
    ambience = [p for p in data["scene"]["props"] if p["role"] == "ambience"]
    assert len(ambience) == 4 and all(p["pivot"][1] == .98 and p["depth"] == p["y"] for p in ambience)
    npcs = read(NPC_FILE)
    assert len(npcs["npcs"]) == 7 and all(p["assetId"] not in json.dumps(npcs) for p in ambience)


def ground_pixel(scene, point):
    x, y = point
    tile = next(c for c in scene["floorChunks"]
                if c["x"] <= x < c["x"]+c["width"] and c["y"] <= y < c["y"]+c["height"])
    with Image.open(RES/(tile["texture"]+".png")) as image:
        return image.getpixel((x-tile["x"], y-tile["y"]))[:3]


def verify_ambience_ground(data):
    scene = data["scene"]
    props = {p["assetId"]: p for p in scene["props"] if p["role"] == "ambience"}
    angle = props["ambient-angler"]
    # Local contacts measured on the rendered sheet, with the position as origin.
    tip = (angle["x"]+79, angle["y"]-7)
    pond = next(b for b in data["landscape"]["blockers"] if b["id"]=="pond-south")
    clearance = cv2.pointPolygonTest(np.array(pond["points"], dtype=np.float32), tip, True)
    _, g, b = ground_pixel(scene, tip)
    assert clearance >= 25 and b > g, ("Angler line misses water", tip, clearance)
    hens = props["ambient-hens"]
    feet = [(hens["x"]+x, hens["y"]+y) for x,y in ((-47,-4),(13,-5),(52,-5))]
    for point in feet:
        r, g, b = ground_pixel(scene, point)
        assert g > r and g > 2*b, ("Hens scene lacks grass", point, (r,g,b))
    print(f"PASS hens and feeder on grass; fishing line tip {clearance:.1f} source px inside pond")


def verify():
    data = read(MAP_FILE)
    previous = read(HERE/"before-map.json")
    verify_delta(previous, data)
    assert data == read(HERE/"installed-map.json")
    verify_ambience_ground(data)
    reg = read(HERE/"registration.json")
    assert sha(MAP_FILE) == reg["mapSha256"] and sha(NPC_FILE) == reg["npcConfigurationSha256"]
    assert read(ACTIVE_FILE)["ambienceRevision"] == REV
    rows = {r["path"]:r["sha256"] for r in read(MANIFEST)["resources"]}
    for key, a in assets_for(data).items():
        file = RES/(a["texture"]+".png")
        assert sha(file) == a["sha256"] == sha(TEXTURES/file.name) == rows[file.relative_to(ROOT).as_posix()]
        with Image.open(file) as im:
            assert im.mode == "RGBA" and im.size == (a["width"], a["height"]) and im.getbbox()
        assert rows[file.with_suffix(".png.meta").relative_to(ROOT).as_posix()] == sha(file.with_suffix(".png.meta"))
    rows_checked = [p for p in data["scene"]["props"] if p["role"] == "city-wall"]
    print(f"PASS {len(rows_checked)} wall slices, 4 decorative scenes, unchanged collision and 7 services")
    return data


def compiled(http=None, desktop=False, release=None):
    from urllib.request import urlopen
    data = verify()
    build = ROOT/"build"
    release = release or read(build/"mobile-web/current.json")["release"]
    assert not desktop or not http, "HTTP checks use the released player"
    root = build/"web-desktop" if desktop else build/"mobile-web"/release
    assets = assets_for(data)
    for a in assets.values():
        uid = read(RES/(a["texture"]+".png.meta"))["uuid"]
        folder = "resources" if desktop else "map-mengzhong"
        extension = ".png" if desktop else ".webp"
        file, = (root/"assets"/folder/"native"/uid[:2]).glob(uid+"*"+extension)
        expected = a["sha256"]
        if not desktop:
            cache = ROOT/"temp/mobile-web-project/texture-cache"/f"player-v2-q85-{expected}.webp"
            expected = sha(cache)
        assert sha(file) == expected, file
        if http:
            with urlopen(http.rstrip("/")+"/v/"+release+"/"+file.relative_to(root).as_posix(), timeout=20) as response:
                assert hashlib.sha256(response.read()).hexdigest() == expected
    for source in (MAP_FILE,NPC_FILE):
        uid = read(source.with_suffix(".json.meta"))["uuid"]
        file, = (root/"assets/resources/import"/uid[:2]).glob(uid+"*.json")
        assert read(file)[5][0][2] == read(source)
        if http:
            with urlopen(http.rstrip("/")+"/v/"+release+"/"+file.relative_to(root).as_posix(), timeout=20) as response:
                assert response.read() == file.read_bytes()
    print(f"PASS {'desktop' if desktop else release}: compiled map, services and {len(assets)} new textures")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("prepare","install","verify","compiled","http_verify"))
    parser.add_argument("--base",default="http://127.0.0.1:9400")
    parser.add_argument("--desktop",action="store_true")
    parser.add_argument("--release")
    args = parser.parse_args()
    if args.command in ("compiled","http_verify"):
        compiled(args.base if args.command=="http_verify" else None, args.desktop, args.release)
    else:
        globals()[args.command]()

"""Install the regenerated forge and trim stray alpha from adjacent cutouts."""
import hashlib
import importlib.util
import json
import shutil
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RESOURCES = PROJECT / "assets/resources"
MAP = RESOURCES / "data/maps/mengzhong.json"
REVISION = HERE.name
RUNTIME = RESOURCES / "maps" / REVISION
OUT = PROJECT.parent / "outputs" / REVISION

# Cut only copied terrain or adjacent masonry outside each finished silhouette.
REMNANTS = {
    "outdoor-anvil": [
        [(112,14),(113,23),(113,53),(79,53),(78,44),(72,41),(72,35),
         (76,31),(83,28),(99,24),(105,19),(106,14)],
        [(0,16),(8,18),(14,22),(26,27),(32,30),(33,34),(31,40),
         (25,44),(12,44),(0,45)],
    ],
    "cottage-west": [[(208,0),(361,0),(361,24),(208,24)]],
    "vip-arch": [
        [(0,0),(200,0),(200,67),(187,65),(176,60),(167,54),(160,46),
         (159,39),(162,32),(164,24),(162,17),(157,13),(151,12),(146,14),
         (143,19),(136,24),(123,27),(105,27),(88,27),(75,25),(65,22),
         (62,18),(58,14),(54,13),(49,16),(48,22),(48,31),(47,40),
         (39,46),(32,52),(23,57),(14,59),(0,59)],
    ],
    "vip-wing": [
        [(0,0),(72,0),(70,9),(72,19),(77,25),(69,33),(58,42),(44,49),(0,61)],
        [(329,0),(401,0),(401,57),(355,53),(344,49),(334,43),(326,33),(324,25),(329,15)],
    ],
    "cottage-east": [
        [(92,0),(248,0),(241,18),(242,24),(233,32),(220,40),(209,45),
         (190,48),(173,48),(171,53),(173,62),(179,64),(175,76),(170,91),
         (163,103),(155,107),(151,112),(151,121),(155,128),(161,132),
         (150,136),(136,139),(127,144),(125,153),(115,155),(104,151),(95,148)],
    ],
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def trim_remnants(image, polygons):
    rgba = np.asarray(image).copy()
    mask = np.zeros(rgba.shape[:2], dtype=np.uint8)
    cv2.fillPoly(mask, [np.int32(polygon) for polygon in polygons], 255, cv2.LINE_AA)
    rgba[:,:,3] = np.uint8(np.rint(rgba[:,:,3] * (1 - mask / 255.0)))
    return Image.fromarray(rgba)


def prepare():
    data = read(HERE / "baseline-map.json")
    scene = data["scene"]
    props = scene["props"]
    removed = [prop["assetId"] for prop in props if prop.get("role") == "npc"]
    assert len(removed) == len(set(removed)) == 7
    scene["props"] = [prop for prop in props if prop["assetId"] not in removed]
    for key in removed:
        del scene["assets"][key]
    scene["hideTownNpcs"] = True
    detail = {}
    for key in ("subject-smith-building", *REMNANTS):
        asset = scene["assets"][key]
        source = RESOURCES / (asset["texture"] + ".png")
        original = Image.open(source).convert("RGBA")
        if key == "subject-smith-building":
            with Image.open(HERE / "forge-repair-master.png") as master:
                assert master.mode == "RGBA"
                result = master.resize(original.size, Image.Resampling.LANCZOS)
            alpha = np.asarray(result)[:,:,3]
            assert alpha[313,400:515].min() > 230, "Continuous stone footing under the counter"
            assert alpha[350,405:510].max() < 8, "Preserve the open ground in front of the footing"
        else:
            result = trim_remnants(original, REMNANTS[key])
            assert np.array_equal(np.asarray(original)[:,:,:3], np.asarray(result)[:,:,:3])
        target = HERE / "textures" / (key + ".png")
        result.save(target)
        old_alpha = np.asarray(original)[:,:,3]
        new_alpha = np.asarray(result)[:,:,3]
        detail[key] = {"previous": asset["texture"],
                       "alphaModified": int(np.count_nonzero(old_alpha != new_alpha))}
        asset.update(texture=f"maps/{REVISION}/{key}", sha256=sha(target))
    digest = json.dumps([scene["props"], scene["floorChunks"], scene["assets"]], sort_keys=True)
    scene["registrySha256"] = hashlib.sha256(digest.encode()).hexdigest()
    data["revision"] = REVISION
    write(HERE / "installed-map.json", data)
    write(OUT / "patch-report.json", {"removedNpcs": removed, "art": detail})


def install():
    installed = HERE / "installed-map.json"
    record = HERE / "registration.json"
    last_install = read(record)["mapSha256"] if record.is_file() else None
    if sha(MAP) not in {sha(HERE / "baseline-map.json"), sha(installed), last_install}:
        current, prepared = read(MAP), read(installed)
        for candidate in (current, prepared):
            candidate["scene"].pop("registrySha256")
        assert current == prepared, "Map changed in a separate task"
    report = read(OUT / "patch-report.json")
    metadata_tool = HERE.parent / "town-taller-walls-life-20261119/town-life.py"
    spec = importlib.util.spec_from_file_location("asset_metadata", metadata_tool)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV = REVISION
    folder = read(HERE.parent / "mengzhong-apron-mouths-20261205/directory.meta")
    folder["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, REVISION + "/directory"))
    write(HERE / "directory.meta", folder)
    pairs = [(HERE / "directory.meta", RUNTIME.with_suffix(".meta"))]
    for key, row in report["art"].items():
        png = HERE / "textures" / (key + ".png")
        metadata = png.with_suffix(".png.meta")
        template = RESOURCES / (row["previous"] + ".png.meta")
        with Image.open(png) as image:
            write(metadata, helper.texture_meta(template, key, *image.size))
        pairs.extend(((png, RUNTIME / png.name), (metadata, RUNTIME / metadata.name)))
    pairs.append((installed, MAP))
    manifest = PROJECT / "resource-manifest.json"
    registry = read(manifest)
    rows = {row["path"]: row for row in registry["resources"]}
    RUNTIME.mkdir(exist_ok=True)
    receipts = []
    for source, target in pairs:
        relative = target.relative_to(PROJECT).as_posix()
        if relative not in rows:
            rows[relative] = {"path": relative}
            registry["resources"].append(rows[relative])
        row = rows[relative]
        if row.get("artSource") and row["artSource"] != REVISION:
            row["previousSource"] = row.copy()
        digest = sha(source)
        row.update(sha256=digest, source=source.as_posix(), sourceSha256=digest, artSource=REVISION)
        temporary = target.with_suffix(target.suffix + ".writing")
        shutil.copyfile(source, temporary)
        temporary.replace(target)
        assert sha(target) == digest
        receipts.append({"runtime": relative, "source": source.relative_to(PROJECT).as_posix(), "sha256": digest})
    registry["resourceCount"] = len(registry["resources"])
    write(manifest, registry)
    write(record, {"revision": REVISION,
                   "previousSource": f"art-source/maps/mengzhong-apron-mouths-20261205/registration.json",
                   "art_source": ["host_image", "existing"],
                   "guideSources": {p.name: sha(p) for p in (HERE / "forge-repair-master.png", HERE / "prompt.txt")},
                   "mapSha256": sha(MAP), "receipts": receipts})
    active = HERE.parent / "mengzhong-active.json"
    state = read(active)
    state.update(foundationsRevision=REVISION, foundationsSource=record.relative_to(PROJECT).as_posix())
    write(active, state)


if __name__ == "__main__":
    import sys
    {"prepare": prepare, "install": install}[sys.argv[1]]()

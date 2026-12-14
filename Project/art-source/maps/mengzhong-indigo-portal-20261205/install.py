"""Register the blue-glazed gate on the existing Mengzhong world-map landmark."""

import argparse
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import uuid

from PIL import Image

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parents[2]
RESOURCE = PROJECT / "assets/resources"
MAP = RESOURCE / "data/maps/mengzhong.json"
MANIFEST = PROJECT / "resource-manifest.json"
ACTIVE = ROOT.parent / "mengzhong-active.json"
PORTAL = "mengzhong-center-teleport-stone"
PREVIOUS = "mengzhong-jade-portal-20261205"


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def atomic_write(path, data):
    stage = path.with_suffix(path.suffix + ".writing")
    stage.write_bytes(data)
    stage.replace(path)


def path_in_project(path):
    return path.relative_to(PROJECT).as_posix()


def make_meta(source_root, runtime, previous):
    spec = importlib.util.spec_from_file_location("town_texture_meta", ROOT.parent / "town-taller-walls-life-20261119/town-life.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.REV = source_root.name
    template = RESOURCE / "maps" / previous
    directory = read(template.with_suffix(".meta"))
    directory["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, source_root.name + "/directory"))
    directory_source = source_root / "directory.meta"
    atomic_write(directory_source, encoded(directory))
    assets = [(directory_source, runtime.with_suffix(".meta"))]
    for name in ("portal", "portal-current"):
        source = source_root / "textures" / (name + ".png")
        meta = source.with_suffix(".png.meta")
        with Image.open(source) as image:
            data = module.texture_meta(template / (name + ".png.meta"), name, *image.size)
        atomic_write(meta, encoded(data))
        assets.extend([(source, runtime / source.name), (meta, runtime / meta.name)])
    return assets


def install(source_root):
    config = source_root / "config.json"
    options = read(config) if config.exists() else {}
    revision = source_root.name
    previous = options.get("previousRevision", PREVIOUS)
    guides = options.get("guideSources",
                         ("reference.png", "upright.png", "master.png", "style-paving.png", "prompts.json"))
    out = PROJECT.parent / "outputs" / revision
    runtime = RESOURCE / "maps" / revision
    current_map = MAP.read_bytes()
    current_manifest = MANIFEST.read_bytes()
    current_active = ACTIVE.read_bytes()
    before = out / "before-map.json"
    installed = json.loads(current_map)
    assert installed.get("portalArtRevision") in {previous, revision}
    if not before.exists():
        assert installed.get("portalArtRevision") == previous
        before.write_bytes(current_map)

    scene = installed["scene"]
    gate, = [prop for prop in scene["props"] if prop["assetId"] == PORTAL]
    animation = read(source_root / "frames.json")
    width, height, scale = (animation[key] for key in ("frameWidth", "frameHeight", "pixelScale"))
    gate.update(width=width * scale, height=height * scale, scale=scale)
    prefix = "maps/" + revision
    still = source_root / "textures/portal.png"
    scene["assets"][PORTAL] = {
        "texture": prefix + "/portal", "width": width, "height": height,
        "sha256": sha(still.read_bytes()),
        "animation": {"texture": prefix + "/portal-current", **animation},
    }
    registry = json.dumps([scene["props"], scene["floorChunks"], scene["assets"]], sort_keys=True)
    scene["registrySha256"] = sha(registry.encode())
    installed["portalArtRevision"] = revision

    # The map differs only in the registered sprite, its visual bounds and revision.
    checked = copy.deepcopy(installed)
    original = json.loads(current_map)
    checked["portalArtRevision"] = original["portalArtRevision"]
    checked["scene"]["registrySha256"] = original["scene"]["registrySha256"]
    checked["scene"]["assets"][PORTAL] = original["scene"]["assets"][PORTAL]
    for prop, prior in zip(checked["scene"]["props"], original["scene"]["props"], strict=True):
        if prop["assetId"] == PORTAL:
            for key in ("width", "height", "scale"):
                prop[key] = prior[key]
    assert checked == original

    pairs = make_meta(source_root, runtime, previous)
    installed_copy = source_root / "installed-map.json"
    atomic_write(installed_copy, encoded(installed))
    pairs.append((installed_copy, MAP))
    manifest = json.loads(current_manifest)
    records = {row["path"]: row for row in manifest["resources"]}
    receipts = []
    payloads = []
    for source, target in pairs:
        blob = source.read_bytes()
        digest = sha(blob)
        relative = path_in_project(target)
        if relative not in records:
            records[relative] = {"path": relative}
            manifest["resources"].append(records[relative])
        record = records[relative]
        if len(record) > 1 and record.get("artSource") != revision:
            record["previousSource"] = dict(record)
        record.update(sha256=digest, source=source.as_posix(), sourceSha256=digest, artSource=revision)
        payloads.append((target, blob))
        receipts.append({"runtime": relative, "source": path_in_project(source), "sha256": digest})
    manifest["resourceCount"] = len(manifest["resources"])
    registration = {
        "revision": revision, "previousRevision": previous,
        "art_source": options.get("artSource", "host_image"),
        "route": options.get("artRoute", "Codex built-in ImageGen"),
        "guideSources": {name: sha((source_root / name).read_bytes()) for name in guides},
        "frameProcessing": (ROOT / "build_frames.py").relative_to(source_root.parent).as_posix()
                           if source_root != ROOT else "build_frames.py",
        "mapSha256": sha(encoded(installed)),
        "atlasSha256": sha((source_root / "textures/portal-current.png").read_bytes()),
        "receipts": receipts,
    }
    active = json.loads(current_active)
    active.update(portalArtRevision=revision, portalArtSource=path_in_project(source_root / "registration.json"))
    assert (MAP.read_bytes(), MANIFEST.read_bytes(), ACTIVE.read_bytes()) == (current_map, current_manifest, current_active)
    runtime.mkdir(exist_ok=True)
    for target, blob in payloads:
        atomic_write(target, blob)
        assert target.read_bytes() == blob
    atomic_write(MANIFEST, encoded(manifest))
    atomic_write(source_root / "registration.json", encoded(registration))
    atomic_write(ACTIVE, encoded(active).replace(b"\n", b"\r\n"))
    print(json.dumps({key: registration[key] for key in ("revision", "mapSha256", "atlasSha256")}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", default=ROOT, type=Path)
    install(parser.parse_args().source.resolve())

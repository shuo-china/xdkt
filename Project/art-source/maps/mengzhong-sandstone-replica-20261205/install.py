"""Publish this registered scenery and collision grid to the existing Mengzhong resource."""

from copy import deepcopy
import importlib.util
import json
import shutil
import sys
import uuid

from PIL import Image

from assemble import HERE, LEGACY, OUT, PROJECT, REVISION, TEXTURES, digest, read

RES = PROJECT / "assets" / "resources"
DEST = RES / "maps" / REVISION
MAP = RES / "data" / "maps" / "mengzhong.json"
MANIFEST = PROJECT / "resource-manifest.json"
ACTIVE = HERE.parent / "mengzhong-active.json"
SERVICES = RES / "data" / "mengzhong-npcs.json"


def write(path, data):
    stage = path.with_suffix(path.suffix + ".writing")
    stage.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    stage.replace(path)


def copy(source, destination):
    staged = destination.with_suffix(destination.suffix + ".writing")
    shutil.copyfile(source, staged)
    staged.replace(destination)


def install():
    authored = HERE / "installed-map.json"
    baseline = HERE / "baseline-map.json"
    assert digest(MAP) in (digest(baseline), digest(authored)), "Mengzhong was modified during art production"
    assert read(OUT / "navigation.json")["connectedStandCells"] > 0, "Run native navigation validation"
    data = read(authored)
    pending = read(MANIFEST)
    old_manifest = digest(MANIFEST)
    rows = {row["path"]: row for row in pending["resources"]}
    services = read(SERVICES)["npcs"]
    for npc in services:
        for key in [npc["assetId"], *npc.get("additionalHitAssetIds", [])]:
            assert key in data["scene"]["assets"], key

    folder = read(LEGACY / "directory.meta")
    folder["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, REVISION + "/directory"))
    write(HERE / "directory.meta", folder)
    spec = importlib.util.spec_from_file_location("frame_meta", HERE.parent / "town-taller-walls-life-20261119/town-life.py")
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV = REVISION
    template = LEGACY / "textures" / "weapon-storefront.png.meta"
    local_paths = {p["texture"] for p in data["scene"]["assets"].values()} | {c["texture"] for c in data["scene"]["floorChunks"]}
    keys = sorted(p.split("/")[-1] for p in local_paths if p.startswith(f"maps/{REVISION}/"))
    pairs = [(HERE / "directory.meta", DEST.with_suffix(".meta"))]
    for key in keys:
        path = TEXTURES / (key + ".png")
        with Image.open(path) as png:
            meta = helper.texture_meta(template, key, *png.size)
            meta["userData"]["hasAlpha"] = "A" in png.getbands()
        sidecar = path.with_suffix(".png.meta")
        write(sidecar, meta)
        pairs += [(path, DEST / path.name), (sidecar, DEST / sidecar.name)]
    pairs.append((authored, MAP))
    assert digest(MANIFEST) == old_manifest
    DEST.mkdir(exist_ok=True)
    receipts = []
    for master, runtime in pairs:
        key = runtime.relative_to(PROJECT).as_posix()
        checksum = digest(master)
        row = rows.get(key)
        if row is None:
            row = {"path": key}
            pending["resources"].append(row)
        elif row.get("artSource") != REVISION:
            row["previousSource"] = deepcopy(row)
        row.update(sha256=checksum, source=master.as_posix(), sourceSha256=checksum, artSource=REVISION)
        if not runtime.is_file() or digest(runtime) != checksum:
            copy(master, runtime)
        assert digest(runtime) == checksum
        receipts.append({"runtime": key, "master": master.relative_to(PROJECT).as_posix(), "sha256": checksum})
    assert digest(MANIFEST) == old_manifest
    pending["resourceCount"] = len(pending["resources"])
    write(MANIFEST, pending)
    sources = [HERE / "design.png", HERE / "prompts.json", HERE / "art-registration.json",
               *HERE.joinpath("originals").glob("*.png")]
    history = HERE.parent / "mengzhong-outdoor-forge-dragon-20261204" / "registration.json"
    registration = HERE / "registration.json"
    write(registration, {
        "revision": REVISION, "previousSource": history.relative_to(PROJECT).as_posix(),
        "mapSha256": digest(MAP), "serviceSha256": digest(SERVICES),
        "layoutSha256": digest(HERE / "layout.json"), "referenceSha256": digest(HERE / "design.png"),
        "art_source": ["existing", "host_image"], "route": "built-in ImageGen, local asset contact sheets",
        "estimateUsd": None, "prompts": "prompts.json",
        "sourceSha256": {p.relative_to(PROJECT).as_posix(): digest(p) for p in sources},
        "receipts": receipts,
    })
    active = read(ACTIVE)
    active.update(sandstoneLayoutRevision=REVISION, sandstoneLayoutSource=registration.relative_to(PROJECT).as_posix())
    write(ACTIVE, active)
    print("Installed", len(keys), "art textures and the registered map. Service catalog SHA-256:", digest(SERVICES))
    verify()


def verify():
    info = read(HERE / "registration.json")
    assert digest(MAP) == info["mapSha256"] and digest(SERVICES) == info["serviceSha256"]
    for r in info["receipts"]:
        assert digest(PROJECT / r["runtime"]) == digest(PROJECT / r["master"]) == r["sha256"], r["runtime"]
    for name, checksum in info["sourceSha256"].items():
        assert digest(PROJECT / name) == checksum, name
    assert read(ACTIVE)["sandstoneLayoutRevision"] == REVISION
    print("Verified", len(info["receipts"]), "published asset and map receipts.")


if __name__ == "__main__":
    (verify if "verify" in sys.argv[1:] else install)()

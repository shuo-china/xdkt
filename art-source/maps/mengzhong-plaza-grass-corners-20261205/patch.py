"""Join the four lawns to the outside of the plaza's light edging stones."""

import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import uuid

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
PREVIOUS = HERE.parent / "mengzhong-material-integration-20261205"
OUT = PROJECT.parent / "outputs" / HERE.name
RES = PROJECT / "assets" / "resources"
MAP = RES / "data" / "maps" / "mengzhong.json"
RUNTIME = RES / "maps" / HERE.name
TEXTURES = HERE / "textures"

sys.path.insert(0, str(PREVIOUS))
from integrate import atlas_materials  # noqa: E402

BOXES = {
    "northwest": (456.5, 411, 591.1, 439.0),
    "northeast": (662.0, 411, 797.5, 439.0),
    "southwest": (456.5, 806.0, 591.1, 829),
    "southeast": (662.0, 806.0, 797.5, 829),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    stage = path.with_suffix(path.suffix + ".writing")
    stage.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    stage.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def image(path):
    with Image.open(path) as source:
        return np.array(source.convert("RGB"))


def prepare():
    OUT.mkdir(exist_ok=True, parents=True)
    TEXTURES.mkdir(exist_ok=True)
    baseline = HERE / "baseline-map.json"
    if not baseline.exists():
        assert read(MAP)["revision"] == PREVIOUS.name
        shutil.copyfile(MAP, baseline)
    scene_data = read(baseline)
    scene = scene_data["scene"]
    grass = atlas_materials()[0]
    receipts = []
    for tile in scene["floorChunks"]:
        name = tile["texture"].rsplit("/", 1)[-1]
        center = scene["sourceWidth"] / 2
        scale = 3.12
        left = (tile["x"] - center) / scale + 627
        top = (tile["y"] - center) / scale + 616
        step = tile["width"] / (1024 * scale)
        step_y = tile["height"] / (1024 * scale)
        for corner, (l, t, r, b) in BOXES.items():
            if not (left <= l and r <= left + step * 1024 and top <= t and b <= top + step_y * 1024):
                continue
            original = image(RES / (tile["texture"] + ".png"))
            nw = corner.startswith("north")
            x = left + np.arange(1024) * step
            y = top + np.arange(1024) * step_y
            columns = np.flatnonzero((x >= l - step) & (x <= r + step))
            rows = np.flatnonzero((y >= t - step) & (y <= b + step_y))
            xx, yy = x[columns][None, :], y[rows][:, None]
            col0 = round(tile["x"] / tile["width"]) * 1024
            row0 = round(tile["y"] / tile["height"]) * 1024
            sample = grass[(row0 + rows[:, None]) % grass.shape[0],
                           (col0 + columns[None, :]) % grass.shape[1]].astype(np.float32)
            # Recover the local lawn's tonal offset from its existing texels, keeping
            # the same atlas phase and avoiding a visible grassy rectangle at the join.
            at = t + 4 if nw else b - 4
            neighbors = np.flatnonzero(abs(y - at) < 2)
            known = original[neighbors[:, None], columns[None, :]].astype(np.float32)
            atlas_known = grass[(row0 + neighbors[:, None]) % grass.shape[0],
                                (col0 + columns[None, :]) % grass.shape[1]]
            offset = np.median(known - atlas_known, axis=0)
            offset = cv2.GaussianBlur(offset[None, :, :], (41, 1), 8)
            sample = np.clip(sample + np.clip(offset, -15, 12), 0, 255)
            sides = np.minimum(xx - l, r - xx)
            stone_edge = b - yy if nw else yy - t
            existing_lawn = yy - t if nw else b - yy
            alpha = (np.clip(sides / .8 + .45, 0, 1) *
                     np.clip(stone_edge / .75 + .45, 0, 1) *
                     np.clip(existing_lawn / 8, 0, 1))
            changed = original.copy()
            was = original[rows[:, None], columns[None, :]].astype(np.float32)
            changed[rows[:, None], columns[None, :]] = np.uint8(np.rint(was * (1-alpha[...,None]) + sample * alpha[...,None]))
            delta = np.any(original != changed, axis=2)
            assert 1000 < delta.sum() < 40000, (corner, int(delta.sum()))
            target = TEXTURES / (name + ".png")
            Image.fromarray(changed).save(target, compress_level=4)
            receipts.append({"corner":corner,"box":[l,t,r,b], "original":tile["texture"],
                             "target":name, "changedTexels":int(delta.sum())})
            tile.update(texture=f"maps/{HERE.name}/{name}", sha256=sha(target))
            break
    assert {r["corner"] for r in receipts} == set(BOXES) and len(receipts) == 4, receipts
    scene["terrainSourceRevision"] = HERE.name
    scene["registrySha256"] = hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],
                                                       sort_keys=True).encode()).hexdigest()
    scene_data.update(revision=HERE.name,groundArtRevision=HERE.name)
    write(HERE/"installed-map.json",scene_data)
    write(OUT/"patch-scope.json",receipts)
    print("Prepared four corner patches:", [(r["corner"],r["changedTexels"]) for r in receipts])


def install():
    authored=HERE/"installed-map.json"
    initial=HERE/"baseline-map.json"
    assert sha(MAP) in {sha(initial),sha(authored)}
    older,newer=read(initial),read(authored)
    for key in older.keys()-{"revision","scene","groundArtRevision"}:
        assert older[key]==newer[key],key
    for key in older["scene"].keys()-{"floorChunks","terrainSourceRevision","registrySha256"}:
        assert older["scene"][key]==newer["scene"][key],key
    assert sum(a!=b for a,b in zip(older["scene"]["floorChunks"],newer["scene"]["floorChunks"],strict=True))==4
    spec=importlib.util.spec_from_file_location("town_asset_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    meta_tool=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(meta_tool)
    meta_tool.REV=HERE.name
    folder=read(PREVIOUS/"directory.meta")
    folder["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,HERE.name+"/directory"))
    write(HERE/"directory.meta",folder)
    RUNTIME.mkdir(exist_ok=True)
    pairs=[(HERE/"directory.meta",RUNTIME.with_suffix(".meta"))]
    notes=read(OUT/"patch-scope.json")
    for rec in notes:
        stem=rec["target"]
        png=TEXTURES/(stem+".png")
        meta=png.with_suffix(".png.meta")
        write(meta,meta_tool.texture_meta(PREVIOUS/"textures"/(stem+".png.meta"),stem,1024,1024))
        pairs.extend(((png,RUNTIME/png.name),(meta,RUNTIME/meta.name)))
    pairs.append((authored,MAP))
    manifest=PROJECT/"resource-manifest.json"
    checksum=sha(manifest)
    registry=read(manifest)
    rows={r["path"]:r for r in registry["resources"]}
    records=[]
    for source,target in pairs:
        identifier=target.relative_to(PROJECT).as_posix()
        row=rows.get(identifier)
        if row is None:
            row={"path":identifier}
            registry["resources"].append(row)
        elif row.get("artSource")!=HERE.name:
            row["previousSource"]=row.copy()
        digest=sha(source)
        row.update(sha256=digest,source=source.as_posix(),sourceSha256=digest,artSource=HERE.name)
        temporary=target.with_suffix(target.suffix+".writing")
        shutil.copyfile(source,temporary)
        temporary.replace(target)
        assert sha(target)==digest
        records.append({"runtime":identifier,"source":source.relative_to(PROJECT).as_posix(),"sha256":digest})
    assert sha(manifest)==checksum
    registry["resourceCount"]=len(registry["resources"])
    write(manifest,registry)
    registration=HERE/"registration.json"
    write(registration,{"revision":HERE.name,"baselineMapSha256":sha(initial),"mapSha256":sha(MAP),
                        "art_source":"existing","previousSource":(PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
                        "corners":notes,"receipts":records})
    active=HERE.parent/"mengzhong-active.json"
    state=read(active)
    state.update(plazaGrassCornersRevision=HERE.name,plazaGrassCornersSource=registration.relative_to(PROJECT).as_posix())
    write(active,state)
    print("Installed and verified",len(records),"map and texture receipts.")


if __name__ == "__main__":
    {"prepare":prepare,"install":install}[sys.argv[1]]()

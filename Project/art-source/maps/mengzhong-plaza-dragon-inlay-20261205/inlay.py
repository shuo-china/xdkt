"""Set the existing game's dragon relief into the current plaza as a rear layer."""

import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import uuid

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
OUTPUT = PROJECT.parent / "outputs" / HERE.name
RESOURCES = PROJECT / "assets" / "resources"
MAP = RESOURCES / "data" / "maps" / "mengzhong.json"
DEST = RESOURCES / "maps" / HERE.name
OLD = HERE.parent / "mengzhong-outdoor-forge-dragon-20261204"
PREVIOUS = HERE.parent / "mengzhong-plaza-grass-corners-20261205"
SOURCE = OLD / "textures" / "courtyard-sandstone-dragon.png"
KEY = "plaza-dragon-inlay"
ART = HERE / (KEY + ".png")
WIDTH = 212 * 3.12


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, value):
    draft = path.with_suffix(path.suffix + ".writing")
    draft.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    draft.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def make_relief():
    with Image.open(SOURCE) as original:
        pixels = np.asarray(original.convert("RGBA"))
    with Image.open(PROJECT.parent / "outputs" / PREVIOUS.name / "game-overview.png") as capture:
        stone = np.asarray(capture.convert("RGB").crop((750, 750, 1050, 1010)))
    tint = np.median(stone, axis=(0, 1))
    height = pixels[:, :, :3].astype(np.float32) @ np.array([.2126, .7152, .0722])
    coverage = pixels[:, :, 3] / 255
    low, neutral, high = np.quantile(height[coverage > .92], [.09, .53, .93])
    # Encode the carved dark marks and raised highlights as a signed stone-tone layer.
    # The actual plaza supplies the unmodified joints wherever the original relief is neutral.
    signed = np.clip((height - neutral) / np.where(height < neutral, neutral - low, high - neutral), -1, 1)
    shadows = np.clip(tint - [61, 47, 33], 0, 255)
    highlights = np.clip(tint + [56, 50, 40], 0, 255)
    color = np.where((signed < 0)[..., None], shadows, highlights)
    mask = coverage * np.abs(signed) ** .92 * np.where(signed < 0, .48, .39)
    pixels = np.dstack((color, np.rint(255 * mask))).astype(np.uint8)
    Image.fromarray(pixels).save(ART, compress_level=5)
    write(HERE / "relief-tones.json", {"priorImageSha256":sha(SOURCE),
        "neutralStoneRGB":tint.tolist(),"shadowRGB":shadows.tolist(),"highlightRGB":highlights.tolist(),
        "maximumOpacity":float(mask.max()),"diameterReferencePixels":212})
    return pixels.shape[1::-1]


def prepare():
    OUTPUT.mkdir(exist_ok=True, parents=True)
    revision = HERE.name
    baseline = HERE / "baseline-map.json"
    if not baseline.is_file():
        assert read(MAP)["revision"] == PREVIOUS.name
        shutil.copyfile(MAP, baseline)
    data = read(baseline)
    scene = data["scene"]
    w, h = make_relief()
    assert w == h
    center = scene["sourceWidth"] / 2
    assert scene["sourceWidth"] == scene["sourceHeight"]
    assert data["plazaTravel"]["center"] == {"x":0,"y":0}
    scene["assets"][KEY] = {"texture":f"maps/{revision}/{KEY}","width":w,"height":h,"sha256":sha(ART)}
    scene["props"].append({"assetId":KEY,"x":center,"y":center,
        "width":WIDTH,"height":WIDTH,"scale":WIDTH/w,"pivot":[.5,.5],"rotation":0,
        "flipX":False,"layer":"rear","depth":center,"role":"paving"})
    scene["registrySha256"] = hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],
                                                      sort_keys=True).encode()).hexdigest()
    data["revision"] = revision
    data["plazaInlayRevision"] = revision
    write(HERE / "installed-map.json", data)
    preview = Image.open(PROJECT.parent / "outputs" / PREVIOUS.name / "game-overview.png").convert("RGBA")
    diameter = round(212 * preview.width / 1254)
    anchor = (round(627 * preview.width / 1254), round(616 * preview.height / 1254))
    engraving = Image.open(ART).resize((diameter,diameter),Image.Resampling.LANCZOS)
    preview.alpha_composite(engraving,(anchor[0]-diameter//2,anchor[1]-diameter//2))
    preview.crop((anchor[0]-270,anchor[1]-230,anchor[0]+270,anchor[1]+230)).convert("RGB").save(OUTPUT/"inlay-preview.jpg",quality=96)
    print(f"Prepared a {WIDTH / 64:.2f}-unit walkable relief.")


def install():
    baseline = HERE / "baseline-map.json"
    authored = HERE / "installed-map.json"
    assert sha(MAP) in {sha(baseline),sha(authored)}
    old,new = read(baseline),read(authored)
    for key in old.keys()-{"revision","scene","plazaInlayRevision"}:
        assert old[key] == new[key], key
    before,after=old["scene"],new["scene"]
    assert before["floorChunks"] == after["floorChunks"]
    assert before["props"] == [p for p in after["props"] if p["assetId"] != KEY]
    assert before["assets"] == {k:v for k,v in after["assets"].items() if k != KEY}
    template = SOURCE.with_suffix(".png.meta")
    generator_path = HERE.parent / "town-taller-walls-life-20261119" / "town-life.py"
    spec = importlib.util.spec_from_file_location("inlay_meta",generator_path)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV = HERE.name
    meta = ART.with_suffix(".png.meta")
    with Image.open(ART) as image:
        write(meta,helper.texture_meta(template,KEY,*image.size))
    directory = read(PREVIOUS / "directory.meta")
    directory["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, HERE.name+"/directory"))
    directory_meta = HERE / "directory.meta"
    write(directory_meta,directory)
    DEST.mkdir(exist_ok=True)
    manifest = PROJECT / "resource-manifest.json"
    checkpoint = sha(manifest)
    content = read(manifest)
    items = {row["path"]:row for row in content["resources"]}
    receipts = []
    for src,dst in ((directory_meta,DEST.with_suffix(".meta")), (ART,DEST/ART.name),
                    (meta,DEST/meta.name), (authored,MAP)):
        relative = dst.relative_to(PROJECT).as_posix()
        record = items.get(relative)
        if record is None:
            record = {"path":relative}
            content["resources"].append(record)
        elif record.get("artSource") != HERE.name:
            record["previousSource"] = record.copy()
        digest = sha(src)
        record.update(sha256=digest,source=src.as_posix(),sourceSha256=digest,artSource=HERE.name)
        staged = dst.with_suffix(dst.suffix+".writing")
        shutil.copyfile(src,staged)
        staged.replace(dst)
        assert sha(dst) == digest
        receipts.append({"runtime":relative,"master":src.relative_to(PROJECT).as_posix(),"sha256":digest})
    assert sha(manifest) == checkpoint
    content["resourceCount"] = len(content["resources"])
    write(manifest,content)
    registration = HERE / "registration.json"
    write(registration,{"revision":HERE.name,"art_source":"existing","previousSource":
        (PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
        "source":SOURCE.relative_to(PROJECT).as_posix(),"sourceSha256":sha(SOURCE),
        "mapSha256":sha(MAP),"receipts":receipts})
    active = HERE.parent / "mengzhong-active.json"
    status = read(active)
    status.update(plazaInlayRevision=HERE.name,plazaInlaySource=registration.relative_to(PROJECT).as_posix())
    write(active,status)
    print("Installed relief and validated its registered files and unchanged collision.")


if __name__ == "__main__":
    import sys
    {"prepare":prepare,"install":install}[sys.argv[1]]()

"""Publish the visual-only scene delta and verify its resource receipts."""

import importlib.util
import shutil
import sys
import uuid

from PIL import Image

from rebuild import HERE, OUT, PREVIOUS, PROJECT, RES, REVISION, TEXTURES, read, sha, write

MAP = RES/"data/maps/mengzhong.json"
TRIAL = RES/"data/maps/square-forest.json"
NPC = RES/"data/mengzhong-npcs.json"
DEST = RES/"maps"/REVISION
MANIFEST = PROJECT/"resource-manifest.json"
ACTIVE = HERE.parent/"mengzhong-active.json"
RECORD = HERE/"registration.json"


def copy(source, destination):
    staging = destination.with_suffix(destination.suffix + ".writing")
    shutil.copyfile(source, staging)
    staging.replace(destination)


def delta(before, after):
    for field in ("width", "height", "heroSpawn", "collisionGrid", "approvedLayout",
                  "landscape", "ponds", "plazaTravel"):
        assert before[field] == after[field], field
    old, new = before["scene"], after["scene"]
    assert old["props"] == new["props"][:len(old["props"])]
    assert all(p["role"] == "ground-detail" and p["layer"] == "rear" for p in new["props"][len(old["props"]):])
    assert old["displayScale"] == new["displayScale"]
    for npc in (p["assetId"] for p in old["props"] if p["role"] == "npc"):
        assert old["assets"][npc] == new["assets"][npc], npc
    for first, second in zip(old["floorChunks"], new["floorChunks"], strict=True):
        assert all(first[k] == second[k] for k in ("x","y","width","height"))


def install():
    baseline = HERE/"baseline-map.json"
    staged = HERE/"installed-map.json"
    previous_install = read(RECORD)["mapSha256"] if RECORD.is_file() else None
    assert sha(MAP) in {sha(baseline),sha(staged),previous_install}, "Mengzhong changed during art staging"
    before, after = read(baseline), read(staged)
    delta(before, after)
    map_manifest = sha(MANIFEST)
    registry = read(MANIFEST)
    rows = {row["path"]:row for row in registry["resources"]}

    template = RES/"maps/mengzhong-sandstone-replica-20261205/weapon-storefront.png.meta"
    metadata_tool = HERE.parent/"town-taller-walls-life-20261119/town-life.py"
    spec = importlib.util.spec_from_file_location("asset_meta",metadata_tool)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV = REVISION
    folder = read(PREVIOUS/"directory.meta")
    folder["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, REVISION+"/directory"))
    write(HERE/"directory.meta",folder)
    DEST.mkdir(exist_ok=True)
    pairs = [(HERE/"directory.meta",DEST.with_suffix(".meta"))]
    for path in sorted(TEXTURES.glob("*.png")):
        with Image.open(path) as art:
            meta = helper.texture_meta(template,path.stem,*art.size)
            meta["userData"]["hasAlpha"] = "A" in art.getbands()
        sidecar = path.with_suffix(".png.meta")
        write(sidecar,meta)
        pairs.extend(((path,DEST/path.name),(sidecar,DEST/sidecar.name)))
    pairs.append((staged,MAP))
    receipts = []
    for source, target in pairs:
        relative = target.relative_to(PROJECT).as_posix()
        digest = sha(source)
        row = rows.get(relative)
        if row is None:
            row = {"path":relative}
            registry["resources"].append(row)
        elif row.get("artSource") != REVISION:
            row["previousSource"] = row.copy()
        row.update(sha256=digest,source=source.as_posix(),sourceSha256=digest,artSource=REVISION)
        if not target.is_file() or sha(target) != digest:
            copy(source,target)
        assert sha(target) == digest
        receipts.append({"runtime":relative,"source":source.relative_to(PROJECT).as_posix(),"sha256":digest})
    assert sha(MANIFEST) == map_manifest
    registry["resourceCount"] = len(registry["resources"])
    write(MANIFEST,registry)
    active = read(ACTIVE)
    active.update(unifiedTownRevision=REVISION,unifiedTownSource=RECORD.relative_to(PROJECT).as_posix())
    write(ACTIVE,active)
    sources=[HERE/"design.png",HERE/"prompts.json",HERE/"plate-registration.json",HERE/"references"/"native-materials-study.json",*HERE.joinpath("originals").glob("*.png")]
    write(RECORD,{"revision":REVISION,"previousSource":(PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
                  "mapSha256":sha(MAP),"npcCatalogSha256":sha(NPC),"trialMapSha256":sha(TRIAL),
                  "art_source":["host_image","existing"],"route":"built-in ImageGen for the unified town master and six independent atlas plates",
                  "sources":{p.relative_to(PROJECT).as_posix():sha(p) for p in sources},"receipts":receipts})
    verify()


def verify():
    delta(read(HERE/"baseline-map.json"),read(MAP))
    record = read(RECORD)
    assert sha(MAP) == record["mapSha256"] and sha(NPC) == record["npcCatalogSha256"]
    assert sha(TRIAL) == record["trialMapSha256"]
    for receipt in record["receipts"]:
        assert sha(PROJECT/receipt["runtime"]) == sha(PROJECT/receipt["source"]) == receipt["sha256"]
    for name, digest in record["sources"].items():
        assert sha(PROJECT/name) == digest
    print(len(record["receipts"]),"verified source and runtime receipts; trial geometry and services are intact.")


if __name__ == "__main__":
    (verify if "verify" in sys.argv[1:] else install)()


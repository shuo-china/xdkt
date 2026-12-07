"""Install the reviewed candidate and register its independent art and interaction sources."""
from copy import deepcopy
import shutil
import sys
import uuid
from PIL import Image
from town import HERE, OLD, OUT, RES, PROJECT, REV, MAP, SERVICES, DEST, TEXTURES, load, save, sha, legacy_module


def copy_changed(original, destination):
    if destination.exists() and sha(original)==sha(destination):
        return
    temp=destination.with_suffix(destination.suffix+".writing")
    shutil.copyfile(original,temp)
    temp.replace(destination)


def install():
    candidate=HERE/"installed-map.json"
    data=load(candidate)
    assert load(OUT/"study.json")["mapRegistry"]==data["scene"]["registrySha256"]
    assert (OUT/"study-smith-390.png").exists() and (OUT/"town-overview.jpg").exists()
    assert sha(MAP) in {sha(OLD/"installed-map.json"),sha(candidate)}, "Town changed during review"
    before=HERE/"before-services.json"
    if not before.exists():
        assert load(SERVICES)["mapId"]=="mengzhong" and "frontSquareRevision" not in load(SERVICES)
        shutil.copyfile(SERVICES,before)
    catalog=load(before)
    seller=next(n for n in catalog["npcs"] if n["id"]=="weapons")
    seller["additionalHitAssetIds"]=["weapon-storefront"]
    catalog.update(layoutSource=data["approvedLayout"]["source"],frontSquareRevision=REV)
    intended=HERE/"services.json"
    save(intended,catalog)
    assert sha(SERVICES) in {sha(before),sha(intended)}, "Town service catalog changed during review"
    assets=data["scene"]["assets"]
    assert all(k in assets for npc in catalog["npcs"] for k in [npc["assetId"],*npc.get("additionalHitAssetIds",[])])
    for s in ("north","weapons"):
        n=next(k for k in catalog["npcs"] if k["id"]==s)
        door=next(d for d in load(HERE/"layout.json")["doors"].values() if d["service"]==s)
        assert n["additionalHitAssetIds"]==[door["asset"]]
    helper=legacy_module("town_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    helper.REV=REV
    template=RES/"maps/mengzhong-portal-court-20261203/cottage-east.png.meta"
    folder=load(DEST.parent/"mengzhong-dragon-square-20261203.meta")
    folder["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+"/directory"))
    folder_source=HERE/"directory.meta"
    save(folder_source,folder)
    DEST.mkdir(exist_ok=True)
    copies=[(folder_source,DEST.with_suffix(".meta"))]
    material=load(HERE/"materials.json")
    for key in material:
        source=TEXTURES/(key+".png")
        with Image.open(source) as image:
            meta=helper.texture_meta(template,key,*image.size)
            meta["userData"]["hasAlpha"]="A" in image.getbands()
        meta_path=source.with_suffix(".png.meta")
        save(meta_path,meta)
        copies.extend([(source,DEST/source.name),(meta_path,DEST/meta_path.name)])
    for origin,target in copies:
        copy_changed(origin,target)
    scene_sources={q["texture"]:q["sha256"] for q in [*data["scene"]["floorChunks"],*assets.values()]}
    for key,digest in scene_sources.items():
        assert sha(RES/(key+".png"))==digest, "Stale source art: "+key
    copy_changed(intended,SERVICES)
    copy_changed(candidate,MAP)
    copies += [(candidate,MAP),(intended,SERVICES)]
    manifest=PROJECT/"resource-manifest.json"
    raw=sha(manifest)
    manifest_data=load(manifest)
    rows={e["path"]:e for e in manifest_data["resources"]}
    receipts=[]
    for origin,target in copies:
        digest=sha(origin)
        assert sha(target)==digest
        key=target.relative_to(PROJECT).as_posix()
        row=rows.get(key)
        if row is None:
            row={"path":key}
            manifest_data["resources"].append(row)
        elif row.get("artSource")!=REV:
            row["previousSource"]=deepcopy(row)
        row.update(sha256=digest,source=origin.as_posix(),sourceSha256=digest,artSource=REV)
        receipts.append(dict(runtime=key,master=origin.relative_to(PROJECT).as_posix(),sha256=digest))
    manifest_data["resourceCount"]=len(manifest_data["resources"])
    assert sha(manifest)==raw, "Resource registry changed while preparing entries"
    save(manifest,manifest_data)
    inputs=set(p for paths in material.values() for p in paths)
    active_file=HERE.parent/"mengzhong-active.json"
    active=load(active_file)
    reg=HERE/"registration.json"
    save(reg,dict(revision=REV,previous=OLD.name,previousSource=(OLD/"registration.json").relative_to(PROJECT).as_posix(),
        mapSha256=sha(MAP),previousMapSha256=sha(OLD/"installed-map.json"),previousServiceSha256=sha(before),
        registry=data["scene"]["registrySha256"],layoutSha256=sha(HERE/"layout.json"),art_source=["host_image","existing"],
        route="built-in image_gen",estimateUsd=None,prompts="prompts.json",materials="materials.json",
        reference=dict(path="reference.png",sha256=sha(HERE/"reference.png")),
        sources={p:sha(PROJECT/p) for p in sorted(inputs)},receipts=receipts))
    active.update(frontSquareRevision=REV,frontSquareSource=reg.relative_to(PROJECT).as_posix())
    save(active_file,active)
    print(len(material),"textures and",len(receipts),"registered runtime files. Seven service positions installed.")


def verify():
    reg=load(HERE/"registration.json")
    for row in reg["receipts"]:
        assert sha(PROJECT/row["runtime"])==row["sha256"]==sha(PROJECT/row["master"]),row["runtime"]
    for p,digest in reg["sources"].items():
        assert sha(PROJECT/p)==digest,p
    assert sha(MAP)==reg["mapSha256"] and load(HERE.parent/"mengzhong-active.json")["frontSquareRevision"]==REV
    print("PASS",len(reg["receipts"]),"registered files and",len(reg["sources"]),"art sources")


if __name__=="__main__":
    (verify if "verify" in sys.argv[1:] else install)()

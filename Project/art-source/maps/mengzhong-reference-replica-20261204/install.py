"""Install only this town revision, preserving the resource registry and earlier signed art sources."""
import importlib.util
import shutil
import sys
import uuid
from copy import deepcopy
from PIL import Image
from calibration import *

def copy_if_needed(src,dst):
    if dst.exists() and sha(src)==sha(dst):
        return
    staged=dst.with_suffix(dst.suffix+".writing")
    shutil.copyfile(src,staged)
    staged.replace(dst)

def install():
    scene=read(HERE/"installed-map.json")["scene"]
    previous={sha(OLD/"installed-map.json"),sha(HERE/"installed-map.json")}
    if (HERE/"registration.json").exists():previous.add(read(HERE/"registration.json")["mapSha256"])
    assert sha(MAP) in previous,"Town changed while preparing art"
    assert read(OUT/"navigation.json")["connectedStandCells"]>0
    assert read(OUT/"review/registration.json")["meanAbsoluteRgbChannels"]<1
    catalog=read(OLD/"services.json")
    catalog.update(referenceReplicaRevision=REV,layoutSource=(HERE/"layout.json").relative_to(PROJECT).as_posix())
    save(HERE/"services.json",catalog)
    assert sha(SERVICES) in (sha(OLD/"services.json"),sha(HERE/"services.json")),"Services changed during review"
    for npc in catalog["npcs"]:
        assert all(k in scene["assets"] for k in [npc["assetId"],*npc.get("additionalHitAssetIds",[])])
    spec=importlib.util.spec_from_file_location("town_texture_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper);helper.REV=REV
    directory=read(OLD/"directory.meta")
    directory["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+"/directory"))
    save(HERE/"directory.meta",directory)
    DEST.mkdir(exist_ok=True)
    pairs=[(HERE/"directory.meta",DEST.with_suffix(".meta"))]
    sources={}
    template=RES/"maps/mengzhong-portal-court-20261203/cottage-east.png.meta"
    for path in sorted(TEXTURES.glob("*.png")):
        with Image.open(path) as im:
            meta=helper.texture_meta(template,path.stem,*im.size)
            meta["userData"]["hasAlpha"]="A" in im.getbands()
        metapath=path.with_suffix(".png.meta")
        save(metapath,meta)
        pairs.extend([(path,DEST/path.name),(metapath,DEST/metapath.name)])
        k=path.stem.removesuffix("-frames")
        who=next((p[0] for p in PEOPLE if p[3]==k),None)
        if who:
            src=[HERE/("originals/game-"+who+".png"),HERE/("references/game-"+who+".png"),HERE/"references/game-cast.png"]
            legacy=read(OLD/"installed-map.json")["scene"]["assets"][k]["animation"]["texture"]
            src.append(RES/(legacy+".png"))
        else:
            src=[DESIGN,HERE/"originals/game-repair.png",HERE/"restoration-mask.png"]
        sources[path.stem]=[p.relative_to(PROJECT).as_posix() for p in src]
    pairs.extend([(HERE/"services.json",SERVICES),(HERE/"installed-map.json",MAP)])
    manifest=PROJECT/"resource-manifest.json"
    previous_hash=sha(manifest)
    data=read(manifest);rows={r["path"]:r for r in data["resources"]};receipts=[]
    for src,dst in pairs:
        copy_if_needed(src,dst)
        digest=sha(src)
        assert sha(dst)==digest
        relative=dst.relative_to(PROJECT).as_posix()
        row=rows.get(relative)
        if row is None:
            row={"path":relative};data["resources"].append(row)
        elif row.get("artSource")!=REV:
            row["previousSource"]=deepcopy(row)
        row.update(sha256=digest,source=src.as_posix(),sourceSha256=digest,artSource=REV)
        receipts.append(dict(runtime=relative,master=src.relative_to(PROJECT).as_posix(),sha256=digest))
    assert sha(manifest)==previous_hash
    data["resourceCount"]=len(data["resources"]);save(manifest,data)
    save(HERE/"materials.json",sources)
    inputs=set(p for paths in sources.values() for p in paths)
    reg=HERE/"registration.json"
    save(reg,dict(revision=REV,previous=OLD.name,mapSha256=sha(MAP),serviceSha256=sha(SERVICES),
        previousMapSha256=sha(OLD/"installed-map.json"),previousServiceSha256=sha(OLD/"services.json"),
        previousSource=(OLD/"registration.json").relative_to(PROJECT).as_posix(),assemblySha256=scene["registrySha256"],
        referenceSha256=sha(DESIGN),reference="design.png",prompts="game-npc-prompts.json",materials="materials.json",
        art_source=["existing","host_image"],route="built-in image_gen with individual shipped NPC and game cast references",
        estimateUsd=None,sourceSha256={p:sha(PROJECT/p) for p in sorted(inputs)},receipts=receipts))
    active=HERE.parent/"mengzhong-active.json";d=read(active)
    d.update(referenceReplicaRevision=REV,referenceReplicaSource=reg.relative_to(PROJECT).as_posix());save(active,d)
    print(len(sources),"textures;",len(pairs),"registered files.")

def verify():
    reg=read(HERE/"registration.json")
    for receipt in reg["receipts"]:
        assert sha(PROJECT/receipt["runtime"])==sha(PROJECT/receipt["master"])==receipt["sha256"]
    for p,digest in reg["sourceSha256"].items():
        assert sha(PROJECT/p)==digest
    assert sha(MAP)==reg["mapSha256"] and sha(SERVICES)==reg["serviceSha256"]
    assert read(HERE.parent/"mengzhong-active.json")["referenceReplicaRevision"]==REV
    print("PASS registration,",len(reg["receipts"]),"files and",len(reg["sourceSha256"]),"art sources.")

if __name__=="__main__":
    (verify if "verify" in sys.argv[1:] else install)()

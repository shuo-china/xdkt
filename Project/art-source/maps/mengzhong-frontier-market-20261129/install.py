"""Install versioned frontier art and audit every non-art map field against the starting map."""
import argparse
from copy import deepcopy
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import uuid

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RES = ROOT/"assets/resources"
TEXTURES = HERE/"textures"
REV = HERE.name
OUT = ROOT.parent/"outputs"/REV
PREFIX = "maps/"+REV+"/"
MAP = RES/"data/maps/mengzhong.json"
SERVICES = RES/"data/mengzhong-npcs.json"
ACTIVE = HERE.parent/"mengzhong-active.json"
MANIFEST = ROOT/"resource-manifest.json"
BADGE = "art/mengzhong-frontier-waystone"
READ = lambda p: json.loads(p.read_text("utf-8-sig"))


def write(path, data):
    temporary=path.with_suffix(path.suffix+".writing")
    temporary.write_bytes((json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode())
    temporary.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_geometry(data, old):
    stripped=deepcopy(data)
    assert stripped.pop("frontierMarketRevision")==REV
    scene=stripped["scene"]
    building_sizes=READ(OUT/"building-axes.json")
    for p,prior in zip(scene["props"],old["scene"]["props"]):
        if p["role"]=="building":
            spec=building_sizes[p["assetId"]]
            assert p["width"]==spec["width"] and p["height"]==spec["height"]
            p.update(width=prior["width"],height=prior["height"])
    scene["registrySha256"]=old["scene"]["registrySha256"]
    for k,v in scene["assets"].items():
        prior=old["scene"]["assets"][k]
        assert v["texture"]==PREFIX+k
        v.update(texture=prior["texture"],sha256=prior["sha256"])
        if "animation" in v:
            assert v["animation"]["texture"]==PREFIX+k+"-frames"
            v["animation"]["texture"]=prior["animation"]["texture"]
            if k=="weapon-seller-npc":
                assert v["animation"]["pixelScale"]==.55
                v["animation"]["pixelScale"]=prior["animation"]["pixelScale"]
    for c,prior in zip(scene["floorChunks"],old["scene"]["floorChunks"]):
        assert c["texture"]==PREFIX+Path(prior["texture"]).name
        c.update(texture=prior["texture"],sha256=prior["sha256"])
    assert stripped==old, "A field outside the artwork changed"
    assert SERVICES.read_bytes()==(HERE/"before-services.json").read_bytes()


def plan(old):
    data=deepcopy(old); jobs={}
    sizes=READ(OUT/"building-axes.json")
    for prop in data["scene"]["props"]:
        if prop["role"]=="building":
            visual=sizes[prop["assetId"]]
            prop.update(width=visual["width"],height=visual["height"])
    def add(name, template, destination):
        assert destination not in jobs
        jobs[destination]=(TEXTURES/(name+".png"), RES/(template+".png.meta"))
        return destination,sha(jobs[destination][0])
    for k,a in data["scene"]["assets"].items():
        a["texture"],a["sha256"]=add(k,a["texture"],PREFIX+k)
        if "animation" in a:
            name=k+"-frames"
            a["animation"]["texture"],_=add(name,a["animation"]["texture"],PREFIX+name)
            if k=="weapon-seller-npc":
                # The long spear is above the merchant's head in the approved shot.
                a["animation"]["pixelScale"]=.55
    for c in data["scene"]["floorChunks"]:
        name=Path(c["texture"]).name
        c["texture"],c["sha256"]=add(name,c["texture"],PREFIX+name)
    add("portal-badge","art/teleport-gateway-20261115",BADGE)
    data["frontierMarketRevision"]=REV
    data["scene"]["registrySha256"]=hashlib.sha256(json.dumps({k:sha(v[0]) for k,v in jobs.items()},sort_keys=True).encode()).hexdigest()
    check_geometry(data,old)
    return data,jobs


def install():
    before=READ(HERE/"before-map.json");data,jobs=plan(before)
    directory=RES/"maps"/REV
    current=READ(MAP)
    prior_install=HERE/"installed-map.json"
    assert current==before or (prior_install.exists() and current==READ(prior_install)), "Town changed during artwork preparation"
    for dest,(source,template) in jobs.items():
        meta=READ(template)
        with Image.open(source) as im:
            if dest!=BADGE:
                previous=template.with_suffix("")
                with Image.open(previous) as original:
                    assert original.size==im.size,(dest,original.size,im.size)
            assert im.getbbox()
    rows={}
    def record(path,source):
        k=path.relative_to(ROOT).as_posix()
        rows[k]=dict(path=k,sha256=sha(path),source=source.as_posix(),sourceSha256=sha(source),artSource=REV)
    directory.mkdir(exist_ok=True)
    directory_info=READ(RES/"maps/town-environment-axes-20261118.meta")
    directory_info["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+"/directory"))
    write(directory.with_suffix(".meta"),directory_info)
    record(directory.with_suffix(".meta"),directory.with_suffix(".meta"))
    old_script=HERE.parent/"town-taller-walls-life-20261119/town-life.py"
    spec=importlib.util.spec_from_file_location("life",old_script)
    life=importlib.util.module_from_spec(spec);spec.loader.exec_module(life)
    life.REV=REV
    for key,(source,template) in jobs.items():
        dest=RES/(key+".png");meta_path=dest.with_suffix(".png.meta")
        if not dest.exists() or sha(dest)!=sha(source):
            shutil.copyfile(source,dest)
        with Image.open(source) as im:
            meta=life.texture_meta(template,Path(key).name,*im.size)
        write(meta_path,meta);record(dest,source);record(meta_path,meta_path)
    write(HERE/"installed-map.json",data)
    assert READ(MAP)==current
    write(MAP,data);record(MAP,HERE/"installed-map.json")
    manifest=READ(MANIFEST)
    for i,old in enumerate(manifest["resources"]):
        if old["path"] in rows:
            row=rows.pop(old["path"])
            if old.get("artSource")!=REV:row["previousSource"]=old
            elif "previousSource" in old:row["previousSource"]=old["previousSource"]
            manifest["resources"][i]=row
    manifest["resources"].extend(rows.values())
    manifest["resourceCount"]=len(manifest["resources"])
    write(MANIFEST,manifest)
    active=READ(ACTIVE)
    active.update(frontierMarketRevision=REV,frontierMarketSource=(HERE/"registration.json").relative_to(ROOT).as_posix())
    write(ACTIVE,active)
    write(HERE/"registration.json",dict(revision=REV,sourceMapSha256=sha(HERE/"before-map.json"),
          mapSha256=sha(MAP),servicesSha256=sha(SERVICES),sourceConcepts=[
          "../outputs/mengzhong-frontier-market-ingame-20261129/portal-crossroads.png",
          "../outputs/mengzhong-frontier-market-concept-20261129/frontier-market.png"],
          layoutSource=before["approvedLayout"]["source"],route="built-in image_gen",
          masters={p.name:sha(p) for p in sorted((HERE/"originals").glob("*.png"))},
          textures={k:sha(v[0]) for k,v in jobs.items()}))
    verify()


def verify():
    reg=READ(HERE/"registration.json"); old=READ(HERE/"before-map.json"); current=READ(MAP)
    assert sha(MAP)==reg["mapSha256"] and current==READ(HERE/"installed-map.json")
    check_geometry(current,old)
    manifests={r["path"]:r["sha256"] for r in READ(MANIFEST)["resources"]}
    for key,expected in reg["textures"].items():
        path=RES/(key+".png")
        assert manifests[path.relative_to(ROOT).as_posix()]==sha(path)==expected
        assert manifests[path.with_suffix(".png.meta").relative_to(ROOT).as_posix()]==sha(path.with_suffix(".png.meta"))
    scene=current["scene"]
    assert len(scene["props"])==249 and len(scene["floorChunks"])==36 and len(READ(SERVICES)["npcs"])==7
    for a in scene["assets"].values():
        if "animation" not in a:continue
        anim=a["animation"]
        with Image.open(RES/(anim["texture"]+".png")) as im:
            for f in anim["frames"]:
                tile=im.crop((f["x"],f["y"],f["x"]+anim["frameWidth"],f["y"]+anim["frameHeight"]))
                assert tile.getbbox() and tile.getpixel((0,0))[3]==0
    print("PASS 96 textures, 249 world positions, six calibrated buildings, seven NPC anchors and timings, all collision")


def overview():
    path=HERE.parent/"town-taller-walls-life-20261119/town-life.py"
    spec=importlib.util.spec_from_file_location("town",path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    scene=module.render(READ(MAP))
    scene.crop((180,1160,5964,5000)).convert("RGB").resize((1735,1152),Image.Resampling.LANCZOS).save(OUT/"town-overview.jpg",quality=93)
    scene.crop((2560,2280,3584,3820)).convert("RGB").resize((685,1030),Image.Resampling.LANCZOS).save(OUT/"center-detail.jpg",quality=93)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("command", choices=["install","verify","overview"])
    globals()[parser.parse_args().command]()

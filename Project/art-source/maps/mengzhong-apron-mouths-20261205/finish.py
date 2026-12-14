"""Remove shop ground plates and blend each travelled entrance over the existing stone."""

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
OUT = PROJECT.parent/"outputs"/HERE.name
RES = PROJECT/"assets"/"resources"
MAP = RES/"data/maps/mengzhong.json"
PREVIOUS = HERE.parent/"mengzhong-apron-transitions-20261205"
ART = HERE.parent/"mengzhong-unified-town-20261205"
RUNTIME = RES/"maps"/HERE.name
TEXTURES = HERE/"textures"
SCALE = 8/3
SHOPS = ("weapon-storefront","gemshop-building","subject-smith-building","tailor-building")

sys.path.insert(0,str(PREVIOUS))
from transition import natural_mask  # noqa: E402
from rebuild import materials, pavement, paint_course, segments, shadow  # noqa: E402

# Coordinates are on the approved art plan, along the normal walking curves. Each point
# also specifies the half-width of the dust brush and its opacity at the path centre.
TRAILS = {
    "weapon": [(287,550,15,.22),(296,562,31,.46),(304,578,28,.84),
               (310,588,22,.63),(316,600,16,.45),(315,614,8,.12),(311,621,4,.015)],
    "jewelry": [(925,548,13,.20),(931,565,23,.45),(937,577,24,.78),
                (942,589,16,.52),(935,598,12,.33),(932,610,6,.08),(927,615,3,.012)],
    "forge": [(300,784,13,.17),(335,793,21,.31),(384,789,27,.47),
              (420,776,25,.58),(447,765,25,.80),(459,758,22,.79),
              (472,750,17,.55),(487,748,12,.31),(498,743,6,.09),(505,740,3,.012)],
    "tailor": [(959,782,15,.24),(926,793,27,.37),(886,789,24,.49),
               (846,775,23,.58),(804,771,23,.72),(790,768,20,.74),
               (777,763,14,.49),(763,756,9,.24),(754,753,5,.08),(747,752,3,.01)],
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path,data):
    tmp=path.with_suffix(path.suffix+".writing")
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    tmp.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rgb(path):
    with Image.open(path) as im:
        return np.asarray(im.convert("RGB"))


def stone_without_shop_plates():
    original,_=pavement()
    main=np.zeros_like(original)
    for x,y,r,b in ((80,578,1172,652),(596,126,657,1254),(596,0,656,130),(452,441,801,804),
                    (767,270,1009,357)):
        cv2.rectangle(main,(x,y),(r,b),255,-1)
    for footprint in (
        [(824,350),(875,350),(875,367),(824,368)],
        [(804,934),(874,934),(875,953),(804,952)],
        [(805,1037),(853,1037),(854,1055),(804,1056)],
    ):
        cv2.fillPoly(main,[np.int32(footprint)],255)
    cleaned=cv2.GaussianBlur(main,(5,5),.8)
    assert np.count_nonzero(original>cleaned)>1000
    assert np.count_nonzero(cleaned>original)==0
    return original.astype(np.float32)/255,cleaned.astype(np.float32)/255


def soil_trails(x,y):
    brush=np.zeros(x.shape,np.float32)
    for route in TRAILS.values():
        for a,b in zip(route[:-1],route[1:],strict=True):
            ax,ay,w1,s1=a
            bx,by,w2,s2=b
            pad=max(w1,w2)*1.5
            if x.min()>max(ax,bx)+pad or x.max()<min(ax,bx)-pad or y.min()>max(ay,by)+pad or y.max()<min(ay,by)-pad:
                continue
            dx,dy=bx-ax,by-ay
            t=np.clip(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1)
            u=x-(ax+t*dx)
            v=y-(ay+t*dy)
            w=w1+(w2-w1)*t
            rough=1.26*np.sin(.29*x+.19*y)+.84*np.cos(.58*y-.23*x)+.63*np.sin(.83*x+.72*y)
            radius=np.maximum(np.hypot(u,v)+rough,0)/w
            opacity=np.clip((np.exp(-radius**2*1.27)-.055)/.945,0,1)*(s1+(s2-s1)*t)
            brush=np.maximum(brush,opacity)
    return brush


def terrain(data):
    scene=data["scene"]
    before,after=stone_without_shop_plates()
    _,apron=natural_mask()
    grass,stone,earth,edging=materials()
    paths=segments()
    tint=np.median(earth[::32,::32],axis=(0,1))-np.median(stone[::32,::32],axis=(0,1))
    extent=scene["sourceWidth"]
    report=[]
    for tile in scene["floorChunks"]:
        x=(tile["x"]-extent/2)/3.12+627+np.arange(1024)/SCALE
        y=(tile["y"]-extent/2)/3.12+616+np.arange(1024)/SCALE
        if x[-1]<192 or x[0]>1064 or y[-1]<508 or y[0]>825:
            continue
        xx,yy=[v.astype(np.float32) for v in np.meshgrid(x,y)]
        def remap(mask):
            return cv2.remap(mask,xx,yy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
        native=remap(after)
        remove=remap(before)-native
        brush=soil_trails(xx,yy)
        if remove.max()<.01 and brush.max()<.01:
            continue
        _,band=paint_course(x,y,paths,edging)
        alpha=brush*np.maximum(native,band*.94)
        original=rgb(RES/(tile["texture"]+".png"))
        ix=round(tile["x"]/tile["width"])*1024+np.arange(1024)[None,:]
        iy=round(tile["y"]/tile["height"])*1024+np.arange(1024)[:,None]
        lawn=grass[iy%grass.shape[0],ix%grass.shape[1]].astype(np.float32)
        lawn*=1+(.025*np.cos(xx*.014+yy*.003)+.023*np.sin(xx*.019-yy*.011))[...,None]
        clay=earth[iy%earth.shape[0],ix%earth.shape[1]].astype(np.float32)
        paving=stone[iy%stone.shape[0],ix%stone.shape[1]].astype(np.float32)
        floor=remap(apron)[...,None]
        under=(lawn*(1-floor)+clay*floor)
        floor_plane=(under-paving)*(remove*(1-band*.72)*(1-shadow(x[None,:],y[:,None])))[...,None]
        # Colour the existing texture instead of blending in a flat colour. Stone edges
        # and mortar retain their underlying geometry and local brightness difference.
        grain=(clay-cv2.GaussianBlur(clay,(0,0),4))*.30
        stain=(tint+grain)*alpha[...,None]
        output=np.uint8(np.clip(np.rint(original+floor_plane+stain),0,255))
        changed=int(np.any(original!=output,axis=2).sum())
        if changed==0:
            continue
        key=tile["texture"].rsplit("/",1)[-1]
        png=TEXTURES/(key+".png")
        Image.fromarray(output).save(png,compress_level=4)
        report.append({"key":key,"previous":tile["texture"],"changedTexels":changed,
                       "trailPeak":float(alpha.max()),"slabPixelsRemoved":int(np.count_nonzero(remove>.5))})
        tile.update(texture=f"maps/{HERE.name}/{key}",sha256=sha(png))
    assert sum(t["slabPixelsRemoved"] for t in report)>10000
    assert max(t["trailPeak"] for t in report)>.62
    return report


def points(values):
    seq=list(map(int,values.split()))
    return list(zip(seq[::2],seq[1::2],strict=True))


def clean_sprites(data):
    # These cutouts are the ground remnants on the source masks, outside the actual
    # plinths. The entrance steps and footing stones use the existing original pixels.
    masks={
        "weapon-storefront":[
            "447 53 525 52 526 208 510 206 503 191 499 182 493 174 490 165 491 157 486 149 482 140 464 131 453 122 450 109 443 101 440 85",
            "0 339 188 343 188 372 0 372","315 355 356 352 369 360 414 360 440 350 525 345 525 372 315 372",
        ],
        "gemshop-building":[
            "510 153 537 148 537 227 531 228 520 223 511 216 502 206 495 196 487 187 483 179 479 174 481 169 489 170 497 174 502 173 507 165",
            "0 322 65 322 65 345 78 351 78 369 0 369","278 350 426 349 431 353 438 359 518 355 537 351 537 369 278 369",
        ],
        "subject-smith-building":[
            "448 17 621 11 621 112 548 94 525 81 532 69 528 61 521 49 515 38 460 37 454 35",
            "447 16 560 16 560 56 530 56 524 55 520 57 514 59 505 59 495 58 482 54 470 49 461 44 452 36",
            "0 347 104 351 220 350 253 355 254 375 0 375",
            "378 350 423 345 467 331 515 345 551 344 621 324 621 375 378 375",
        ],
        "tailor-building":[
            "0 115 34 115 48 137 39 148 27 154 20 163 0 171",
            "0 334 86 333 100 340 260 346 260 363 0 363",
            "387 345 476 345 495 351 543 351 549 346 609 340 609 363 387 363",
        ],
    }
    textures=data["scene"]["assets"]
    report=[]
    for key in SHOPS:
        asset=textures[key]
        source=RES/(asset["texture"]+".png")
        with Image.open(source) as im:
            rgba=np.asarray(im.convert("RGBA")).copy()
        old=rgba[:,:,3].copy()
        cut=np.zeros(old.shape,np.uint8)
        for shape in masks[key]:
            cv2.fillPoly(cut,[np.int32(points(shape))],255,cv2.LINE_AA)
        left=np.uint8(np.rint(old.astype(np.float32)*(1-cut.astype(np.float32)/255)))
        cut_count=int(np.count_nonzero(old!=left))
        rgba[:,:,3]=left
        out=TEXTURES/(key+".png")
        Image.fromarray(rgba).save(out,compress_level=4)
        assert 50<cut_count<np.count_nonzero(old)*.13,(key,cut_count)
        report.append({"key":key,"alphaPixelsTrimmed":cut_count,"unchangedSize":list(old.shape[::-1])})
        asset.update(texture=f"maps/{HERE.name}/{key}",sha256=sha(out))
    return report


def prepare():
    cv2.setNumThreads(3)
    m=read(HERE/"baseline-map.json")
    floors=terrain(m)
    sprites=clean_sprites(m)
    scene=m["scene"]
    scene["terrainSourceRevision"]=HERE.name
    scene["registrySha256"]=hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],
                                                     sort_keys=True).encode()).hexdigest()
    m.update(revision=HERE.name,groundArtRevision=HERE.name)
    write(HERE/"installed-map.json",m)
    write(OUT/"patch-report.json",{"terrain":floors,"sprites":sprites,"trails":TRAILS})
    print("Prepared",len(floors),"ground textures and",len(sprites),"shop mattes.")


def install():
    a=HERE/"baseline-map.json"
    b=HERE/"installed-map.json"
    receipt=HERE/"registration.json"
    installed=read(receipt)["mapSha256"] if receipt.is_file() else None
    assert sha(MAP) in {sha(a),sha(b),installed}
    old,new=read(a),read(b)
    for key in old.keys()-{"revision","scene","groundArtRevision"}:
        assert old[key]==new[key],key
    for key in old["scene"].keys()-{"floorChunks","assets","registrySha256","terrainSourceRevision"}:
        assert old["scene"][key]==new["scene"][key],key
    for k,asset in old["scene"]["assets"].items():
        target=new["scene"]["assets"][k]
        if k not in SHOPS:
            assert asset==target,k
        else:
            assert (asset["width"],asset["height"])==(target["width"],target["height"]),k
    spec=importlib.util.spec_from_file_location("town_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    helper=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV=HERE.name
    folder=read(PREVIOUS/"directory.meta")
    folder["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,HERE.name+"/directory"))
    write(HERE/"directory.meta",folder)
    RUNTIME.mkdir(exist_ok=True)
    pairs=[(HERE/"directory.meta",RUNTIME.with_suffix(".meta"))]
    patch=read(OUT/"patch-report.json")
    for row in patch["terrain"]+patch["sprites"]:
        key=row["key"]
        png=TEXTURES/(key+".png")
        meta=png.with_suffix(".png.meta")
        with Image.open(png) as image:
            prior=Path(old["scene"]["assets"][key]["texture"]) if key in SHOPS else Path(row["previous"])
            template=RES/Path(str(prior)+".png.meta")
            if not template.exists():template=ART/"textures"/(key+".png.meta")
            write(meta,helper.texture_meta(template,key,*image.size))
        pairs.extend(((png,RUNTIME/png.name),(meta,RUNTIME/meta.name)))
    pairs.append((b,MAP))
    manifest=PROJECT/"resource-manifest.json"
    manifest_hash=sha(manifest)
    registry=read(manifest)
    rows={r["path"]:r for r in registry["resources"]}
    receipts=[]
    for src,dst in pairs:
        key=dst.relative_to(PROJECT).as_posix()
        digest=sha(src)
        row=rows.get(key)
        if row is None:
            row={"path":key}
            registry["resources"].append(row)
        elif row.get("artSource")!=HERE.name:
            row["previousSource"]=row.copy()
        row.update(sha256=digest,source=src.as_posix(),sourceSha256=digest,artSource=HERE.name)
        temp=dst.with_suffix(dst.suffix+".writing")
        shutil.copyfile(src,temp)
        temp.replace(dst)
        assert sha(dst)==digest
        receipts.append({"runtime":key,"source":src.relative_to(PROJECT).as_posix(),"sha256":digest})
    assert sha(manifest)==manifest_hash
    registry["resourceCount"]=len(registry["resources"])
    write(manifest,registry)
    record=HERE/"registration.json"
    sources=[f for f in (HERE/"shop-matte-guide.png",HERE/"prompt.txt") if f.is_file()]
    write(record,{"revision":HERE.name,"previousSource":(PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
                  "mapSha256":sha(MAP),"art_source":["existing","host_image"],
                  "guideSources":{f.relative_to(PROJECT).as_posix():sha(f) for f in sources},"receipts":receipts})
    active=HERE.parent/"mengzhong-active.json"
    state=read(active)
    state.update(apronMouthsRevision=HERE.name,apronMouthsSource=record.relative_to(PROJECT).as_posix())
    write(active,state)
    print("Installed and verified",len(receipts),"texture and map receipts.")


if __name__=="__main__":
    {"prepare":prepare,"install":install}[sys.argv[1]]()

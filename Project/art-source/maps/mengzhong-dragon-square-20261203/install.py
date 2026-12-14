"""Rebuild the central square, its four avenues, and the surrounding shop districts."""
from copy import deepcopy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import shutil
import uuid

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
REV = HERE.name
OUT = PROJECT.parent / "outputs" / REV
DEST = RES / "maps" / REV
MAP = RES / "data/maps/mengzhong.json"
PRIOR = HERE.parent / "mengzhong-portal-court-20261203"
CX, CY = 3072., 3170.974025974026
XSTEP, YSTEP = 114.75, 70.16639610389612
SQUARE, STREET, WALL = 3.15, 1.85, 11.77
SHOPS = {
    "smith-building": (-6.35, -4.45), "cottage-east": (-3.90, -8.15),
    "tailor-building": (-5.75, 5.65), "gemshop-building": (3.95, 6.15),
    "cottage-west": (4.6, -6.1), "merchant-building": (8.15, 3.65),
}
YARDS = {"tailor-yard": "tailor-building", "accessory-yard": "gemshop-building"}
NPCS = {
    "smith-npc": (-2.83,-.72), "weapon-seller-npc": (-1.53,-2.83),
    "bloodstone-npc": (.58,-2.83), "vip-npc": (2.83,-.63),
    "recycle-npc": (2.83,1.30), "gemshop-npc": (1.18,2.83),
    "tailor-visitor": (-.75,2.83),
}
# Short branch lanes end at shop aprons and the two existing courtyard gates.
LANES = [(-6.16,-5.26,-3.99,-1.66), (-3.58,-1.66,-8.11,-7.25),
         (-5.12,-1.66,5.25,6.18), (4.21,5.13,-5.60,-1.66),
         (6.77,7.65,1.66,6.68), (4.58,7.29,5.82,6.68), (7.22,8.85,4.19,5.02)]


def read(p):
    return json.loads(p.read_text("utf-8-sig"))


def save(p, data):
    raw = (json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode()
    if p.exists() and p.read_bytes()==raw:
        return
    temporary=p.with_suffix(p.suffix+".tmp")
    temporary.write_bytes(raw)
    temporary.replace(p)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def module(name, source):
    spec=importlib.util.spec_from_file_location(name,source)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def xy(u,v):
    return np.array([CX+(u-v)*XSTEP,CY+(u+v)*YSTEP])


def uv(x,y):
    dx,dy=(x-CX)/XSTEP,(y-CY)/YSTEP
    return (dy+dx)/2,(dy-dx)/2


def translate(p, shift):
    p["x"]+=shift[0]
    p["y"]+=shift[1]
    if "depth" in p:
        p["depth"]+=shift[1]


def shift_block(b, delta):
    if b["kind"]=="circle":
        b["center"]=(np.array(b["center"])+delta).tolist()
    elif b["kind"]=="polygon":
        b["points"]=(np.array(b["points"])+delta).tolist()
    else:
        for k in ("a","b"):
            b[k]=(np.array(b[k])+delta).tolist()


def layout(data):
    entities={e["id"]:e for e in data["approvedLayout"]["entities"]}
    props=data["scene"]["props"]
    blocks=data["landscape"]["blockers"]
    shifts={}
    for key, coords in (SHOPS | {"noticeboard":(5.65,-3.96)}).items():
        entry=entities[key]
        shifts[key]=xy(*coords)-[entry["x"],entry["y"]]
    for yard, house in YARDS.items():
        shifts[yard]=shifts[house]
    for p in props:
        key=p.get("editorId")
        if key in NPCS:
            shifts[key]=xy(*NPCS[key])-[p["x"],p["depth"]]
        if key in shifts:
            translate(p,shifts[key])
            if key in NPCS:
                p["flipX"]=bool(p["x"]>CX)
    for key, delta in shifts.items():
        e=entities[key]
        translate(e,delta)
        u,v=uv(e["x"],e["y"])
        e.update(col=round(u), row=round(v))
        if key in NPCS:
            e.update(flip=bool(e["x"]>CX), facingAxis="v+" if e["x"]>CX else "u+")
    for b in blocks:
        key="noticeboard" if b["id"]=="noticeboard-base" else b["id"]
        if key in shifts:
            shift_block(b,shifts[key])
    residents={"ambient-neighbours":(6.77,-2.72), "ambient-supplies":(-7.15,-3.08),
               "ambient-hens":(-6.55,8.32)}
    for p in props:
        if p["assetId"] in residents:
            translate(p,xy(*residents[p["assetId"]])-[p["x"],p["depth"]])
    move_garden_plants(props,blocks,residents)


def move_garden_plants(props,blocks,residents):
    """Keep established greenery unless a street, moved yard or doorstep occupies it."""
    occupied=[]
    fixes=[b for b in blocks if b["id"].startswith("fixed-")]
    by_id={b["id"]:b for b in blocks}
    garden=[p for p in props if p["role"] in ("tree","boulder","flowers")]
    def valid(u,v,margin):
        if min(abs(u),abs(v)) < STREET+margin or max(abs(u),abs(v)) < SQUARE+margin:
            return False
        if max(abs(u),abs(v))>11.03 or any(a-margin<u<b+margin and c-margin<v<d+margin for a,b,c,d in LANES):
            return False
        for key,(a,b) in SHOPS.items():
            half=2.13 if key in YARDS.values() else 1.15
            if abs(u-a)<half+margin and abs(v-b)<half+margin:
                return False
        x,y=xy(u,v)
        if ((x-4518)/270)**2+((y-3644)/166)**2<1 or ((x-3072)/300)**2+((y-4380)/120)**2<1:
            return False
        return all((u-a)**2+(v-b)**2>.46 for a,b in residents.values())
    # Reserve all unaffected trunks before selecting new spots.
    todo=[]
    for p in garden:
        u,v=uv(p["x"],p["depth"])
        margin=.57 if p["role"]=="tree" else .25 if p["role"]=="boulder" else .06
        if valid(u,v,margin):
            occupied.append((u,v,margin))
        else:
            todo.append((p,u,v,margin))
    for p,u,v,margin in sorted(todo,key=lambda it:-it[3]):
        candidates=[]
        for i in range(-18,19):
            for j in range(-18,19):
                a,b=u+i*.34,v+j*.34
                if valid(a,b,margin):
                    separation=min((math.hypot(a-c,b-d)-weight for c,d,weight in occupied),default=5)
                    if separation>margin+.12:
                        candidates.append((i*i+j*j, -min(separation,2),a,b))
        if not candidates:
            raise ValueError("No clear garden site for "+str(p))
        _,_,a,b=min(candidates)
        delta=xy(a,b)-[p["x"],p["depth"]]
        block=by_id.get(p.get("decorationId"))
        if not block and p["role"] in ("tree","boulder"):
            block=min(fixes,key=lambda k: math.dist(k["center"],(p["x"],p["depth"])))
            assert math.dist(block["center"],(p["x"],p["depth"]))<10
            fixes.remove(block)
        translate(p,delta)
        if block:
            shift_block(block,delta)
        occupied.append((a,b,margin))


def collision(data, before):
    # Retain the old water, wall edge and terrain restrictions. Only release cells
    # previously owned by a moved footing, then rasterize every current footing.
    grid=data["collisionGrid"]
    cells=(np.arange(grid["columns"])+.5)*32
    gx,gy=np.meshgrid(cells,cells)
    walk=np.array([[value=="1" for value in row] for row in grid["passable"]])
    def mask(b):
        if b["kind"]=="circle":
            x,y=b["center"]
            return np.hypot(gx-x,gy-y)<=b["radius"]+12
        if b["kind"]=="segment":
            x,y=b["a"]; dx,dy=np.subtract(b["b"],b["a"])
            t=np.clip(((gx-x)*dx+(gy-y)*dy)/(dx*dx+dy*dy),0,1)
            return np.hypot(gx-x-t*dx,gy-y-t*dy)<=b["radius"]+13
        poly=np.float32(b["points"])
        result=np.zeros_like(walk)
        for r,c in np.argwhere((gx>=poly[:,0].min()-13)&(gx<=poly[:,0].max()+13)&
                                (gy>=poly[:,1].min()-13)&(gy<=poly[:,1].max()+13)):
            result[r,c]=cv2.pointPolygonTest(poly,(float(gx[r,c]),float(gy[r,c])),True)>=-12
        return result
    for original,changed in zip(before["landscape"]["blockers"],data["landscape"]["blockers"],strict=True):
        if changed!=original:
            walk |= mask(original)
    for b in data["landscape"]["blockers"]:
        if b["id"]!="pond-south":
            walk &= ~mask(b)
    for pond in data["ponds"].values():
        if not isinstance(pond,dict): continue
        x,y,w,h=pond["placement"]
        # No shop replaces water. Preserve all originally blocked shoreline cells
        # inside the registered banks in addition to new nearby solid objects.
        patch=(gx>x-16)&(gx<x+w+16)&(gy>y-16)&(gy<y+h+16)
        old=np.array([[c=="1" for c in row] for row in before["collisionGrid"]["passable"]])
        walk[patch] &= old[patch]
    lines=["".join("1" if value else "0" for value in row) for row in walk]
    nav=module("native_town_navigation",PROJECT/"tools/town-reference-interior.py")
    nav.OUT=OUT
    spawn=data["heroSpawn"]
    grid["passable"],_=nav.refine_walkspace(lines,(3072+64*spawn["x"],3072-64*spawn["y"]),.54*64)


def pave(data):
    floor=data["scene"]["floorChunks"]
    dragon=np.asarray(Image.open(HERE/"dragon-court.png").convert("RGB"))
    stones=np.asarray(Image.open(HERE/"avenue-stone.png").convert("RGB").resize((576,576),Image.Resampling.LANCZOS))
    original=read(PRIOR/"before-map.json")["scene"]["floorChunks"]
    bed=Image.open(HERE/"grassed-median.png").convert("RGBA")
    bounds=bed.getchannel("A").point(lambda a:255 if a>160 else 0).getbbox()
    median=np.asarray(bed.crop(bounds).resize((416,100),Image.Resampling.LANCZOS).convert("RGBa"))
    shore=[]
    for pond in ("existing","south"):
        x,y,w,h=data["ponds"][pond]["placement"]
        pad=80;rect=(x-pad,y-pad,x+w+pad,y+h+pad)
        bank=Image.new("RGB",(w+2*pad,h+2*pad))
        for old in original:
            tx,ty=old["x"],old["y"]
            if tx+1024>rect[0] and tx<rect[2] and ty+1024>rect[1] and ty<rect[3]:
                with Image.open(RES/(old["texture"]+".png")) as tile:
                    bank.paste(tile,(tx-rect[0],ty-rect[1]))
        rgb=np.asarray(bank).astype(np.int16)
        wet=(rgb[:,:,2]>rgb[:,:,0]+18)&(rgb[:,:,1]>rgb[:,:,0]+10)
        dry_distance=cv2.distanceTransform((~wet).astype(np.uint8),cv2.DIST_L2,5)
        shore.append((rect,dry_distance))
    jobs={}
    textures=HERE/"textures";textures.mkdir(exist_ok=True)
    for chunk,old in zip(floor,original,strict=True):
        x,y=chunk["x"],chunk["y"]
        gy,gx=np.indices((chunk["height"],chunk["width"]),dtype=np.float32)
        u,v=uv(gx+x,gy+y)
        au,av=np.abs(u),np.abs(v)
        q=np.maximum(au,av); n=np.minimum(au,av)
        main=np.minimum(STREET-n,WALL-q)
        lane=np.full_like(main,-20)
        for a,b,c,d in LANES:
            lane=np.maximum(lane,np.minimum(np.minimum(u-a,b-u),np.minimum(v-c,d-v)))
        dist=np.maximum(main,lane)
        for (l,t,r,b),clear in shore:
            left,top,right,bottom=max(l,x),max(t,y),min(r,x+chunk["width"]),min(b,y+chunk["height"])
            if left<right and top<bottom:
                region=dist[top-y:bottom-y,left-x:right-x]
                region[:]=np.minimum(region,(clear[top-t:bottom-t,left-l:right-l]-26)/120)
        if not np.any((dist>-.025)|(q<SQUARE+.02)):
            continue
        old_path=RES/(old["texture"]+".png")
        base=np.array(Image.open(old_path).convert("RGB"),np.float32)
        # Street particles and mortar come from the painted texture, sampled on both iso axes.
        across=np.where(au>=av,v,u); along=np.where(au>=av,u,v)
        def sample(source,a,b,period):
            h,w=source.shape[:2]
            return cv2.remap(source,(a*w/period % w).astype("float32"),(b*h/period % h).astype("float32"),
                             cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        road=sample(stones,along,across,2.35).astype(np.float32)
        curb=sample(stones,along*1.5,across*.22,2.35).astype(np.float32)*.89
        road=np.where((dist<.13)[...,None],curb,road)
        # Register the two flush, planted medians per avenue on the same ground plane.
        for mid,half,sign in ((4.90,.82,1),(8.18,.97,-1)):
            tx=((q-mid)*sign/(2*half)+.5)*(median.shape[1]-1)
            ty=(across/.48+.5)*(median.shape[0]-1)
            patch=cv2.remap(median,tx.astype(np.float32),ty.astype(np.float32),cv2.INTER_LINEAR)
            road=patch[:,:,:3]+road*(1-patch[:,:,3:4]/255.)
        alpha=np.clip(dist*84+.5,0,1)[...,None]
        base=base*(1-alpha)+road*alpha
        tile=cv2.remap(dragon,((u+SQUARE)*(dragon.shape[1]-1)/(2*SQUARE)).astype(np.float32),
                       ((v+SQUARE)*(dragon.shape[0]-1)/(2*SQUARE)).astype(np.float32),
                       cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        alpha=np.clip((SQUARE-q)*95+.5,0,1)[...,None]
        result=Image.fromarray(np.clip(base*(1-alpha)+tile*alpha,0,255).astype(np.uint8)).convert("RGBA")
        key=Path(old["texture"]).name
        target=textures/(key+".png");result.save(target)
        jobs[key]=(target,old_path.with_suffix(".png.meta"))
        chunk.update(texture="maps/"+REV+"/"+key,sha256=sha(target))
    return jobs


def main():
    before=read(HERE/"before-map.json");current=read(MAP)
    assert current==before or current==read(HERE/"installed-map.json")
    data=deepcopy(before)
    layout(data);collision(data,before);jobs=pave(data)
    layout_source=HERE/"layout.json";approved=data["approvedLayout"]
    save(layout_source,dict(entities=approved["entities"],squareHalfSide=SQUARE,streetWidth=2*STREET,
        shops=SHOPS,npcs=NPCS,sourceAxes=[[XSTEP,YSTEP],[-XSTEP,YSTEP]],center=[CX,CY],
        previousSource=approved["source"],previousSha256=approved["sha256"]))
    approved.update(source=layout_source.relative_to(PROJECT).as_posix(),sha256=sha(layout_source))
    data["dragonSquareRevision"]=REV
    scene=data["scene"];scene["terrainSourceRevision"]=REV
    scene["registrySha256"]=hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],sort_keys=True).encode()).hexdigest()
    previous=module("court",PRIOR/"install.py");helper=previous.town_tools();helper.REV=REV
    rows={}
    def record(path,source):
        key=path.relative_to(PROJECT).as_posix()
        rows[key]=dict(path=key,sha256=sha(path),source=source.as_posix(),sourceSha256=sha(source),artSource=REV)
    DEST.mkdir(exist_ok=True)
    meta=read(DEST.parent/(PRIOR.name+".meta"));meta["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+"/directory"))
    folder=DEST.with_suffix(".meta");save(folder,meta);record(folder,folder)
    for key,(source,template) in jobs.items():
        p=DEST/(key+".png")
        if not p.exists() or sha(p)!=sha(source): shutil.copyfile(source,p)
        record(p,source)
        meta=p.with_suffix(".png.meta");save(meta,helper.texture_meta(template,key,1024,1024));record(meta,meta)
    save(HERE/"installed-map.json",data)
    assert read(MAP)==current
    save(MAP,data);record(MAP,HERE/"installed-map.json")
    manifest=PROJECT/"resource-manifest.json";m=read(manifest)
    for i,row in enumerate(m["resources"]):
        if row["path"] in rows:
            new=rows.pop(row["path"])
            if row.get("artSource")!=REV:new["previousSource"]=row
            elif "previousSource" in row:new["previousSource"]=row["previousSource"]
            m["resources"][i]=new
    m["resources"].extend(rows.values());m["resourceCount"]=len(m["resources"]);save(manifest,m)
    reg=HERE/"registration.json"
    save(reg,dict(revision=REV,previous=PRIOR.name,mapSha256=sha(MAP),beforeSha256=sha(HERE/"before-map.json"),
                  route="built-in image_gen",art_source=["host_image","existing"],estimateUsd=None,
                  masters={p.name:sha(p) for p in HERE.glob("*.png")},prompts="generation-prompts.json",
                  textures={k:sha(v[0]) for k,v in jobs.items()}))
    active=HERE.parent/"mengzhong-active.json";state=read(active)
    state.update(dragonSquareRevision=REV,dragonSquareSource=reg.relative_to(PROJECT).as_posix())
    save(active,state)
    print(f"Installed {len(jobs)} floor chunks, {len(SHOPS)} shop plots and {len(NPCS)} NPCs")


if __name__=="__main__":
    main()

"""Register the generated limestone edging and its fitted turns to the current floor."""

import hashlib
import importlib.util
import json
import math
from pathlib import Path
import shutil
import sys
import uuid

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
OUT = PROJECT.parent / "outputs" / HERE.name
RES = PROJECT / "assets" / "resources"
MAP = RES / "data" / "maps" / "mengzhong.json"
PREVIOUS = HERE.parent / "mengzhong-plaza-dragon-inlay-20261205"
MATERIAL = HERE.parent / "mengzhong-material-integration-20261205"
SANDSTONE = HERE.parent / "mengzhong-sandstone-replica-20261205"
TEXTURES = HERE / "textures"
RUNTIME = RES / "maps" / HERE.name
REFERENCE_TO_FLOOR = 8 / 3
OUTLINE_WIDTH = 13.0

sys.path.insert(0, str(MATERIAL))
from integrate import atlas_materials, base_masks, repeat, shade_and_wear  # noqa: E402


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    staged = path.with_suffix(path.suffix + ".writing")
    staged.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    staged.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def image(path):
    with Image.open(path) as asset:
        return np.asarray(asset.convert("RGB"))


def soft_tone(material, target):
    center = material[7:-7, 10:-10]
    offset = np.clip(np.asarray(target) - np.median(center, axis=(0,1)), -14, 14)
    return np.uint8(np.clip(material.astype(np.float32) + offset, 0, 255))


def edge_materials():
    art = image(HERE / "edging-atlas.png")
    assert art.shape[:2] == (1254,1254)
    strips = []
    for y in (294,828):
        strips.append(soft_tone(art[y+2:y+78,73:749],(209,184,147)))
    bends = []
    for cy, start, finish in ((325,-math.pi/2,0),(875,0,math.pi/2)):
        # Unwrap the generated quarter-stone, keeping its painted wedge joint and bevel.
        theta = np.linspace(start,finish,160)[None,:]
        normal = np.linspace(0,1,76)[:,None]
        rx = 149 - 73 * normal
        ry = 160 - 74 * normal
        x = (986 + rx*np.cos(theta)).astype(np.float32)
        y = (cy + ry*np.sin(theta)).astype(np.float32)
        wedge = cv2.remap(art,x,y,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        rgb = wedge.astype(np.int16)
        invalid = ((rgb[:,:,0]-rgb[:,:,2])<15) | (rgb[:,:,0]<106)
        # Use the matching straight face for only the backing pixels at the outermost cut.
        replacement = cv2.resize(strips[len(bends)],(160,76),interpolation=cv2.INTER_AREA)
        wedge[invalid] = replacement[invalid]
        bends.append(soft_tone(wedge,(209,184,147)))
    return strips,bends


def outline(north):
    """Reference coordinates measured against the user-marked shoulder."""
    if north:
        return [((81,578),(443,578)),((443,565),13,90,0),((456,565),(456,459)),
                ((470,459),14,180,270),((470,445),(582,445)),((582,430),15,90,0),
                ((597,430),(597,131))]
    return [((81,651),(443,651)),((443,664),13,-90,0),((456,664),(456,786)),
            ((470,786),14,180,90),((470,800),(582,800)),((582,815),15,-90,0),
            ((597,815),(597,1064))]


def segments():
    result = []
    for north in (True,False):
        for east in (False,True):
            band = []
            offset = 0.
            for order,piece in enumerate(outline(north)):
                is_arc = len(piece)==4
                if is_arc:
                    (x,y),radius,start,finish=piece
                    theta=np.linspace(math.radians(start),math.radians(finish),19)
                    points=np.column_stack((x+radius*np.cos(theta),y+radius*np.sin(theta)))
                else:
                    points=np.asarray(piece,dtype=float)
                if east:
                    points[:,0]=1253-points[:,0]
                piece_lengths=np.hypot(*np.diff(points,axis=0).T)
                within=0.
                for a,b,piece_length in zip(points[:-1],points[1:],piece_lengths,strict=True):
                    band.append((a,b,float(piece_length),offset+within,within,
                                 float(piece_lengths.sum()),order,is_arc,bool(north)^bool(east)))
                    within+=float(piece_length)
                offset+=within
            result.extend(band)
    return result


def paint_course(x,y,lines,materials):
    size = (len(y),len(x))
    best = np.full(size,20.0,np.float32)
    rgb = np.zeros((*size,3),np.uint8)
    strips,bends = materials
    for a,b,length,offset,within,across_length,order,arc,side in lines:
        pad=OUTLINE_WIDTH/2+1.3
        columns=np.flatnonzero((x>=min(a[0],b[0])-pad)&(x<=max(a[0],b[0])+pad))
        rows=np.flatnonzero((y>=min(a[1],b[1])-pad)&(y<=max(a[1],b[1])+pad))
        if not len(columns) or not len(rows):
            continue
        local=np.ix_(rows,columns)
        dx=x[columns][None,:]-a[0]
        dy=y[rows][:,None]-a[1]
        tangent=(b-a)/length
        projected=np.clip(dx*tangent[0]+dy*tangent[1],0,length)
        d=np.hypot(dx-projected*tangent[0],dy-projected*tangent[1])
        hit=(d<=pad)&(d<best[local])
        if not hit.any():
            continue
        signed=dx*(-tangent[1])+dy*tangent[0]
        if not side:
            signed=-signed
        v=np.clip(signed/OUTLINE_WIDTH+.5,0,1)
        straight=strips[order%2]
        # Straight stones keep a common world-scale joint spacing. Corners take the
        # separate fitted wedge instead of projecting rectangular pavers through the bend.
        u=(offset+projected)/154
        value=straight[np.rint(v*(straight.shape[0]-1)).astype(int),
                       np.floor((u%1)*(straight.shape[1]-1)).astype(int)]
        if arc:
            bend=bends[(order//2)%2]
            u_bend=np.clip((within+projected)/across_length,0,1)
            sample=bend[np.rint(v*(bend.shape[0]-1)).astype(int),
                        np.rint(u_bend*(bend.shape[1]-1)).astype(int)]
            blend=np.clip(np.minimum(u_bend,1-u_bend)*14,0,1)[...,None]
            value=np.uint8(np.rint(value*(1-blend)+sample*blend))
        best[local]=np.where(hit,d,best[local])
        rgb[local]=np.where(hit[...,None],value,rgb[local])
    return rgb,np.clip((OUTLINE_WIDTH/2-best)/.70+.50,0,1)


def prepare():
    baseline=HERE / "baseline-map.json"
    if not baseline.is_file():
        assert read(MAP)["revision"]==PREVIOUS.name
        shutil.copyfile(MAP,baseline)
    data=read(baseline)
    scene=data["scene"]
    _,stone,_,dust=atlas_materials()
    _,horizontal,vertical=base_masks(image(SANDSTONE/"design.png"))
    old=np.maximum(horizontal,vertical)
    lines=segments()
    generated=edge_materials()
    sheets=[]
    for tile in scene["floorChunks"]:
        name=tile["texture"].rsplit("/",1)[-1]
        old_texture=tile["texture"]
        center=scene["sourceWidth"]/2
        x=(tile["x"]-center)/3.12+627+np.arange(1024)/REFERENCE_TO_FLOOR
        y=(tile["y"]-center)/3.12+616+np.arange(1024)/REFERENCE_TO_FLOOR
        if y.min()>1080 or y.max()<120 or x.min()>1175 or x.max()<80:
            continue
        cap,opacity=paint_course(x,y,lines,generated)
        old_alpha=cv2.remap(old,*[a.astype(np.float32) for a in np.meshgrid(x,y)],
                            cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)/255
        if max(opacity.max(),old_alpha.max())==0:
            continue
        before=image(RES/(old_texture+".png"))
        hsv=cv2.cvtColor(before,cv2.COLOR_RGB2HSV)
        # Repair the small vacated pieces of the prior square turns using the existing
        # art and material phase. Its neighboring lawns already touch the edging.
        on_stone=~((hsv[:,:,0]>=29)&(hsv[:,:,1]>=54))
        col0=round(tile["x"]/tile["width"])*1024
        row0=round(tile["y"]/tile["height"])*1024
        xx=col0+np.arange(1024)[None,:]
        yy=row0+np.arange(1024)[:,None]
        contact,wear=shade_and_wear(x[None,:],y[:,None])
        restored=(repeat(stone,xx,yy)*(1-wear[...,None])+repeat(dust,xx,yy)*wear[...,None])
        restored*=1-contact[...,None]
        repair=old_alpha[...,None]*on_stone[...,None]
        new=before*(1-repair)+restored*repair
        a=opacity[...,None]
        new=np.uint8(np.clip(np.rint(new*(1-a)+cap*a),0,255))
        count=int(np.any(new!=before,axis=2).sum())
        if count==0:
            continue
        path=TEXTURES/(name+".png")
        Image.fromarray(new).save(path,compress_level=4)
        tile.update(texture=f"maps/{HERE.name}/{name}",sha256=sha(path))
        sheets.append({"old":old_texture,"tile":name,"changedTexels":count})
    assert len(sheets)==12, [r["tile"] for r in sheets]
    scene["terrainSourceRevision"]=HERE.name
    scene["registrySha256"]=hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],
                                                     sort_keys=True).encode()).hexdigest()
    data.update(revision=HERE.name,groundArtRevision=HERE.name,plazaEdgingRevision=HERE.name)
    write(HERE/"installed-map.json",data)
    write(OUT/"patch-scope.json",sheets)
    print("Placed four continuous profiles with twelve fitted curves in",len(sheets),"floor chunks.")


def install():
    baseline=HERE/"baseline-map.json"
    staged=HERE/"installed-map.json"
    assert sha(MAP) in {sha(baseline),sha(staged)}
    a,b=read(baseline),read(staged)
    for key in a.keys()-{"scene","revision","groundArtRevision","plazaEdgingRevision"}:
        assert a[key]==b[key],key
    for key in a["scene"].keys()-{"floorChunks","terrainSourceRevision","registrySha256"}:
        assert a["scene"][key]==b["scene"][key],key
    for old,new in zip(a["scene"]["floorChunks"],b["scene"]["floorChunks"],strict=True):
        assert all(old[k]==new[k] for k in ("x","y","width","height"))
    spec=importlib.util.spec_from_file_location("edging_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    helper=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV=HERE.name
    folder=read(MATERIAL/"directory.meta")
    folder["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,HERE.name+"/directory"))
    write(HERE/"directory.meta",folder)
    RUNTIME.mkdir(exist_ok=True)
    pairs=[(HERE/"directory.meta",RUNTIME.with_suffix(".meta"))]
    scope=read(OUT/"patch-scope.json")
    for item in scope:
        name=item["tile"]
        png=TEXTURES/(name+".png")
        meta=png.with_suffix(".png.meta")
        write(meta,helper.texture_meta(MATERIAL/"textures"/(name+".png.meta"),name,1024,1024))
        pairs.extend(((png,RUNTIME/png.name),(meta,RUNTIME/meta.name)))
    pairs.append((staged,MAP))
    manifest=PROJECT/"resource-manifest.json"
    checkpoint=sha(manifest)
    registry=read(manifest)
    rows={row["path"]:row for row in registry["resources"]}
    receipts=[]
    for src,dst in pairs:
        key=dst.relative_to(PROJECT).as_posix()
        checksum=sha(src)
        row=rows.get(key)
        if row is None:
            row={"path":key}
            registry["resources"].append(row)
        elif row.get("artSource")!=HERE.name:
            row["previousSource"]=row.copy()
        row.update(sha256=checksum,source=src.as_posix(),sourceSha256=checksum,artSource=HERE.name)
        scratch=dst.with_suffix(dst.suffix+".writing")
        shutil.copyfile(src,scratch)
        scratch.replace(dst)
        assert sha(dst)==checksum
        receipts.append({"runtime":key,"source":src.relative_to(PROJECT).as_posix(),"sha256":checksum})
    assert sha(manifest)==checkpoint
    registry["resourceCount"]=len(registry["resources"])
    write(manifest,registry)
    record=HERE/"registration.json"
    write(record,{"revision":HERE.name,"mapSha256":sha(MAP),"previousSource":
        (PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
        "source":(HERE/"edging-atlas.png").relative_to(PROJECT).as_posix(),
        "sourceSha256":sha(HERE/"edging-atlas.png"),"art_source":"host_image","route":"built-in ImageGen",
        "prompt":"prompt.txt","widthReferencePixels":OUTLINE_WIDTH,"receipts":receipts})
    active=HERE.parent/"mengzhong-active.json"
    active_map=read(active)
    active_map.update(plazaEdgingRevision=HERE.name,plazaEdgingSource=record.relative_to(PROJECT).as_posix())
    write(active,active_map)
    print("Installed",len(receipts),"edging and map receipts.")


if __name__=="__main__":
    {"prepare":prepare,"install":install}[sys.argv[1]]()

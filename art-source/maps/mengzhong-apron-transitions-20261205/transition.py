"""Replace the four rectilinear shop-apron masks and apply sparse painted ground decals."""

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
OUT = PROJECT.parent / "outputs" / HERE.name
PREVIOUS = HERE.parent / "mengzhong-unified-town-20261205"
RES = PROJECT / "assets" / "resources"
MAP = RES / "data" / "maps" / "mengzhong.json"
RUNTIME = RES / "maps" / HERE.name
TEXTURES = HERE / "textures"
SIZE = 1254
FLOOR_SCALE = 8/3

sys.path.insert(0,str(PREVIOUS))
from rebuild import materials, paint_course, pavement, segments, shadow  # noqa: E402

CONTOURS = {
    "weapon": [(207,433),(237,425),(267,420),(299,416),(331,420),(361,419),(385,432),(419,446),
               (444,453),(460,468),(452,486),(451,512),(462,540),(474,563),(464,574),(441,582),
               (410,584),(378,578),(343,582),(311,588),(281,582),(248,574),(228,565),(207,552),
               (196,532),(198,511),(187,488),(199,466)],
    "jewelry": [(791,456),(816,440),(841,425),(851,415),(881,420),(908,423),(935,417),(958,426),
                (986,432),(1014,428),(1041,442),(1056,462),(1061,487),(1051,509),(1056,524),
                (1038,548),(1017,561),(997,572),(961,584),(921,588),(887,582),(857,580),(822,584),
                (801,577),(786,558),(799,531),(789,508)],
    "forge": [(182,705),(202,681),(232,665),(260,657),(280,650),(314,645),(346,652),(384,646),
              (416,651),(444,666),(465,678),(473,697),(460,719),(453,742),(464,767),(464,780),
              (451,797),(428,806),(400,810),(367,805),(343,814),(319,809),(291,798),(267,802),
              (241,788),(218,791),(206,776),(190,766),(191,745),(180,725)],
    "tailor": [(795,670),(822,666),(850,651),(881,647),(909,652),(941,648),(977,651),(1002,663),
               (1032,669),(1052,682),(1065,705),(1057,731),(1064,751),(1049,772),(1033,789),
               (1003,796),(978,793),(953,804),(925,812),(897,800),(873,808),(839,801),(813,796),
               (798,783),(789,764),(801,740),(787,716),(791,692)],
}

BOUNDS = {"weapon":(174,410,482,601),"jewelry":(778,408,1088,599),
          "forge":(170,632,483,827),"tailor":(777,634,1088,832)}

TRACKS = [
    (308,578,25,10,.26),(357,580,16,7,.15),(459,541,13,21,.23),
    (937,578,28,11,.24),(973,581,15,7,.15),(795,542,12,20,.21),
    (311,652,25,10,.24),(345,649,15,8,.16),(456,768,13,19,.22),
    (935,652,26,11,.24),(969,650,19,7,.17),(799,758,12,21,.23),
]

# Individual art stamps along observed entry paths and the irregular terrain line.
# x, y, width, height and opacity share the design's coordinate space.
MARKS = {
 "grass": [
    (199,465,15,7,.66),(185,489,19,9,.70),(202,533,18,8,.62),(228,565,17,9,.58),
    (270,421,17,7,.58),(383,432,22,9,.53),(420,448,16,8,.62),
    (813,439,13,7,.59),(883,420,19,9,.63),(940,419,21,9,.70),(1040,446,22,10,.67),
    (1058,489,15,8,.60),(1040,545,18,8,.60),(1006,567,17,8,.64),
    (188,711,20,9,.62),(187,742,17,8,.62),(219,789,22,10,.67),(266,799,19,9,.64),
    (346,813,14,8,.64),(408,809,19,10,.55),(452,799,17,7,.61),
    (793,698,17,8,.63),(1058,730,18,8,.60),(1048,775,19,8,.66),(1009,791,21,9,.64),
    (966,802,14,6,.69),(922,810,18,8,.62),(859,805,20,8,.58),(812,795,15,7,.56)],
 "dust": [
    (270,578,14,6,.27),(309,579,20,7,.39),(327,584,16,6,.34),(368,577,22,8,.35),
    (450,519,16,7,.26),(460,550,18,7,.34),(445,570,22,8,.33),
    (829,578,17,7,.31),(897,579,18,7,.25),(945,583,23,8,.42),(966,577,19,8,.35),
    (795,533,19,7,.24),(799,564,16,8,.32),
    (270,651,16,6,.30),(303,650,21,8,.42),(332,655,18,6,.31),(383,651,22,8,.33),
    (454,762,18,7,.30),(459,779,20,7,.32),(442,794,19,7,.24),
    (868,650,16,7,.31),(918,652,23,8,.33),(947,651,21,8,.40),(995,657,16,7,.27),
    (791,745,15,7,.24),(797,770,21,7,.31)],
 "gravel": [
    (195,501,13,7,.55),(243,569,9,5,.61),(438,543,10,5,.55),
    (1050,478,10,5,.60),(1026,558,12,6,.52),(843,569,9,5,.60),
    (206,775,13,6,.58),(246,786,11,6,.59),(425,802,13,7,.57),
    (1062,721,10,5,.55),(1025,782,14,7,.61),(870,798,12,6,.61)],
 "mixed": [
    (219,446,16,8,.50),(336,421,16,8,.53),(206,547,19,8,.50),
    (833,430,19,8,.53),(1004,432,15,7,.56),(1026,554,15,8,.50),
    (192,723,18,8,.56),(234,789,17,8,.55),(377,809,16,7,.52),
    (1059,747,18,8,.57),(1032,786,13,7,.60),(910,800,16,8,.50)],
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


def smooth_outline(control):
    p=np.asarray(control,dtype=float)
    chain=[]
    for i in range(len(p)):
        a,b,c,d=[p[j%len(p)] for j in (i-1,i,i+1,i+2)]
        for t in np.linspace(0,1,8,endpoint=False):
            chain.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
    return np.rint(chain).astype(np.int32)


def natural_mask():
    _,old=pavement()
    new=old.astype(np.float32)/255
    rng=np.random.default_rng(867)
    broad=cv2.GaussianBlur(rng.normal(0,1,(SIZE,SIZE)).astype(np.float32),(0,0),6.9)
    fine=cv2.GaussianBlur(rng.normal(0,1,(SIZE,SIZE)).astype(np.float32),(0,0),1.9)
    shape_noise=2.6*broad/broad.std()+.83*fine/fine.std()
    for name,poly in CONTOURS.items():
        l,t,r,b=BOUNDS[name]
        lawn=np.zeros((b-t,r-l),np.uint8)
        cv2.fillPoly(lawn,[smooth_outline(poly)-[l,t]],1)
        distance=cv2.distanceTransform(lawn,cv2.DIST_L2,5)-cv2.distanceTransform(1-lawn,cv2.DIST_L2,5)
        yy,xx=np.mgrid[t:b,l:r]
        width=3.8+1.25*np.sin(xx*.07+yy*.057)
        alpha=np.clip(.5+(distance+shape_noise[t:b,l:r])/(2*width),0,1)
        # Two existing yard paths have their own narrower traffic lines merging gradually
        # into the widened shop apron.
        if name in ("weapon","jewelry"):
            x=361 if name=="weapon" else 852
            feeder=np.zeros_like(lawn)
            cv2.line(feeder,(x-l,-8),(x-l+1,448-t),255,17,cv2.LINE_AA)
            alpha=np.maximum(alpha,cv2.GaussianBlur(feeder,(13,13),2.6)/255)
        # At the perimeter of the edit envelope keep the native surrounding materials.
        margin=np.minimum.reduce((xx-l,r-1-xx,yy-t,b-1-yy))
        blend=np.clip(margin/6,0,1)
        new[t:b,l:r]=alpha*blend+new[t:b,l:r]*(1-blend)
    return old.astype(np.float32)/255,new


def decal_sheet():
    sheet=rgb(HERE/"transition-atlas.png")
    matte=[]
    for i in range(4):
        q=np.array_split(np.array_split(sheet,2,axis=0)[i//2],2,axis=1)[i%2]
        signed=q.astype(np.int16)
        magenta=np.minimum(signed[:,:,0],signed[:,:,2])-signed[:,:,1]
        back=(magenta>33)&(signed[:,:,0]>140)&(signed[:,:,2]>139)
        alpha=np.uint8(~back)*255
        cnt,labels,stats,_=cv2.connectedComponentsWithStats(alpha)
        for index in range(1,cnt):
            if stats[index,cv2.CC_STAT_AREA]<9:
                alpha[labels==index]=0
        # Remove violet spill from the generated matte before resampling to gameplay size.
        clean=q.copy()
        spill=(alpha>0)&(magenta>12)
        clean[:,:,2]=np.where(spill,np.minimum(signed[:,:,2],signed[:,:,1]+9),signed[:,:,2])
        rgba=Image.fromarray(clean).convert("RGBA")
        rgba.putalpha(Image.fromarray(alpha))
        region=rgba.getbbox()
        if not region:
            raise ValueError("Empty transition decal")
        matte.append(rgba.crop(region))
    return dict(zip(("grass","dust","gravel","mixed"),matte,strict=True))


def paint_marks(tile,stamps,left,top):
    result=Image.fromarray(tile).convert("RGBA")
    limits=(left,top,left+1024/FLOOR_SCALE,top+1024/FLOOR_SCALE)
    for name,items in MARKS.items():
        for i,(x,y,w,h,opacity) in enumerate(items):
            px,py=x-w/2,y-h/2
            if px+w<limits[0] or px>limits[2] or py+h<limits[1] or py>limits[3]:
                continue
            tex=stamps[name].resize((round(w*FLOOR_SCALE),round(h*FLOOR_SCALE)),Image.Resampling.LANCZOS)
            if i%2:
                tex=tex.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            tex.putalpha(tex.getchannel("A").point(lambda a:round(a*opacity)))
            result.alpha_composite(tex,(round((px-left)*FLOOR_SCALE),round((py-top)*FLOOR_SCALE)))
    return np.asarray(result.convert("RGB"))


def dust_transition(x,y,stone,earth,footprint,edges):
    opacity=np.zeros(x.shape,np.float32)
    for cx,cy,rx,ry,peak in TRACKS:
        if cx+rx*2<x.min() or cx-rx*2>x.max() or cy+ry*2<y.min() or cy-ry*2>y.max():
            continue
        falloff=((x-cx)/rx)**2+((y-cy)/ry)**2
        opacity=np.maximum(opacity,np.clip(np.exp(-falloff)-.045,0,1)*peak)
    opacity*=np.maximum(footprint,edges)
    modulation=.8+.2*np.sin(x*.58+y*.71)*np.sin(y*.37)
    tint=(np.median(earth[0::32,0::32],axis=(0,1))-np.median(stone[0::32,0::32],axis=(0,1)))
    # A restrained tint leaves the native stone joints intact under the dust.
    return tint*(opacity*modulation)[...,None]


def prepare():
    cv2.setNumThreads(3)
    data=read(HERE/"baseline-map.json")
    scene=data["scene"]
    before,after=natural_mask()
    main,_=pavement()
    grass,stone,earth,edging=materials()
    paths=segments()
    stamps=decal_sheet()
    extent=scene["sourceWidth"]
    changes=[]
    for tile in scene["floorChunks"]:
        left=(tile["x"]-extent/2)/3.12+627
        top=(tile["y"]-extent/2)/3.12+616
        x=left+np.arange(1024)/FLOOR_SCALE
        y=top+np.arange(1024)/FLOOR_SCALE
        if not any(x[-1]>=l and x[0]<=r and y[-1]>=t and y[0]<=b for l,t,r,b in BOUNDS.values()):
            continue
        xx,yy=[a.astype(np.float32) for a in np.meshgrid(x,y)]
        def remap(mask):
            return cv2.remap(mask,xx,yy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
        original=rgb(RES/(tile["texture"]+".png"))
        n=np.arange(1024)
        ix=round(tile["x"]/tile["width"])*1024+n[None,:]
        iy=round(tile["y"]/tile["height"])*1024+n[:,None]
        lawn=grass[iy%grass.shape[0],ix%grass.shape[1]].astype(np.float32)
        lawn*=1+(.025*np.cos(xx*.014+yy*.003)+.023*np.sin(xx*.019-yy*.011))[...,None]
        packed=earth[iy%earth.shape[0],ix%earth.shape[1]].astype(np.float32)
        _,band=paint_course(x,y,paths,edging)
        # Apply the real material difference through all existing layers. Where apron
        # opacity does not change, the original Cocos texture stays pixel-identical.
        footprint=remap(main)/255
        delta=remap(after)-remap(before)
        delta*=1-footprint
        delta*=1-band*.72
        delta*=1-shadow(x[None,:],y[:,None])
        dirt=dust_transition(xx,yy,stone,earth,footprint,band)
        composed=np.uint8(np.clip(np.rint(original+(packed-lawn)*delta[...,None]+dirt),0,255))
        paint=paint_marks(composed,stamps,left,top)
        altered=int(np.any(original!=paint,axis=2).sum())
        if altered==0:
            continue
        old=tile["texture"]
        key=old.rsplit("/",1)[-1]
        texture=TEXTURES/(key+".png")
        Image.fromarray(paint).save(texture,compress_level=4)
        tile.update(texture=f"maps/{HERE.name}/{key}",sha256=sha(texture))
        changes.append({"file":key,"prior":old,"affectedTexels":altered})
    assert len(changes)==8,[r["file"] for r in changes]
    scene["terrainSourceRevision"]=HERE.name
    scene["registrySha256"]=hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],scene["assets"]],
                                                     sort_keys=True).encode()).hexdigest()
    data.update(revision=HERE.name,groundArtRevision=HERE.name)
    write(HERE/"installed-map.json",data)
    write(OUT/"transition-report.json",{"relativeAprons":BOUNDS,"apronCount":4,
        "stamps":sum(len(points) for points in MARKS.values()),"tiles":changes})
    print(f"Four irregular apron transitions across {len(changes)} floor textures.")


def install():
    baseline=HERE/"baseline-map.json"
    stage=HERE/"installed-map.json"
    assert sha(MAP) in {sha(stage),sha(baseline)}
    old,new=read(baseline),read(stage)
    for key in old.keys()-{"revision","groundArtRevision","scene"}:
        assert old[key]==new[key],key
    for key in old["scene"].keys()-{"floorChunks","terrainSourceRevision","registrySha256"}:
        assert old["scene"][key]==new["scene"][key],key
    for a,b in zip(old["scene"]["floorChunks"],new["scene"]["floorChunks"],strict=True):
        assert all(a[k]==b[k] for k in ("x","y","width","height"))
    spec=importlib.util.spec_from_file_location("town_meta",HERE.parent/"town-taller-walls-life-20261119/town-life.py")
    helper=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.REV=HERE.name
    directory=read(PREVIOUS/"directory.meta")
    directory["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,HERE.name+"/directory"))
    write(HERE/"directory.meta",directory)
    RUNTIME.mkdir(exist_ok=True)
    pairs=[(HERE/"directory.meta",RUNTIME.with_suffix(".meta"))]
    for modified in read(OUT/"transition-report.json")["tiles"]:
        key=modified["file"]
        png=TEXTURES/(key+".png")
        meta=png.with_suffix(".png.meta")
        write(meta,helper.texture_meta(PREVIOUS/"textures"/(key+".png.meta"),key,1024,1024))
        pairs.extend(((png,RUNTIME/png.name),(meta,RUNTIME/meta.name)))
    pairs.append((stage,MAP))
    manifest=PROJECT/"resource-manifest.json"
    checkpoint=sha(manifest)
    listing=read(manifest)
    rows={r["path"]:r for r in listing["resources"]}
    receipts=[]
    for src,dest in pairs:
        ident=dest.relative_to(PROJECT).as_posix()
        digest=sha(src)
        record=rows.get(ident)
        if record is None:
            record={"path":ident}
            listing["resources"].append(record)
        elif record.get("artSource")!=HERE.name:
            record["previousSource"]=record.copy()
        record.update(sha256=digest,source=src.as_posix(),sourceSha256=digest,artSource=HERE.name)
        temp=dest.with_suffix(dest.suffix+".writing")
        shutil.copyfile(src,temp)
        temp.replace(dest)
        assert sha(dest)==digest
        receipts.append({"runtime":ident,"source":src.relative_to(PROJECT).as_posix(),"sha256":digest})
    assert sha(manifest)==checkpoint
    listing["resourceCount"]=len(listing["resources"])
    write(manifest,listing)
    register=HERE/"registration.json"
    write(register,{"revision":HERE.name,"art_source":["existing","host_image"],
                    "route":"built-in ImageGen atlas and existing native ground family",
                    "previousSource":(PREVIOUS/"registration.json").relative_to(PROJECT).as_posix(),
                    "atlasSha256":sha(HERE/"transition-atlas.png"),"mapSha256":sha(MAP),"receipts":receipts})
    active=HERE.parent/"mengzhong-active.json"
    data=read(active)
    data.update(apronTransitionsRevision=HERE.name,apronTransitionsSource=register.relative_to(PROJECT).as_posix())
    write(active,data)
    print(f"Verified {len(receipts)} registered files and a visual-only map delta.")


if __name__=="__main__":
    {"prepare":prepare,"install":install}[sys.argv[1]]()

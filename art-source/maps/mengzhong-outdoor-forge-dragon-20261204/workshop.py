"""Align the outdoor workstation and the original coiled-dragon relief to the approved town."""
from copy import deepcopy
from pathlib import Path
import hashlib
import importlib.util
import json
import shutil
import sys
import uuid

import cv2
import numpy as np
from PIL import Image,ImageDraw

HERE=Path(__file__).resolve().parent
REV=HERE.name
BASE=HERE.parent/"mengzhong-reference-replica-20261204"
sys.path.insert(0,str(BASE))
from calibration import PROJECT,RES,MAP,SERVICES,WORLD,EXTENT,SCALE,PPU,source,world,read,save,sha

OUT=PROJECT.parent/"outputs"/REV
TEX=HERE/"textures"
DEST=RES/"maps"/REV
DRAGON=HERE.parent/"mengzhong-dragon-square-20261203/dragon-court.png"
HISTORIC=HERE.parent/"mengzhong-front-square-20261204/installed-map.json"
NPC="subject-smith-npc"
BUILDING="subject-smith-building"
EMBLEM="courtyard-sandstone-dragon"
SHADOW="outdoor-forge-contact"
CENTER=(627,616)
DIAMETER=212
# Body registration is the weight-bearing boot. The stump and strike are authored in the same atlas.
FOOT=(300,798)
ANCHOR=(41,299)
FEET_HEIGHT=44
REFERENCE_PER_TEXEL=FEET_HEIGHT/(308-51)
CUSTOMER=(362,805)
BADGE_X=18

def project_texel(x,y):
    return (FOOT[0]+(x-ANCHOR[0])*REFERENCE_PER_TEXEL,FOOT[1]+(y-ANCHOR[1])*REFERENCE_PER_TEXEL)

def material(key,filename=None):
    stem=filename or key
    path=TEX/(stem+".png")
    with Image.open(path) as im:
        return dict(texture=f"maps/{REV}/{stem}",width=im.width,height=im.height,sha256=sha(path))

def register_patch(reference,restoration):
    gray=lambda im:cv2.cvtColor(im,cv2.COLOR_RGB2GRAY)
    sift=cv2.SIFT_create()
    kp0,d0=sift.detectAndCompute(gray(restoration),None)
    kp1,d1=sift.detectAndCompute(gray(reference),None)
    matches=cv2.BFMatcher().knnMatch(d0,d1,k=2)
    good=[a for a,b in matches if a.distance<.71*b.distance]
    a=np.float32([kp0[m.queryIdx].pt for m in good]);b=np.float32([kp1[m.trainIdx].pt for m in good])
    transform,inliers=cv2.estimateAffinePartial2D(a,b,method=cv2.RANSAC,ransacReprojThreshold=4)
    if transform is None or int(inliers.sum())<20:raise ValueError("Cannot align the restored storefront")
    return cv2.warpAffine(restoration,transform,(reference.shape[1],reference.shape[0]),
        flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)

def clean_storefront():
    original=Image.open(BASE/"textures"/(BUILDING+".png")).convert("RGBA")
    # The art master is a 4x crop from reference (220,645). The engine texture
    # is a 2x crop from (224,654). This coordinate change keeps every facade edge registered.
    ref=np.array(Image.open(HERE/"references/forge-front.png").convert("RGB"))
    repair=np.array(Image.open(HERE/"originals/forge.png").convert("RGB").resize((900,628),Image.Resampling.LANCZOS))
    aligned=Image.fromarray(register_patch(ref,repair))
    fitted=np.array(aligned.crop((16,36,16+original.width*2,36+original.height*2)).resize(original.size,Image.Resampling.LANCZOS))
    silhouette=[(351,743),(359,741),(365,740),(382,740),(385,742),(394,742),(395,746),
        (393,750),(386,754),(390,758),(390,766),(387,768),(356,768),(355,763),
        (356,757),(360,754),(354,751),(351,748)]
    mask=np.zeros((original.height,original.width),np.uint8)
    cv2.fillPoly(mask,[(np.int32(silhouette)-[224,654]).astype(np.int32)*2],255)
    raw=np.array(original)
    assert raw[:,:,3][mask>0].min()==255
    # Sample matching wood and masonry immediately outside the cut, then feather only the
    # perimeter. Direct replacement removes the old dark metal as well as its gradients.
    dst=raw[:,:,:3].astype(float)
    restored=cv2.GaussianBlur(fitted,(0,0),.7).astype(float)
    ring=(cv2.dilate(mask,np.ones((13,13),np.uint8))>0)&(mask==0)
    shift=np.clip(np.median((dst-restored)[ring],axis=0),-18,18)
    restored=np.clip(restored+shift,0,255)
    weight=cv2.GaussianBlur(cv2.dilate(mask,np.ones((5,5),np.uint8)),(7,7),1.0).astype(float)/255
    raw[:,:,:3]=np.uint8(np.rint(dst*(1-weight[:,:,None])+restored*weight[:,:,None]))
    blue_metal=(dst[:,:,1]-dst[:,:,2]<14)&(dst[:,:,0]-dst[:,:,1]<38)&(mask>0)
    assert blue_metal.sum()>450 and np.mean(raw[:,:,1].astype(float)[blue_metal]-raw[:,:,2].astype(float)[blue_metal])>44
    mask=np.uint8(weight>0)*255
    result=Image.fromarray(raw);result.save(TEX/"forge-empty-threshold.png")
    previous=np.asarray(original)
    assert np.array_equal(raw[mask==0],previous[mask==0]) and np.array_equal(raw[:,:,3],previous[:,:,3])
    rail=Image.new("RGB",(original.width*2,original.height),"#e6b47d")
    for i,im in enumerate((original,result)):rail.paste(im,(i*im.width,0),im)
    rail.save(OUT/"storefront-before-after.jpg",quality=95)
    return {"changedTexels":int(np.any(raw!=previous,axis=2).sum()),"maskTexels":int(np.count_nonzero(mask))}

def sandstone():
    # Use the shipped sculpture itself as the height/detail plate; the recolored art supplies
    # the sandstone pigment ramp. This retains the exact dragon, clouds, scale marks and claws.
    n=672
    crop=(214,198,1040,1029)
    src=np.array(Image.open(DRAGON).convert("RGB").crop(crop).resize((n,n),Image.Resampling.LANCZOS))
    warm=np.array(Image.open(HERE/"originals/dragon.png").convert("RGB").resize((1254,1254),Image.Resampling.LANCZOS)
        .crop(crop).resize((n,n),Image.Resampling.LANCZOS))
    gray=lambda p:cv2.cvtColor(p,cv2.COLOR_RGB2GRAY).astype(float)
    ref=gray(src);colour_luma=gray(warm)
    yy,xx=np.mgrid[:n,:n]
    radius=np.hypot((xx+.5-n/2)/(n/2),(yy+.5-n/2)/(n/2))
    inside=radius<.92
    road=np.median(np.array(Image.open(BASE/"restored.png"))[525:700,548:710],axis=(0,1))
    quant=[.002,.055,.27,.52,.78,.947,.998]
    stops=np.quantile(ref[inside],quant)
    levels=np.quantile(colour_luma[inside],quant)
    palette=[]
    for v in levels:
        band=inside&(np.abs(colour_luma-v)<2.8)
        palette.append(np.median(warm[band],axis=0))
    palette=np.array(palette)
    # Match the blush sandstone street, with umber cut-lines and lighter buff ridges.
    mid=palette[3].copy()
    palette=road-[12,12,10]+(palette-mid)*np.array([.94,1.13,1.16])
    colours=np.uint8(np.clip(np.dstack([np.interp(ref,stops,palette[:,c]) for c in range(3)]),0,255))
    alpha=np.uint8(np.round(np.clip((1-radius)/.035,0,1)*249))
    result=Image.fromarray(np.dstack((colours,alpha)));result.save(TEX/(EMBLEM+".png"),compress_level=6)
    return dict(referenceCrop=crop,diameterReferencePixels=DIAMETER,streetMedian=road.tolist(),
        engravingPalette=np.clip(palette,0,255).round().astype(int).tolist())

def contact_shadow():
    im=Image.open(RES/"art/shadow.png").convert("RGBA")
    mask=im.getchannel("A");mask=mask.crop(mask.getbbox())
    s=4;box=(FOOT[0]-9,FOOT[1]-2,FOOT[0]+39,FOOT[1]+11)
    layer=Image.new("RGBA",((box[2]-box[0])*s,(box[3]-box[1])*s))
    for x,y,w,h,alpha in [(FOOT[0]+1.8,FOOT[1]+2.5,14,4.5,.22),(*project_texel(154,330),23,5.4,.26)]:
        shadow=Image.new("RGBA",(round(w*s),round(h*s)),(66,38,24))
        shadow.putalpha(mask.resize(shadow.size,Image.Resampling.LANCZOS).point(lambda v:round(v*alpha)))
        layer.alpha_composite(shadow,(round((x-w/2-box[0])*s),round((y-h/2-box[1])*s)))
    layer.save(TEX/(SHADOW+".png"))
    return box

def ground_prop(key,center,width,height,scale):
    x,y=source(*center)
    return dict(assetId=key,x=x,y=y,width=round(width*SCALE,6),height=round(height*SCALE,6),scale=scale,
        pivot=[.5,.5],rotation=0,flipX=False,layer="rear",depth=y,role="paving" if key==EMBLEM else "contact-shadow")

def install_collider(data):
    grid=data["collisionGrid"];n=grid["columns"];step=EXTENT/n
    center=project_texel(155,325)
    rx,ry=8.8,3.5
    pts=[(center[0]+rx*np.cos(t),center[1]+ry*np.sin(t)) for t in np.arange(12)*np.pi/6]
    data["landscape"]["blockers"].append(dict(id="outdoor-anvil",kind="polygon",points=[source(x,y) for x,y in pts]))
    # Rasterize the base at collision cell centres, using the same registration as the scenery.
    coords=((np.arange(n)+.5)*step-EXTENT/2)/SCALE
    xx,yy=np.meshgrid(coords+CENTER[0],coords+CENTER[1])
    rr,cc=np.where(((xx-center[0])/rx)**2+((yy-center[1])/ry)**2<=1)
    assert len(rr)>=2
    for r,c in zip(rr,cc):
        row=grid["passable"][r]
        assert row[c]=="1"
        grid["passable"][r]=row[:c]+"0"+row[c+1:]
    return dict(center=center,baseRadii=[rx,ry],blockedCells=len(rr),strike=project_texel(135,219),feet=FOOT)

def prepare():
    cv2.setNumThreads(1)
    recolour=sandstone();threshold=clean_storefront();box=contact_shadow()
    data=read(BASE/"installed-map.json");scene=data["scene"];assets=scene["assets"]
    assets[BUILDING]=material(BUILDING,"forge-empty-threshold")
    historic=read(HISTORIC)["scene"]["assets"][NPC]
    assets[NPC]=deepcopy(historic)
    animation=assets[NPC]["animation"]
    animation.update(anchor=list(ANCHOR),offset=[0,0],pixelScale=REFERENCE_PER_TEXEL*SCALE)
    smith=next(p for p in scene["props"] if p.get("editorId")=="smith-npc")
    x,y=source(*FOOT)
    smith.update(x=x,y=y,depth=y,height=44*SCALE,width=29*SCALE,scale=animation["pixelScale"])
    for key in (EMBLEM,SHADOW):assets[key]=material(key)
    scene["props"].append(ground_prop(EMBLEM,CENTER,DIAMETER,DIAMETER,DIAMETER*SCALE/assets[EMBLEM]["width"]))
    scene["props"].append(ground_prop(SHADOW,((box[0]+box[2])/2,(box[1]+box[3])/2),box[2]-box[0],box[3]-box[1],SCALE/4))
    station=install_collider(data)
    layout=read(BASE/"layout.json");layout["revision"]=REV
    for record in layout["entities"]:
        if record["id"]=="smith-npc":record.update(x=x,y=y)
    layout["goals"].update(north=world(*CUSTOMER))
    layout["goals"]["north-threshold"]=world(*FOOT)
    layout["doors"]["smith-npc"].update(feet=[x,y],referenceFoot=list(FOOT),customerApproach=world(*CUSTOMER))
    layout["forgeWorkstation"]=station
    layout["squareInlay"]={"referenceCenter":CENTER,"diameter":DIAMETER,"blocking":False}
    save(HERE/"layout.json",layout)
    data.update(revision=REV,forgeCourtyardRevision=REV)
    data["approvedLayout"].update(source=(HERE/"layout.json").relative_to(PROJECT).as_posix(),sha256=sha(HERE/"layout.json"),
        entities=layout["entities"],replacesPreviouslyFrozenLayout=read(BASE/"installed-map.json")["approvedLayout"]["source"])
    data["landscape"]["editorRevision"]=REV
    scene["registrySha256"]=hashlib.sha256(json.dumps([scene["props"],scene["floorChunks"],assets],sort_keys=True).encode()).hexdigest()
    save(HERE/"installed-map.json",data)
    services=read(BASE/"services.json")
    services.update(layoutSource=data["approvedLayout"]["source"],forgeCourtyardRevision=REV)
    next(n for n in services["npcs"] if n["id"]=="north")["bubbleOffsetX"]=BADGE_X
    save(HERE/"services.json",services)
    save(HERE/"materials.json",{"threshold":threshold,"sandstone":recolour,"workstation":station,
        "originalAtlas":animation["texture"],"animationTimings":[f["durationMs"] for f in animation["frames"]]})
    print("Prepared the warm dragon, cleared threshold, and outdoor working forge.",station)

def write_install():
    regfile=HERE/"registration.json";before=read(regfile) if regfile.exists() else {}
    for live,oldfile,newfile,key in [(MAP,BASE/"installed-map.json",HERE/"installed-map.json","mapSha256"),
        (SERVICES,BASE/"services.json",HERE/"services.json","serviceSha256")]:
        assert sha(live) in {sha(oldfile),sha(newfile),before.get(key)},"Town changed concurrently: "+str(live)
    helper_path=HERE.parent/"town-taller-walls-life-20261119/town-life.py"
    spec=importlib.util.spec_from_file_location("forge_meta",helper_path)
    helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper);helper.REV=REV
    folder=read(BASE/"directory.meta");folder["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+"/directory"))
    save(HERE/"directory.meta",folder);DEST.mkdir(exist_ok=True)
    files=[(HERE/"directory.meta",DEST.with_suffix(".meta"))]
    template=BASE/"textures/subject-smith-building.png.meta"
    for src in sorted(TEX.glob("*.png")):
        with Image.open(src) as im:meta=helper.texture_meta(template,src.stem,*im.size)
        meta["userData"]["hasAlpha"]=True
        save(src.with_suffix(".png.meta"),meta)
        files.extend((p,DEST/p.name) for p in (src,src.with_suffix(".png.meta")))
    files.extend([(HERE/"installed-map.json",MAP),(HERE/"services.json",SERVICES)])
    registry=PROJECT/"resource-manifest.json";digest=sha(registry);manifest=read(registry)
    rows={r["path"]:r for r in manifest["resources"]};receipts=[]
    for origin,dst in files:
        checksum=sha(origin)
        if not dst.exists() or sha(dst)!=checksum:
            tmp=dst.with_suffix(dst.suffix+".writing");shutil.copyfile(origin,tmp);tmp.replace(dst)
        key=dst.relative_to(PROJECT).as_posix();row=rows.get(key)
        if row is None:
            row={"path":key};manifest["resources"].append(row)
        elif row.get("artSource")!=REV:row["previousSource"]=deepcopy(row)
        row.update(sha256=checksum,source=origin.as_posix(),sourceSha256=checksum,artSource=REV)
        receipts.append(dict(runtime=key,master=origin.relative_to(PROJECT).as_posix(),sha256=checksum))
    assert sha(registry)==digest
    manifest["resourceCount"]=len(manifest["resources"]);save(registry,manifest)
    s=read(HERE/"installed-map.json")["scene"]["assets"][NPC]
    inputs=[DRAGON,BASE/"restored.png",BASE/"textures/subject-smith-building.png",HERE/"originals/forge.png",
        HERE/"originals/dragon.png",RES/"art/shadow.png",RES/(s["texture"]+".png"),RES/(s["animation"]["texture"]+".png")]
    save(regfile,dict(revision=REV,previousSource=(BASE/"registration.json").relative_to(PROJECT).as_posix(),
        mapSha256=sha(MAP),serviceSha256=sha(SERVICES),receipts=receipts,sourceSha256={p.relative_to(PROJECT).as_posix():sha(p) for p in inputs},
        art_source=["existing","host_image"],route="built-in ImageGen; original coiled relief and original game striking poses",prompts="prompts.json"))
    active=HERE.parent/"mengzhong-active.json";state=read(active)
    state.update(forgeCourtyardRevision=REV,forgeCourtyardSource=regfile.relative_to(PROJECT).as_posix());save(active,state)
    print("Installed",len(files),"registered files.")

def verify():
    reg=read(HERE/"registration.json")
    for r in reg["receipts"]:
        assert sha(PROJECT/r["runtime"])==sha(PROJECT/r["master"])==r["sha256"],r["runtime"]
    for p,v in reg["sourceSha256"].items():assert sha(PROJECT/p)==v,p
    assert read(HERE.parent/"mengzhong-active.json")["forgeCourtyardRevision"]==REV
    print("Verified all new runtime art, map, services and registered source files.")

if __name__=="__main__":
    {"prepare":prepare,"install":write_install,"verify":verify}[sys.argv[1]]()

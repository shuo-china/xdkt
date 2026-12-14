"""Extract the approved illustrated bestiary into a single Cocos texture."""
import hashlib
import json
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[4]
PROJECT = ROOT / "Project"
SOURCE = Path(__file__).parent
INPUT = ROOT / "outputs/monster-bestiary-concepts-20261202/two-column-scroll/illustrated-bestiary.png"
OUTPUT = ROOT / "outputs/bestiary-detail-ink-installed-20261203"
ART = PROJECT / "assets/resources/art"
ART_DIR = ART / "bestiary"
OUTPUT.mkdir(parents=True, exist_ok=True)
ART_DIR.mkdir(parents=True, exist_ok=True)
src = np.array(Image.open(INPUT).convert("RGB"))
height,width = src.shape[:2]
assert (width,height) == (1254,1254)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def crop(arr, box):
    x,y,w,h = box
    return arr[y:y+h,x:x+w].copy()


def rgba(rgb, alpha=None):
    if alpha is None:
        alpha = np.full(rgb.shape[:2],255,np.uint8)
    return np.dstack([rgb,alpha.astype(np.uint8)])


def contour_alpha(candidate):
    candidate = (candidate.astype(np.uint8) * 255)
    outline = max(cv2.findContours(candidate,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea)
    mask = np.zeros_like(candidate)
    cv2.drawContours(mask,[outline],0,255,-1)
    return cv2.GaussianBlur(mask,(3,3),0.5)


def pending_caption(rgb):
    # Restore the gold underneath the old lettering, keeping the painted rim and alpha.
    ink=np.zeros(rgb.shape[:2],np.uint8)
    ink[6:35,23:178]=255
    clean=Image.fromarray(cv2.inpaint(rgb,ink,3,cv2.INPAINT_TELEA))
    font=ImageFont.truetype(str(ART/"equipment-detail-pixel-faithful-20261113/detail-bold.otf"),24*4)
    lettering=Image.new("L",(clean.width*4,clean.height*4))
    draw=ImageDraw.Draw(lettering)
    title="待收录"
    left,top,right,bottom=draw.textbbox((0,0),title,font=font)
    draw.text(((lettering.width-left-right)/2,(lettering.height-top-bottom)/2),title,font=font,fill=255)
    clean.paste((88,40,6),(0,0,clean.width,clean.height),lettering.resize(clean.size,Image.Resampling.LANCZOS))
    return np.array(clean)


def substrate():
    # Estimate the paper colour under every specimen from the unprinted areas.
    # Reintroduce high frequency paper fibre from a clean sample near the CTA.
    rgb=src.astype(np.float32)
    r,g,b=rgb.transpose(2,0,1)
    blank=((r>=231)&(g>192)&(g<237)&(b>145)&(b<216)&(r-g>=14)&(r-g<50)&(g-b>15)&(g-b<61)).astype(np.float32)
    small = (width//4,height//4)
    weights=cv2.resize(blank,small,interpolation=cv2.INTER_AREA)
    means=cv2.resize(rgb*blank[:,:,None],small,interpolation=cv2.INTER_AREA)
    weights=cv2.GaussianBlur(weights,(0,0),13)
    means=cv2.GaussianBlur(means,(0,0),13)
    means/=np.maximum(weights[:,:,None],.003)
    means=cv2.resize(means,(width,height),interpolation=cv2.INTER_CUBIC)
    patch=crop(rgb,[721,903,62,62])
    detail=patch-cv2.GaussianBlur(patch,(0,0),4.5)
    mirrored=np.concatenate([detail,detail[:,::-1]],axis=1)
    tile=np.concatenate([mirrored,mirrored[::-1]],axis=0)
    fibres=np.tile(tile,(height//124+1,width//124+1,1))[:height,:width]
    return np.uint8(np.clip(means + fibres,0,255))


paper=substrate()


def paper_fill(img, rectangles):
    m=np.zeros(src.shape[:2],np.uint8)
    for x,y,w,h in rectangles:
        m[y:y+h,x:x+w]=255
    m=cv2.GaussianBlur(m,(7,7),1.0).astype(float)[:,:,None]/255
    return np.uint8(img*(1-m)+paper*m+.5)


def wooden_value_clear(img):
    # The original wooden panel is shaded horizontally; sample on both sides
    # of the old green number to reconstruct wood grain matching every row.
    result=img.copy()
    x1,x2,y1,y2=374,473,241,281
    xl=img[y1:y2,356:371].astype(float).mean(axis=1)
    xr=img[y1:y2,478:493].astype(float).mean(axis=1)
    weights=np.linspace(0,1,x2-x1)[None,:,None]
    wood=(xl[:,None,:]*(1-weights)+xr[:,None,:]*weights).astype(np.uint8)
    result[y1:y2,x1:x2]=wood
    return result


def frame_alpha(box):
    r,g,b=crop(src,box).astype(int).transpose(2,0,1)
    return contour_alpha((r>91)&(r>g*1.22)&(r>b*1.4))


def faded_layer(rgb,fade=3):
    h,w=rgb.shape[:2]
    xx,yy=np.meshgrid(np.arange(w),np.arange(h))
    edge=np.minimum.reduce([xx,yy,w-1-xx,h-1-yy]).astype(float)
    return rgba(rgb,255*np.clip(edge/fade,0,1))


list_clear=paper_fill(src,[(58,294,510,650),(106,930,413,58),(103,940,7,36),(518,937,6,43)])
list_clear=wooden_value_clear(list_clear)
detail_clear=paper_fill(src,[(694,228,191,55),(681,246,522,363),(863,605,157,62),(807,670,267,62),
    (1092,766,92,48),(791,910,300,87)])
scene_source=paper_fill(src,[(694,228,191,55)])
frames={}
atlas=np.zeros((1024,2048,4),np.uint8)


def put(name, xy, pixels):
    x,y=xy
    h,w=pixels.shape[:2]
    assert not np.any(atlas[y:y+h,x:x+w,3])
    atlas[y:y+h,x:x+w]=pixels
    frames[name]=[x,y,w,h]


rect_l=[35,139,558,888]
rect_d=[662,139,558,888]
put("list",(2,2),rgba(crop(list_clear,rect_l),frame_alpha(rect_l)))
detail_plate=rgba(crop(detail_clear,rect_d),frame_alpha(rect_d))
# Omit the signed total and its lower rule; move the illustrated footer up one row.
row_start,row_end=824-rect_d[1],893-rect_d[1]
detail_plate=np.concatenate([detail_plate[:row_start],detail_plate[row_end:]])
# The detail design places status on the portrait. Restore only the old baked lettering
# from neighbouring paper, then remove the empty strip beneath the name.
caption=detail_plate[623:674,50:200,:3]
clean=detail_plate[623:674,215:365,:3]
darkest=cv2.erode(caption[:,:,0],np.ones((5,5),np.uint8))
weight=np.clip((233-darkest.astype(float))/20,0,1)[:,:,None]
caption[:]=np.floor(caption*(1-weight)+clean*weight+.5).astype(np.uint8)
put("detail",(564,2),np.concatenate([detail_plate[:534],detail_plate[596:]]))
yy,xx=np.indices((45,250))
radius=np.hypot((xx+.5-125)/125,(yy+.5-22.5)/22.5)
contact_alpha=np.interp(radius,[0,.55,1],[.36,.22,0])*255
contact_rgb=np.full((45,250,3),[83,49,22],dtype=np.uint8)
put("contact",(1126,465),rgba(contact_rgb,np.rint(contact_alpha)))
put("orc-scene",(1126,2),faded_layer(crop(scene_source,[684,248,512,360])))
for name,xy,box in [
    ("ready",(1642,145),[103,474,198,42]),
    ("unseen",(1642,191),[364,474,164,42]),
    ("done",(1642,237),[110,935,162,46]),
]:
    rgb=crop(src,box)
    r,g,b=rgb.astype(int).transpose(2,0,1)
    if name=="ready":
        body=(g-b>68)|(g<141)
        rgb=pending_caption(rgb)
    elif name=="unseen":
        body=(r<228)&(r-g<52)
    else:
        body=(r-g<18)&(g-b>42)
    body=cv2.morphologyEx(body.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    put(name,xy,rgba(rgb,contour_alpha(body)))
for name,xy,box in [("divider",(1126,367),[79,748,470,15]),("diamond",(1600,367),[303,602,20,20])]:
    rgb=crop(src,box)
    base=crop(paper,box)
    diff=np.max(base.astype(int)-rgb.astype(int),axis=2)
    put(name,xy,rgba(rgb,np.clip((diff-11)*21,0,255)))
put("bonus-bar",(1126,390),faded_layer(crop(wooden_value_clear(src),[91,228,445,65])))

image=ART_DIR/"skin.png"
Image.fromarray(atlas).save(image,optimize=True)
meta_src=(ART/"equipment-recycle-panel/skin.png.meta").read_text(encoding="utf-8")
parent_meta=ART_DIR.with_suffix(".meta")
if not parent_meta.exists():
    d=json.loads((ART/"equipment-recycle-panel.meta").read_text(encoding="utf-8"))
    d["uuid"]=str(uuid.uuid5(uuid.NAMESPACE_URL,"legend-project/art/bestiary"))
    parent_meta.write_text(json.dumps(d,indent=2)+"\n",encoding="utf-8")
new_id=str(uuid.uuid5(uuid.NAMESPACE_URL,"legend-project/art/bestiary/skin"))
meta=Path(str(image)+".meta")
meta.write_text(meta_src.replace(json.loads(meta_src)["uuid"],new_id),encoding="utf-8")
(OUTPUT/"skin-frames.json").write_text(json.dumps(frames,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
provenance={
    "source":str(INPUT.relative_to(ROOT)).replace("\\","/"),
    "sourceSha256":sha(INPUT),"type":"direct crops from the approved in-conversation image",
    "panelSource":{"list":rect_l,"detail":rect_d},
    "atlasSize":[2048,1024],"atlasFrames":frames,
    "detailDesign":"outputs/bestiary-detail-ink-design-20261203/three-states.png",
    "notes":"The 558 x 757 detail uses the approved paper, waist brush and contact shadow. Detail omits the red dot. The list and detail use the shared action and close controls.",
    "runtime":str(image.relative_to(PROJECT)).replace("\\","/"),"sha256":sha(image),
}
(SOURCE/"skin-source.json").write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(image,sha(image))

import json
import math
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parent
OUT=ROOT.parents[3]/"outputs"/ROOT.name
def angle(raw):
    image=raw.convert("RGBA")
    image=image.crop(image.getchannel("A").point(lambda v:255 if v>100 else 0).getbbox())
    w=480;arr=np.array(image.resize((w,round(w*image.height/image.width))))
    gray=cv2.cvtColor(arr[:,:,:3],cv2.COLOR_RGB2GRAY)
    edges=cv2.Canny(gray,35,92);edges[arr[:,:,3]<146]=0
    edges[:round(arr.shape[0]*.67),:]=0;edges[:,:round(w*.37)]=0
    lines=cv2.HoughLinesP(edges,1,np.pi/360,35,minLineLength=w*.19,maxLineGap=8)
    segments=[]
    for x1,y1,x2,y2 in lines.reshape(-1,4):
        degrees=math.degrees(math.atan2(y2-y1,x2-x1))
        if -40<degrees<-12:segments.append((math.hypot(y2-y1,x2-x1),degrees))
    assert segments
    return round(float(np.median([a for _,a in sorted(segments,reverse=True)[:8]])),1)

reference=angle(Image.open(ROOT/"references/merchant-mask.png"))
packed=angle(Image.open(ROOT/"textures/weapon-seller-npc.png"))
forge=json.loads((OUT/"building-axes.json").read_text())["subject-smith-building"]
data=dict(referenceRackDegrees=reference,gameRackDegrees=packed,forgePaintedWidth=forge["paintedWidth"],
          forgePaintedHeight=forge["paintedHeight"],referenceForgeApproxWidth=462,referenceForgeApproxHeight=409)
assert abs(packed-reference)<4
print(data)
(OUT/"proportions-and-angle.json").write_text(json.dumps(data,indent=2),encoding="utf8")

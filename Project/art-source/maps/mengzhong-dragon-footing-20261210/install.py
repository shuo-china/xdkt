"""Register the approved head and hilt to the supported sculpture, with a grounded contact shadow."""
from pathlib import Path
import hashlib
import json
import cv2
import numpy as np
from PIL import Image

art = Path(__file__).resolve().parent
resources = art.parents[2] / 'assets/resources'
world_path = resources / 'data/maps/mengzhong.json'
world = json.loads(world_path.read_text('utf8'))
entry = world['scene']['assets']['mengzhong-level-ranking-statue']
sprite = resources / (entry['texture']+'.png')
raw = np.asarray(Image.open(art/'stone-plinth-study.png').convert('RGB'),dtype=np.float32)
h,w=raw.shape[:2]
y,x=np.indices((h,w),dtype=np.float32)
# Recover antialiased coverage against magenta using the nearest solid foreground.
spill = np.minimum(raw[:,:,0],raw[:,:,2])-raw[:,:,1]
solid=cv2.erode(np.uint8(spill < -8),np.ones((3,3),np.uint8)).astype(bool)
_,labels=cv2.distanceTransformWithLabels(np.uint8(~solid),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
swatch=np.zeros((labels.max()+1,3),dtype=np.float32)
swatch[labels[solid]]=raw[solid]
edge=swatch[labels]
key=np.median(raw[:5].reshape(-1,3),axis=0)
direction=edge-key
a=np.clip(np.sum((raw-key)*direction,axis=2)/np.maximum(1,np.sum(direction**2,axis=2)),0,1)
a[spill>185]=0
a[solid]=1
rgb=np.where(solid[:,:,None],raw,edge)
# Match the cap to the paving from the town screenshot. Keep side and toe shading.
scene=np.array(Image.open(art.parent/'mengzhong-dragon-paving-20261210/plaza-reference.png').convert('RGB'))
pavers=np.median(scene[286:294,126:138].reshape(-1,3),axis=0)
cap=np.median(rgb[946:956,816:841].reshape(-1,3),axis=0)
material=np.zeros((h,w),np.uint8)
boundary=[(156,1139),(153,1094),(177,1047),(187,1009),(178,995),(195,960),
          (230,920),(239,934),(258,946),(307,960),(355,965),(456,967),
          (548,958),(600,946),(609,911),(623,893),(636,886),(634,913),
          (728,913),(730,884),(754,885),(772,907),(880,905),(946,978),(956,1149)]
cv2.fillPoly(material,[np.array(boundary,np.int32)],255)
amount=cv2.GaussianBlur(material.astype(np.float32)/255,(0,0),2)[:,:,None]
rgb=rgb+amount*(pavers-cap)[None,None,:]*.85
# Use the original approved pixels above the new load-bearing coil.
former=np.zeros((h,w,4),np.uint8)
former[94:1102,162:980]=np.asarray(Image.open(art.parent/'mengzhong-dragon-paving-20261210/before.png').convert('RGBA'))
mix=np.clip((y-534)/52,0,1)
old_a=former[:,:,3].astype(np.float32)/255
premultiplied=rgb*(a*mix)[:,:,None]+former[:,:,:3]*(old_a*(1-mix))[:,:,None]
a=a*mix+old_a*(1-mix)
# The underside touches the mortar along its entire length. Extend the light cast a little to the right.
base=a*np.clip((y-1088)/45,0,1)
def offset_blur(mask, sigma, dx, dy):
    soft=cv2.GaussianBlur(mask,(0,0),sigma)
    return cv2.warpAffine(soft,np.float32([[1,0,dx],[0,1,dy]]),(w,h))
contact=offset_blur(base,3.8,1,4)*.46
cast=offset_blur(base,12,13,5)*.29
shadow=1-(1-contact)*(1-cast)
shadow_color=np.array([64,57,46],np.float32)
coverage=a+(1-a)*shadow
color=(premultiplied+shadow_color*((1-a)*shadow)[:,:,None])/np.maximum(.001,coverage[:,:,None])
rgba=np.uint8(np.clip(np.rint(np.dstack((color,coverage*255))),0,255))
rgba[rgba[:,:,3]==0]=0
# The reference rectangle includes the shadow. Keep a single uniform scale in the game frame.
img=Image.fromarray(rgba).crop((131,78,1011,1162)).resize((entry['width'],entry['height']),Image.Resampling.LANCZOS)
img.save(sprite)
entry['sha256']=hashlib.sha256(sprite.read_bytes()).hexdigest()
world_path.write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('Sprite SHA-256', entry['sha256'])

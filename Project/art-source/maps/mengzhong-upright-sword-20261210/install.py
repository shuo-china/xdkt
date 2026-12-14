"""Register the upright sword to its socket, then project its shadow onto the town ground layer."""
import hashlib
import json
from pathlib import Path
import uuid
import cv2
import numpy as np
from PIL import Image

source = Path(__file__).resolve().parent
resources = source.parents[2] / 'assets/resources'
map_file = resources / 'data/maps/mengzhong.json'
world = json.loads(map_file.read_text('utf8'))
scene = world['scene']
statue_id = 'mengzhong-level-ranking-statue'
asset = scene['assets'][statue_id]
prop = next(p for p in scene['props'] if p['assetId'] == statue_id)
runtime = resources / (asset['texture'] + '.png')
raw = np.asarray(Image.open(source/'upright-study.png').convert('RGB'),dtype=np.float32)
h,w = raw.shape[:2]
y,x = np.indices((h,w),dtype=np.float32)
spill = np.minimum(raw[:,:,0],raw[:,:,2])-raw[:,:,1]
solid=cv2.erode(np.uint8(spill < -8),np.ones((3,3),np.uint8)).astype(bool)
_,labels=cv2.distanceTransformWithLabels(np.uint8(~solid),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
palette=np.zeros((labels.max()+1,3),dtype=np.float32)
palette[labels[solid]]=raw[solid]
edge=palette[labels]
key=np.median(raw[:5].reshape(-1,3),axis=0)
direction=edge-key
alpha=np.clip(np.sum((raw-key)*direction,axis=2)/np.maximum(1,np.sum(direction**2,axis=2)),0,1)
alpha[spill>185]=0
alpha[solid]=1
rgb=np.where(solid[:,:,None],raw,edge)

# Bring the pommel/guard centre to the blade's centre in the mouth of the socket.
def smooth(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
read_x=x+11*smooth((x-545)/75)*(1-smooth((y-400)/130))
rgb=cv2.remap(rgb,read_x,y,cv2.INTER_LINEAR)
alpha=cv2.remap(alpha,read_x,y,cv2.INTER_LINEAR)

# Keep the approved dragon's head and foreclaw outside the edited sword area.
approved=np.zeros((h,w,4),np.uint8)
approved[94:1102,162:980]=np.asarray(Image.open(source.parent/'mengzhong-dragon-paving-20261210/before.png').convert('RGBA'))
original=(1-smooth((x-545)/30))*(1-smooth((y-510)/40))
old_a=approved[:,:,3].astype(np.float32)/255
coverage=alpha*(1-original)+old_a*original
rgb=(rgb*(alpha*(1-original))[:,:,None]+approved[:,:,:3]*(old_a*original)[:,:,None])/np.maximum(.001,coverage[:,:,None])
alpha=coverage

# Match the masonry to the approved footing and deepen the two contacts on its top.
floor=np.asarray(Image.open(source.parent/'mengzhong-dragon-paving-20261210/plaza-reference.png').convert('RGB'))
paving=np.median(floor[286:294,126:138].reshape(-1,3),axis=0)
cap=np.median(rgb[946:956,816:841].reshape(-1,3),axis=0)
material=np.zeros((h,w),np.uint8)
boundary=[(143,1150),(155,1092),(179,1046),(186,1009),(179,990),(189,961),
          (230,918),(244,939),(284,955),(345,964),(430,968),(528,960),
          (599,946),(614,913),(624,896),(639,891),(639,914),(755,914),
          (755,885),(773,889),(787,906),(881,905),(956,969),(960,1150)]
cv2.fillPoly(material,[np.array(boundary,np.int32)],255)
stone=cv2.GaussianBlur(material.astype(np.float32)/255,(0,0),2)
rgb+=stone[:,:,None]*(paving-cap)[None,None,:]*.85
tail_contact=.20*np.exp(-((x-421)/176)**4-((y-966)/9)**2)
socket_contact=.17*np.exp(-((x-717)/83)**4-((y-960)/7)**2)
rgb*=1-(stone*(tail_contact+socket_contact))[:,:,None]
rgba=np.uint8(np.clip(np.rint(np.dstack((rgb,alpha*255))),0,255))
rgba[rgba[:,:,3]==0]=0
frame=(131,78,1011,1162)
Image.fromarray(rgba).crop(frame).resize((asset['width'],asset['height']),Image.Resampling.LANCZOS).save(runtime)
asset['sha256']=hashlib.sha256(runtime.read_bytes()).hexdigest()

# The ground shadow uses the actual silhouette. Projection flattens height onto the plaza.
def warp(mask, matrix, sigma):
    mapped=cv2.warpAffine(mask.astype(np.float32),np.array(matrix,np.float32),(w,h))
    return cv2.GaussianBlur(mapped,(0,0),sigma)
bottom=1142
upper=alpha*(y<910)
tall_shadow=warp(upper,[[.88,-.49,.12*690+.49*933],[0,.13,1048-.13*933]],9.5)
base_shadow=warp(alpha*(y>=900),[[1,-.36,.36*bottom+8],[0,.66,.34*bottom-3]],5)
contact=warp(alpha*smooth((y-1090)/43),[[1,0,2],[0,1,5]],4.5)
dark=1-(1-.32*tall_shadow)*(1-.30*base_shadow)*(1-.52*contact)
shadow=np.empty((h,w,4),np.uint8)
shadow[:,:,:3]=(65,56,45)
shadow[:,:,3]=np.rint(255*dark).astype(np.uint8)
im=Image.fromarray(shadow)
left,top,right,bottom=im.getchannel('A').getbbox()
size=(round((right-left)*.50),round((bottom-top)*.50))
shadow_path=runtime.with_name('ranking-ground-shadow.png')
im.crop((left,top,right,bottom)).resize(size,Image.Resampling.LANCZOS).save(shadow_path)
def image_meta():
    template=Path(str(runtime)+'.meta')
    meta=json.loads(template.read_text('utf8'))
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'game/mengzhong/ranking-ground-shadow'))
    meta=json.loads(json.dumps(meta).replace(meta['uuid'],uid))
    for part in meta['subMetas'].values():
        part['displayName']=shadow_path.stem
    data=meta['subMetas']['f9941']['userData']
    data.update(width=size[0],rawWidth=size[0],height=size[1],rawHeight=size[1])
    data.pop('vertices',None)
    Path(str(shadow_path)+'.meta').write_text(json.dumps(meta,indent=2),encoding='utf8')
image_meta()
shadow_id='mengzhong-level-ranking-ground-shadow'
scene['assets'][shadow_id]=dict(texture=shadow_path.relative_to(resources).with_suffix('').as_posix(),width=size[0],height=size[1],sha256=hashlib.sha256(shadow_path.read_bytes()).hexdigest())
dx=prop['width']/(frame[2]-frame[0])
dy=prop['height']/(frame[3]-frame[1])
placed=dict(assetId=shadow_id,x=prop['x']+((left+right)/2-(frame[0]+frame[2])/2)*dx,
            y=prop['y']+(bottom-frame[3])*dy,width=(right-left)*dx,height=(bottom-top)*dy,
            scale=dx*2,pivot=[.5,1],depth=prop['depth'],role='ground-detail',rotation=0,flipX=False,layer='rear')
scene['props']=[p for p in scene['props'] if p['assetId']!=shadow_id]+[placed]
map_file.write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('statue',asset['sha256'],'shadow',size,placed)

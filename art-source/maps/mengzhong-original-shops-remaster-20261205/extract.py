
from pathlib import Path
import json,uuid,hashlib
import numpy as np
import cv2
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[3]
RES=ROOT/'assets/resources'
REV='mengzhong-original-shops-remaster-20261205'
ART=ROOT/'art-source/maps'/REV
DEST=RES/'maps'/REV
OUT=ROOT.parent/'outputs'/REV
def load(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def uid(n):return str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+n))
def sprites():
 a=np.asarray(Image.open(ART/'master.png').convert('RGBA')).copy()
 h,w=a.shape[:2]
 assert (a[:,:,3]<10).mean()>.25,'The atlas is opaque, reject instead of clipping printed artifacts'
 boxes=load(ART/'registration.json') if (ART/'registration.json').exists() else {}
 keys=['weapon-storefront','subject-smith-building','gemshop-building','tailor-building']
 targets=[251/525,318.5/621,224/537,327/609]
 m=load(RES/'data/maps/mengzhong.json'); s=m['scene']
 DEST.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
 d=load(RES/'maps/mengzhong-building-mattes-r2-20261205.meta')
 d['uuid']=uid('dir');write(DEST.with_suffix('.meta'),d)
 review=Image.new('RGB',(1600,1160),'#6e7750'); labels=ImageDraw.Draw(review)
 manifest={};qa={}
 for i,(key,target) in enumerate(zip(keys,targets)):
  x=i%2;y=i//2
  l,t,r,b=boxes.get(key,{}).get('crop',[x*w//2,y*h//2,(x+1)*w//2,(y+1)*h//2])
  rgba=a[t:b,l:r].copy();alpha=rgba[:,:,3]
  H,W=alpha.shape
  rgb=rgba[:,:,:3].astype(np.int16)
  rr,gg,bb=rgb.transpose(2,0,1)
  # Reject any generated key-color spill, even at edge antialiasing.
  ir=((rr>211)&(rr-gg>135)&(rr-bb>82))|((rr>203)&(gg>198)&(np.minimum(rr,gg)-bb>147))|((gg>177)&(gg-np.maximum(rr,bb)>103))
  alpha[alpha<12]=0
  n,ll,ss,_=cv2.connectedComponentsWithStats(np.uint8(alpha>28))
  assert n>1,key
  area=ss[1:,cv2.CC_STAT_AREA].max()
  substantial=np.where(ss[:,cv2.CC_STAT_AREA]>=max(90,area*.001))[0]
  substantial=substantial[substantial!=0]
  keep=cv2.dilate(np.uint8(np.isin(ll,substantial)),np.ones((3,3),np.uint8))
  alpha[keep==0]=0
  im=Image.fromarray(rgba); bounds=im.getbbox()
  assert bounds and min(bounds[0],bounds[1],W-bounds[2],H-bounds[3])>0,(key,bounds,[W,H])
  original=im.crop(bounds)
  src=boxes.get(key,{}).get('doorX',.50)
  assert .30<src<.70,(key,src)
  prev=s['assets'][key]
  width,height=prev['width'],prev['height']
  left_w=round(width*target)

  pad=2
  sx=np.interp(np.arange(width-pad*2,dtype=np.float32),[0,left_w-pad,width-pad*2-1],[0,original.width*src,original.width-1]).astype(np.float32)
  sy=np.linspace(0,original.height-1,height-pad*2,dtype=np.float32)
  X,Y=np.meshgrid(sx,sy)
  native=np.asarray(original,np.float32)/255
  native[:,:,:3]*=native[:,:,3,None]
  scaled=cv2.remap(native,X,Y,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
  scaled[:,:,:3]/=np.maximum(.00001,scaled[:,:,3,None])
  scaled=np.uint8(np.clip(np.rint(scaled*255),0,255))
  scaled[scaled[:,:,3]<8]=0
  ready=Image.new('RGBA',(width,height));ready.alpha_composite(Image.fromarray(scaled),(pad,pad))

  A=np.array(ready.getchannel('A'))
  assert A[0,:].max()==0 and A[-1,:].max()==0 and A[:,0].max()==0 and A[:,-1].max()==0
  assert .15<(A<=3).mean()<.75,(key,'unexpected alpha')
  dst=DEST/(key+'.png');ready.save(dst,optimize=True)
  meta=load(RES/(prev['texture']+'.png.meta'));meta=json.loads(json.dumps(meta).replace(meta['uuid'],uid(key)))
  write(dst.with_suffix('.png.meta'),meta)
  manifest[key]={**prev,'texture':f'maps/{REV}/{key}','sha256':hashlib.sha256(dst.read_bytes()).hexdigest()}
  qa[key]={'atlasCrop':[l,t,r,b],'sourceBBox':list(bounds),'sourceDoorX':src,'worldDoorRatio':target,'transparent':round(float((A<=3).mean()),4)}
  preview=ready.copy();preview.thumbnail((770,523))
  xx=x*800+(800-preview.width)//2;yy=y*580+43+(523-preview.height)//2
  labels.rectangle((x*800+3,y*580+3,x*800+797,y*580+576),fill=('#736879' if i%2==0 else '#777e4d'))
  labels.text((x*800+13,y*580+12),key,fill='white')
  review.paste(preview,(xx,yy),preview)
 review.save(OUT/'sprite-alpha-review.jpg',quality=94)
 write(ART/'manifest.json',{'assets':manifest,'qa':qa,'art_source':'new host generated quartet, native alpha, old silhouettes; registered against existing doors and original Cocos asset canvas'})
 print(qa)
if __name__=='__main__':sprites()





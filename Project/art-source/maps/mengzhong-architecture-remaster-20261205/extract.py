from pathlib import Path
import json, uuid, hashlib
import numpy as np, cv2
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[3]
RES=ROOT/'assets/resources'
REV='mengzhong-architecture-remaster-20261205'
ART=ROOT/'art-source/maps'/REV
DEST=RES/'maps'/REV
OUT=ROOT.parent/'outputs'/REV
def load(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,d): p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def uid(n): return str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+n))
S=load(ART/'source-baseline.json')['scene']
M=load(ART/'registration.json')
DEST.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
d=load(RES/'maps/mengzhong-original-shops-remaster-20261205.meta');d['uuid']=uid('dir');write(DEST.with_suffix('.meta'),d)
review=Image.new('RGB',(1590,1330),'#7c805b');labels=ImageDraw.Draw(review)
shots={x:np.asarray(Image.open(ART/(x+'.png')).convert('RGBA')) for x in ('homes','inn','fort')}
for k,a in shots.items(): assert (a[:,:,3]<10).mean()>.24,('Background not transparent',k)
assets={}; qa={}
for i,(k,cfg) in enumerate(M.items()):
 a=shots[cfg['sheet']];l,t,r,b=cfg['crop'];rgba=a[t:b,l:r].copy();alpha=rgba[:,:,3];H,W=alpha.shape
 # Native PNG alpha sometimes includes the model's diffuse studio backdrop as
 # translucent edge pixels. Remap that extraction matte, not the illustration.
 # Keep antialiasing, and borrow RGB from the nearest real foreground inside
 # the fringe instead of introducing backdrop color against the town floor.
 cutoff=74 if cfg['sheet']=='homes' else 27
 raw=alpha.copy()
 grey=(raw>0)&(raw<207)
 seeds=np.uint8(raw<225)
 _,near=cv2.distanceTransformWithLabels(seeds,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
 if np.any(grey):
   cols=np.zeros((int(near.max())+1,3),np.float32)
   cols[near[seeds==0]]=rgba[:,:,:3][seeds==0]
   p=np.clip((207-raw[grey].astype(np.float32))/125,0,1)[:,None]
   rgba[:,:,:3][grey]=np.uint8(np.rint(rgba[:,:,:3][grey]*(1-p)+cols[near[grey]]*p))
 alpha[:]=np.uint8(np.clip(np.rint((raw.astype(np.float32)-cutoff)*255/(249-cutoff)),0,255))
 n,ll,ss,_=cv2.connectedComponentsWithStats(np.uint8(alpha>35));assert n>1,k
 major=ss[1:,cv2.CC_STAT_AREA].max()
 substantial=np.where(ss[:,cv2.CC_STAT_AREA]>=max(60,major*.0008))[0]
 contribution=cv2.dilate(np.uint8(np.isin(ll,substantial[substantial!=0])),np.ones((5,5),np.uint8))
 alpha[contribution==0]=0
 im=Image.fromarray(rgba);bounds=im.getbbox()
 assert bounds and min(bounds[0],bounds[1],W-bounds[2],H-bounds[3])>0,(k,bounds,[W,H])
 source=im.crop(bounds)
 if cfg.get('flip'): source=source.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 old=S['assets'][k];w,h=old['width'],old['height'];pad=2
 def coordinate(t, n, src):
   a,b=cfg.get(t,[.5,.5])
   return np.interp(np.arange(n-pad*2,dtype=np.float32),[0,(n-1)*b-pad,n-pad*2-1],[0,(src-1)*a,src-1]).astype(np.float32)
 X,Y=np.meshgrid(coordinate('x',w,source.width),coordinate('y',h,source.height))
 rgb=np.asarray(source,np.float32)/255;rgb[:,:,:3]*=rgb[:,:,3,None]
 p=cv2.remap(rgb,X,Y,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
 p[:,:,:3]/=np.maximum(.00001,p[:,:,3,None]);p=np.uint8(np.clip(np.rint(p*255),0,255));p[p[:,:,3]<8]=0
 ready=Image.new('RGBA',(w,h));ready.paste(Image.fromarray(p),(pad,pad))
 A=np.array(ready.getchannel('A'))
 assert all(edge.max()==0 for edge in (A[0,:],A[-1,:],A[:,0],A[:,-1])),k
 assert .10<(A<=3).mean()<.75,(k,'unexpected alpha')
 if k=='court-home-gate': assert A[int(h*.78),int(w*.5)]==0,'Courtyard gate opening must be transparent'
 dst=DEST/(k+'.png');ready.save(dst,optimize=True)
 meta=load(RES/(old['texture']+'.png.meta'));meta=json.loads(json.dumps(meta).replace(meta['uuid'],uid(k)));write(dst.with_suffix('.png.meta'),meta)
 assets[k]={**old,'texture':f'maps/{REV}/{k}','sha256':hashlib.sha256(dst.read_bytes()).hexdigest()}
 qa[k]={'bounds':list(bounds),'sheetCrop':cfg['crop'],'alphaZeroRatio':round(float((A<=3).mean()),4)}
 x,y=i%3*530,i//3*332;ready.thumbnail((505,283))
 labels.rectangle((x+3,y+3,x+527,y+329),fill=('#8e795e','#827154','#727852')[i%3])
 review.paste(ready,(x+(530-ready.width)//2,y+14+(282-ready.height)//2),ready)
 labels.text((x+10,y+310),k,fill='white')
review.save(OUT/'alpha-review.jpg',quality=95)
write(ART/'manifest.json',{'art_source':'host image generation; three native-alpha masters','assets':assets,'qa':qa})
print(qa)




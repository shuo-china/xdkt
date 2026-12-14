import hashlib,json,uuid,sys
from pathlib import Path
import numpy as np, cv2
from PIL import Image,ImageDraw
ROOT=Path.cwd(); RES=ROOT/'assets/resources'
REV='mengzhong-regenerated-storefronts-20261205'
OUT=RES/'maps'/REV; AUD=ROOT/'art-source/maps'/REV
OUT.mkdir(exist_ok=True);AUD.mkdir(exist_ok=True)
MAP=json.loads((RES/'data/maps/mengzhong.json').read_text(encoding='utf-8-sig'))['scene']
def wr(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def key_uuid(k):return str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+k))
def meta_template(src, k, w,h):
 old=json.loads(src.with_suffix('.png.meta').read_text(encoding='utf-8-sig'))
 d=json.loads(json.dumps(old).replace(old['uuid'],key_uuid(k)))
 ud=d['subMetas']['f9941']['userData'];ud.update(width=w,height=h,rawWidth=w,rawHeight=h)
 vv=ud['vertices']
 vv['rawPosition']=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0]
 vv['uv']=[0,h,w,h,0,0,w,0]
 if 'minPos' in vv:vv['minPos']=[-w/2,-h/2,0]
 if 'maxPos' in vv:vv['maxPos']=[w/2,h/2,0]
 return d
SRC=AUD/'storefront-master.png'
S=Image.open(SRC).convert('RGBA');W,H=S.size
p=np.array(S);a=p[:,:,3]
if np.mean(a<12)<.10:
    # Preserve real structural holes and subtract the plate-specified magenta matte.
    r,g,b=np.moveaxis(p[:,:,:3].astype(np.float32),-1,0)
    delta=np.minimum(r,b)-g
    core=(delta>92)&(r+g>170)&(b+g>167)&(np.abs(r-b)<66)&(g<115)
    if np.mean(core)<.13: raise ValueError('source has neither real alpha nor usable solid key')
    border=cv2.dilate(np.uint8(core),np.ones((5,5),np.uint8)).astype(bool)
    key=np.where(border,np.clip((delta-13)/72,0,1)*np.clip((93-np.abs(r-b))/30,0,1),0)
    aa=1-key
    rgba=p.copy();rgba[:,:,3]=np.uint8(aa*255)
    fg=aa>0.15
    for j,bg in [(0,255.),(1,0.),(2,255.)]:
        rgba[:,:,j]=np.uint8(np.where(fg,np.clip((p[:,:,j].astype(np.float32)-(1-aa)*bg)/np.maximum(.1,aa),0,255),0))
        # A tightly localized fern matte uses the source leaf hue, not the wood
    # palette. This removes residual fuchsia from tiny anti-aliased inter-leaf gaps.
    yy,xx=np.mgrid[:H,:W]
    fern=(xx>=24)&(xx<=232)&(yy>=781)&(yy<=909)
    suspect=fern&((r-g)>8)&((b-g)>5)&((r+b)>117)
    leaf=fern&((g-b)>29)&((r-b)>13)&~core
    _,idx=cv2.distanceTransformWithLabels(np.uint8(~leaf),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    y0,x0=np.where(leaf)
    leafidx=idx[y0,x0]; pflat=np.full((int(idx.max())+1,3),0.,np.float32)
    pflat[leafidx]=p[y0,x0,:3]
    native=pflat[idx]
    u1=g/np.maximum(38,native[:,:,1]);u2=(255-b)/np.maximum(55,255-native[:,:,2])
    fernalpha=np.clip(np.minimum(u1,u2),0,1)
    fernalpha=np.clip((fernalpha-.12)/.88,0,1)
    for c in range(3):rgba[:,:,c]=np.where(suspect,np.uint8(native[:,:,c]),rgba[:,:,c])
    rgba[:,:,3]=np.where(suspect,np.minimum(rgba[:,:,3],np.uint8(fernalpha*255)),rgba[:,:,3])
    rgba[:,:,:3][rgba[:,:,3]==0]=0
    S=Image.fromarray(rgba)
    p=np.array(S);a=p[:,:,3]
    print('chroma candidate',float(np.mean(core)),'transparent',float(np.mean(a<12)))
keys=['weapon-storefront','subject-smith-building','gemshop-building','tailor-building']
rects=json.loads((AUD/'crop-rects.json').read_text()) if (AUD/'crop-rects.json').exists() else [[0,0,W//2,H//2],[W//2,0,W,H//2],[0,H//2,W//2,H],[W//2,H//2,W,H]]
m={}
props={q['assetId']:q for q in MAP['props'] if q['assetId'] in keys}
pre=''
for k,box in zip(keys,rects):
 im=S.crop(tuple(box));r=np.array(im);al=r[:,:,3]
 height,width=al.shape
 n,labels,st,_=cv2.connectedComponentsWithStats(np.uint8(al>32),connectivity=8)
 biggest=int(np.max(st[1:,cv2.CC_STAT_AREA]))
 keep=np.flatnonzero((st[:,cv2.CC_STAT_AREA]>=max(biggest*.002,100))&(np.arange(n)!=0))
 heart=np.uint8(np.isin(labels,keep));heart=cv2.dilate(heart,np.ones((5,5),np.uint8))
 al*=heart
 im=Image.fromarray(r)
 bounds=im.getbbox()
 im=im.crop((max(0,bounds[0]-2),max(0,bounds[1]-2),min(width,bounds[2]+2),min(height,bounds[3]+2)))
 dst=OUT/(k+'.png');im.save(dst,optimize=True)
 src=RES/(MAP['assets'][k]['texture']+'.png')
 w,h=im.size
 wr(dst.with_suffix('.png.meta'),meta_template(src,k,w,h))
 m[k]={**MAP['assets'][k],'texture':f'maps/{REV}/{k}','width':w,'height':h,'sha256':hashlib.sha256(dst.read_bytes()).hexdigest()}
 print(k,'size',w,h,'shape',round(w/h,2),'old props shape',round(props[k]['width']/props[k]['height'],2),'source crop',box,'alpha bbox',bounds, 'edge-touch',bool(min(bounds[0],bounds[1],width-bounds[2],height-bounds[3])<=0))
D=json.loads((RES/'maps/mengzhong-courtyard-joins-20261205.meta').read_text(encoding='utf-8-sig'));D['uuid']=key_uuid('folder')
wr(OUT.parent/(OUT.name+'.meta'),D)
wr(AUD/'manifest.json',{'assets':m,'propPatches':{},'art_source':'new host ImageGen transparent 4-sprite atlas'})
# Show four individual alphas over alternately contrasting backgrounds,
# including thin supports and each negative-space section in the preview.
board=Image.new('RGB',(1440,1000),'#5a6572')
d=ImageDraw.Draw(board)
for i,k in enumerate(keys):
 x=i%2*720;y=i//2*500
 d.rectangle((x+1,y+1,x+719,y+499),fill='#625f75' if i%2==0 else '#677a48')
 im=Image.open(OUT/(k+'.png')).convert('RGBA');im.thumbnail((695,463))
 board.paste(im,(x+(720-im.width)//2,y+28),im)
 d.text((x+12,y+9),k,fill='white')
board.save(AUD/'four-storefronts-alpha-review.jpg',quality=96)




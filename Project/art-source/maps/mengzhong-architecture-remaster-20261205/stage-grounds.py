from pathlib import Path
import json, uuid, hashlib
import numpy as np, cv2
from PIL import Image,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[3]
rev='mengzhong-architecture-remaster-20261205'
D=R/'art-source/maps'/rev;res=R/'assets/resources';out=res/'maps'/rev
m=json.loads((D/'source-baseline.json').read_text(encoding='utf-8-sig'))
a=m['scene']['assets'];p={v['assetId']:v for v in m['scene']['props']}
M=json.loads((D/'manifest.json').read_text(encoding='utf-8-sig'))
def j(path,d):path.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def old(k):return Image.open(res/(a[k]['texture']+'.png')).convert('RGBA')
def record(k,im):
 target=out/(k+'.png')
 im.save(target,optimize=True)
 meta=json.loads((res/(a[k]['texture']+'.png.meta')).read_text(encoding='utf-8-sig'))
 fresh=str(uuid.uuid5(uuid.NAMESPACE_URL,rev+'/'+k));meta=json.loads(json.dumps(meta).replace(meta['uuid'],fresh))
 j(target.with_suffix('.png.meta'),meta)
 M['assets'][k]={**a[k],'texture':f'maps/{rev}/{k}','sha256':hashlib.sha256(target.read_bytes()).hexdigest()}
def keep(im,src,polys):
 mask=Image.new('L',src.size);d=ImageDraw.Draw(mask)
 for poly in polys:d.polygon(poly,fill=255)
 cut=src.copy();cut.putalpha(Image.fromarray(np.uint8(np.array(src.getchannel('A'),np.float32)*np.array(mask.filter(ImageFilter.GaussianBlur(.45)),np.float32)/255)))
 im.alpha_composite(cut)
G=Image.open(D/'grounds.png').convert('RGBA')
k='court-inn-plate';prior=old(k);inn=Image.new('RGBA',prior.size)
blank=G.crop((26,142,863,757)).resize((519,206),Image.Resampling.LANCZOS)
blank.putalpha(255);inn.alpha_composite(blank,(2,182))
keep(inn,prior,[[(0,143),(15,143),(15,382),(523,382),(523,400),(229,400),(229,417),(148,417),(148,400),(0,400)],[(505,211),(523,211),(523,389),(505,389)]])
record(k,inn)
k='court-home-plate';prior=old(k);home=Image.new('RGBA',prior.size)
lane=G.crop((1185,169,1471,755)).resize((123,181),Image.Resampling.LANCZOS)
b=np.asarray(lane).copy(); h,w=b.shape[:2]
yy,xx=np.mgrid[0:h,0:w]
alpha=np.minimum.reduce([xx/23,(w-1-xx)/23,yy/17,(h-1-yy)/17,np.ones_like(xx,dtype=np.float32)])
warm=b[:,:,0].astype(np.float32)-b[:,:,1]; alpha*=np.clip((warm-1)/22,0,1)
b[:,:,3]=np.uint8(np.clip(alpha,0,1)*b[:,:,3]);home.alpha_composite(Image.fromarray(b),(258,206))
keep(home,prior,[
 [(22,148),(77,148),(77,169),(38,169),(38,318),(21,337)],
 [(498,151),(555,149),(559,334),(542,326),(542,171),(498,170)],
 [(291,388),(340,388),(340,422),(291,422)]
])
shrub=old('field-shrub').resize((69,51),Image.Resampling.LANCZOS)
home.alpha_composite(shrub,(147,363))
home.alpha_composite(shrub.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(426,365))
record(k,home)
for direction in ('north','south'):
 k=direction+'-gate';im=Image.open(out/(k+'.png')).convert('RGBA')
 v=p[k];w,h=im.size
 X=v['x']+((np.arange(w)+.5)/w-.5)*v['width'];Y=v['y']+((np.arange(h)+.5)/h-1)*v['height']
 patch=Image.new('RGBA',(w,h))
 for side in ('west','east'):
  wk=direction+'-wall-'+side;wv=p[wk];wa=np.array(old(wk))
  # Crop existing neighboring wall courses into a short backing connector at
  # the entrance instead of bending the new gate lodge or moving the wall.
  extend=110 if side=='west' else -106
  ix=(X-extend-wv['x'])/wv['width']*wa.shape[1]+wa.shape[1]/2
  iy=(Y-wv['y'])/wv['height']*wa.shape[0]+wa.shape[0]
  aX,aY=np.meshgrid(ix.astype(np.float32),iy.astype(np.float32))
  cut=cv2.remap(wa,aX,aY,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
  u=np.arange(w)/w
  fade=np.clip((.34-u)/.06,0,1) if side=='west' else np.clip((u-.66)/.06,0,1)
  cut[:,:,3]=np.uint8(cut[:,:,3]*fade[None,:])
  patch.alpha_composite(Image.fromarray(cut))
 patch.alpha_composite(im);record(k,patch)
j(D/'manifest.json',M)
print('Clean base layers and straight masonry gate connectors prepared.')


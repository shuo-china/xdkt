from pathlib import Path
import json, uuid, hashlib
import numpy as np, cv2
from PIL import Image,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[3]
rev='mengzhong-shop-camera-town-20261205'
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
print('Preserved straight masonry gate connectors.')



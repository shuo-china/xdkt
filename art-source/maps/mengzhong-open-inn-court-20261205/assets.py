from pathlib import Path
import hashlib,uuid,json
from PIL import Image,ImageDraw
import numpy as np
rev='mengzhong-open-inn-court-20261205'
root=Path(__file__).resolve().parents[3]; res=root/'assets/resources'
a=root/'art-source/maps'/rev; out=res/'maps'/rev;out.mkdir(parents=True,exist_ok=True)
def load(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def uid(s):return str(uuid.uuid5(uuid.NAMESPACE_URL,rev+'/'+s))
m=load(a/'baseline.json')
meta=load(res/'maps/mengzhong-shop-camera-town-20261205.meta')
meta['uuid']=uid('dir');write(out.with_suffix('.meta'),meta)
assets={}
def save(k,im):
 p=out/(k+'.png');im.save(p,optimize=True)
 d=load(res/(m['scene']['assets'][k]['texture']+'.png.meta'));d=json.loads(json.dumps(d).replace(d['uuid'],uid(k)))
 for q in d.get('subMetas',{}).values():
  u=q.get('userData',{})
  for dim,val in dict(width=im.width,height=im.height,rawWidth=im.width,rawHeight=im.height).items():
   if dim in u:u[dim]=val
 write(p.with_suffix('.png.meta'),d)
 assets[k]={'texture':f'maps/{rev}/{k}','width':im.width,'height':im.height,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
im=Image.open(a/'inn-master.png').convert('RGBA');ar=np.array(im);ar[ar[:,:,3]<15]=0;im=Image.fromarray(ar);bbox=im.getbbox()
assert bbox and bbox[0]>0 and bbox[1]>0 and bbox[2]<im.width and bbox[3]<im.height
im=im.crop(bbox)
p=Image.new('RGBA',(1030,582));p.alpha_composite(im.resize((1026,578),Image.Resampling.LANCZOS),(2,2));save('court-inn-roofs',p)
sheet=Image.open(root/'art-source/maps/mengzhong-architecture-remaster-20261205/grounds.png').convert('RGBA')
main=sheet.crop((26,144,861,756)).resize((816,530),Image.Resampling.LANCZOS);main.putalpha(255)
large=Image.new('RGBA',(816,612));large.alpha_composite(main,(0,0))
throat=sheet.crop((204,549,442,641)).resize((244,87),Image.Resampling.LANCZOS)
mask=Image.new('L',throat.size);ImageDraw.Draw(mask).polygon([(0,0),(243,0),(243,77),(235,86),(8,86),(0,77)],fill=255)
throat.putalpha(mask);large.alpha_composite(throat,(194,525))
save('court-inn-plate',large)
write(a/'manifest.json',{'assets':assets,'paving':[5216,3640,6032,4170],'approach':[5410,4165,5654,4252]})



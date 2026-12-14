from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,hashlib,uuid
res=Path('assets/resources')
previous='mengzhong-building-mattes-r2-20261205'
rev='mengzhong-building-mattes-r3-20261205'
kind='tailor-building'
folder=res/'maps'/rev
src=res/'maps'/previous/(kind+'.png')
audit=Path('art-source/maps')/rev
folder.mkdir(parents=True,exist_ok=True);audit.mkdir(parents=True,exist_ok=True)
orig=Image.open(src).convert('RGBA')
w,h=orig.size
# This strip is sample dirt from the old concept, not the dark tapered vertical
# timber post or the shelf shoe. Follow the underside of the timber and left shelf edge.
points=[(0,248),(8,248),(9,251),(10,257),(10,275),(9,280),(9,285),(10,287),(17,288),(23,287),(25,289),(25,292),(23,295),(22,301),(19,305),(19,312),(20,317),(21,320),(25,325),(0,331)]
scale=4
mask=Image.new('L',(w*scale,h*scale),0)
ImageDraw.Draw(mask).polygon([(x*scale,y*scale) for x,y in points],fill=255)
cut=np.array(mask.resize((w,h),Image.Resampling.LANCZOS),dtype=np.float32)/255
raw=np.array(orig)
alpha=np.uint8(np.rint(raw[:,:,3].astype(np.float32)*(1-cut)))
# Exterior dust less than 3/255 is invisible; reset only at the hand matte.
alpha=np.where((cut>.15)&(alpha<4),0,alpha).astype(np.uint8)
resu=Image.fromarray(np.dstack([raw[:,:,:3],alpha]))
f=folder/(kind+'.png');resu.save(f,optimize=True)
def get(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+chr(10),encoding='utf-8')
def uid(k):return str(uuid.uuid5(uuid.NAMESPACE_URL,rev+'/'+k))
meta=get(src.with_suffix('.png.meta'))
meta=json.loads(json.dumps(meta).replace(meta['uuid'],uid(kind)));write(f.with_suffix('.png.meta'),meta)
meta=get(folder.parent/(previous+'.meta'));meta['uuid']=uid('folder');write(folder.parent/(rev+'.meta'),meta)
touched=int(np.count_nonzero(alpha!=raw[:,:,3]))
fully=int(np.count_nonzero((alpha==0)&(raw[:,:,3]>180)))
key={'texture':f'maps/{rev}/{kind}','width':w,'height':h,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
out={'assets':{kind:key},'art_source':'existing r2 cutout, tightly scoped left exterior alpha extraction','changedAlpha':touched,'newlyTransparent':fully,'protectedSample':list(resu.getpixel((14,271))),'removedSample':list(resu.getpixel((13,304)))}
write(audit/'manifest.json',out)
panel=Image.new('RGB',(600,405),(99,115,66))
d=ImageDraw.Draw(panel)
for n,im in enumerate((orig,resu)):
 crop=im.crop((0,205,100,332)).resize((300,381),Image.Resampling.NEAREST)
 panel.paste(crop,(300*n,24),crop);d.text((300*n+10,6),['R2 prior','R3 lower-left matte'][n],fill='white')
panel.save(audit/'tailor-lower-left-comparison.png')
print(out)


from pathlib import Path
from PIL import Image
import json, re, math, shutil
root=Path('E:/game'); out=root/'outputs/gongsha-eight-20261116'; scripts=root/'Project/assets/scripts'; asset=root/'Project/assets/resources/art/gongsha-frames.png'
assert __import__('hashlib').sha256(asset.read_bytes()).hexdigest()=='57065a7c3d660c037ccb72d5c2da00c426fa0782178941340a8c26a350bad3b0', 'current attack art changed: stop'
for p in (asset,scripts/'GongshaEffect.ts',scripts/'GongshaRegistration.ts'):
 shutil.copy2(p,out/('before-'+p.name))
raw=(scripts/'GongshaRegistration.ts').read_text(encoding='utf-8'); segments=json.loads(re.search(r'GONGSHA_SEGMENTS = (.*) as const;',raw).group(1))
indices=[0,0,1,2,3,3,4,5]; newseg=[[row[i] for i in indices] for row in segments]
old=Image.open(asset).convert('RGBA'); sheet=Image.open(out/'keyed.png'); w,h=sheet.size
atlas=Image.new('RGBA',(4096,4096))
for f,j in enumerate(indices):
 for direction in range(8): atlas.paste(old.crop((direction*512,j*512,(direction+1)*512,(j+1)*512)),(direction*512,f*512))
 x0=round((f%4)*w/4);x1=round((f%4+1)*w/4);y0=round((f//4)*h/2);y1=round((f//4+1)*h/2)
 p=sheet.crop((x0,y0,x1,y1)); pw,ph=p.size
 ax,ay,bx,by=newseg[2][f]; ax=(128+ax)*2;ay=(128+ay)*2;bx=(128+bx)*2;by=(128+by)*2
 sx,sy=pw*.18,ph*.50; tx,ty=pw*.86,ph*.50; dx,dy=tx-sx,ty-sy;ex,ey=bx-ax,by-ay
 den=dx*dx+dy*dy;a=(ex*dx+ey*dy)/den;b=(ey*dx-ex*dy)/den;det=a*a+b*b;c=ax-a*sx+b*sy;d=ay-b*sx-a*sy
 transform=(a/det,b/det,(-a*c-b*d)/det,-b/det,a/det,(b*c-a*d)/det)
 cell=p.transform((512,512),Image.Transform.AFFINE,transform,Image.Resampling.BICUBIC)
 atlas.paste(cell,(1024,f*512));atlas.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(3072,f*512))
atlas.save(out/'candidate-atlas.png')
(out/'candidate-registration.ts').write_text(re.sub(r'GONGSHA_SEGMENTS = .* as const;', 'GONGSHA_SEGMENTS = '+json.dumps(newseg,separators=(',',':'))+' as const;',raw),encoding='utf-8')

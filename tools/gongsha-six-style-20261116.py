from pathlib import Path
from PIL import Image
import numpy as np, hashlib, json
root=Path('E:/game'); out=root/'outputs/gongsha-six-style-20261116';out.mkdir(parents=True,exist_ok=True)
old=Image.open(root/'outputs/gongsha-eight-20261116/before-gongsha-frames.png').convert('RGBA'); sheet=Image.open(root/'outputs/gongsha-eight-20261116/corrected-keyed.png').convert('RGBA');w,h=sheet.size
atlas=old.copy(); indices=[0,1,3,4,5,7]
for frame,index in enumerate(indices):
 x0=round(index%4*w/4);x1=round((index%4+1)*w/4);y0=round(index//4*h/2);y1=round((index//4+1)*h/2)
 art=sheet.crop((x0,y0,x1,y1)); box=art.getchannel('A').point(lambda a:255 if a>12 else 0).getbbox();assert box;art=art.crop(box)
 original=old.crop((1024,frame*512,1536,(frame+1)*512));bbox=original.getchannel('A').getbbox();assert bbox
 x,y,x2,y2=bbox;art=art.resize((x2-x,y2-y),Image.Resampling.LANCZOS)
 o=np.asarray(original).copy(); p=np.asarray(art).astype(float);base=o[y:y2,x:x2,:3].astype(float)
 weight=(p[:,:,3:4]/255.0);o[y:y2,x:x2,:3]=np.clip(base*(1-weight)+p[:,:,:3]*weight,0,255).astype('uint8')
 result=Image.fromarray(o,'RGBA');atlas.paste(result,(1024,frame*512));atlas.paste(result.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(3072,frame*512))
 assert np.array_equal(np.asarray(result)[:,:,3],np.asarray(original)[:,:,3])
atlas.save(out/'gongsha-six.png')
print('six frames; alpha footprints identical; left mirrors right; unchanged unused direction columns')

from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import distance_transform_edt
import hashlib,shutil
r=Path('E:/game');out=r/'outputs/gongsha-six-topheroes-20261116';current=r/'Project/assets/resources/art/gongsha-frames.png';old=r/'outputs/gongsha-six-style-20261116/gongsha-six.png'
assert hashlib.sha256(current.read_bytes()).digest()==hashlib.sha256(old.read_bytes()).digest(), 'current atlas changed; refusing overwrite'
shutil.copy2(current,out/'before-atlas.png')
source=Image.open(out/'generation/generated.png').convert('RGB');print('source',source.size)
oldim=Image.open(current).convert('RGBA'); atlas=oldim.copy();w,h=source.size
for f in range(6):
 x0=round(f%3*w/3);x1=round((f%3+1)*w/3);y0=round(f//3*h/2);y1=round((f//3+1)*h/2)
 art=source.crop((x0,y0,x1,y1)).resize((512,512),Image.Resampling.LANCZOS); pix=np.asarray(art);mask=pix.max(axis=2)>22;assert mask.any()
 nearest=distance_transform_edt(~mask,return_distances=False,return_indices=True);col=pix[tuple(nearest)]
 oldcell=oldim.crop((1024,f*512,1536,(f+1)*512));a=np.asarray(oldcell).copy(); covered=a[:,:,3]>0;a[covered,:3]=col[covered];cell=Image.fromarray(a,'RGBA')
 atlas.paste(cell,(1024,f*512));atlas.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(3072,f*512))
atlas.save(out/'gongsha-atlas.png')
a=np.asarray(oldim);b=np.asarray(atlas);assert np.array_equal(a[:,:,3],b[:,:,3]);print('alpha identical', 'changed rgb pixels',np.count_nonzero(np.any(a[:,:,:3]!=b[:,:,:3],axis=2)))
for f in range(6): assert np.array_equal(b[f*512:(f+1)*512,1024:1536][:,::-1],b[f*512:(f+1)*512,3072:3584])

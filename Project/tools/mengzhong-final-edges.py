
"""Material-only correction of Mengzhong's plaza/forecourt joints; no collision changes."""
import sys,hashlib
from pathlib import Path
import numpy as np
import cv2
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import importlib
d=importlib.import_module('mengzhong-detail-review')
d.REV='mengzhong-final-edges-20261205'
d.REL=f'maps/{d.REV}'
d.OUT=ROOT.parent/'outputs'/d.REV
d.DEST=d.RES/'maps'/d.REV
READ=d.read; WRITE=d.write; smooth=d.smooth
N=3
CORNERS=((452,652,-1),(801,652,1))
def main():
    d.DEST.mkdir(exist_ok=True)
    directory=READ(ROOT/'art-source/maps/mengzhong-unified-town-20261205/directory.meta')
    directory['uuid']=d.uid('folder');WRITE(d.DEST.with_suffix('.meta'),directory)
    m=READ(d.OUT/'baseline-map.json');s=m['scene']
    _,_,earth,_=d.materials()
    shape=np.zeros((1254*N,1254*N),np.uint8)
    for l,t,r,b in ((80,578,1172,652),(596,0,657,1254),(452,441,801,804)):
        cv2.rectangle(shape,(l*N,t*N),(r*N,b*N),255,-1)
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(59,59))
    shape=cv2.morphologyEx(cv2.morphologyEx(shape,cv2.MORPH_OPEN,k),cv2.MORPH_CLOSE,k)
    df=(cv2.distanceTransform(shape,cv2.DIST_L2,5)-cv2.distanceTransform(255-shape,cv2.DIST_L2,5))/N
    updates={};preview=Image.new('RGB',(1000,390),'#292929')
    for tile in s['floorChunks']:
        c=round(tile['x']/tile['width']);r=round(tile['y']/tile['height'])
        if (c,r) not in ((3,4),(4,4),(2,3),(2,4),(5,3),(5,4)):continue
        source=tile['texture']
        orig=np.asarray(Image.open(d.RES/(source+'.png')).convert('RGB'))
        h,w=orig.shape[:2]
        X=c*w+np.arange(w)[None,:];Y=r*h+np.arange(h)[:,None]
        x=((X*s['sourceWidth']/8192-s['sourceWidth']/2)/3.12+627).astype(np.float32)
        y=((Y*s['sourceHeight']/8192-s['sourceHeight']/2)/3.12+616).astype(np.float32)
        mx,my=[np.ascontiguousarray(v) for v in np.broadcast_arrays(x,y)]
        stone=cv2.remap(df,mx*N,my*N,cv2.INTER_LINEAR)
        stone-=.72*np.sin(mx*.55+my*.26)+.43*np.sin(mx*1.23-my*.67)+.26*np.sin(mx*2.2+my*1.1)
        pavers=smooth((stone+1.3)/2.8)
        inner=c in (3,4)
        if inner:
            cx,cy,side=CORNERS[c-3]
            u=(mx-cx)*side;v=my-cy
            apron=smooth((u+18)/9)*smooth((47-u)/13)*smooth((v+14)/10)*smooth((43-v)/12)
        else:
            # Where the perimeter footpath crosses the side road, retain the
            # visible worn path instead of a short green notch.
            cx,cy=(108 if c==2 else 1142),(576 if r==3 else 654)
            width=5.4+1.2*np.cos((my-cy)/5)
            apron=smooth((width-abs(mx-cx)+1.2)/2.2)*smooth((10.5-abs(my-cy))/5.0)
        mix=apron*(1-pavers)
        dirt=earth[Y%earth.shape[0],X%earth.shape[1]].astype(np.float32)
        dirt*=1-d.shadow(x,y)[...,None]
        repaired=np.uint8(np.clip(np.rint(orig*(1-mix[...,None])+dirt*mix[...,None]),0,255))
        assert int(np.any(orig!=repaired,axis=2).sum())>400
        # Exact stone pixels and all non-target landscape remain byte-identical.
        assert np.array_equal(orig[pavers==1],repaired[pavers==1])
        row=d.save_asset(Image.fromarray(repaired),f'apron-join-{c}-{r}',source)
        updates[source]={k:row[k] for k in ('texture','sha256')}
        if not inner:continue
        xi,yi=np.argmin(abs(x.ravel()-cx)),np.argmin(abs(y.ravel()-cy))
        for i,data in enumerate((orig,repaired)):
            crop=Image.fromarray(data).crop((xi-100,yi-102,xi+100,yi+118)).resize((235,260),Image.Resampling.LANCZOS)
            px=4+250*(2*(c-3)+i)
            preview.paste(crop,(px,40))
            ImageDraw.Draw(preview).text((px+5,15),('SW' if c==3 else 'SE')+(' before' if not i else ' after'),fill='white')
    assert len(updates)==6
    preview.save(d.OUT/'apron-comparison.jpg',quality=93)
    WRITE(d.OUT/'terrain-patch.json',{'floors':updates})
if __name__=='__main__':main()


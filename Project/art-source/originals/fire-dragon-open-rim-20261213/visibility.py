from study import *
from open import grid
from functools import lru_cache
from assemble import local
@lru_cache(500)
def bits(key,w,h):
    a=Image.open(local(key)).convert('RGBA').getchannel('A')
    return np.asarray(a.resize((w,h),Image.Resampling.LANCZOS))>150
def scan(sc,terrain,label):
    test=parts(terrain)[1]
    r,c=np.where(test)
    y=r*8+4;x=c*8+4
    z=np.zeros((216*16,360*16),np.float32)
    clocks={}
    for p in sorted(sc['props'],key=lambda p:p['depth']):
        if p['layer']=='rear' or p['role'] not in ['rock-cliff','rock-lip','beyond-rim','rim-chips']:continue
        a=sc['assets'][p['assetId']]
        w=round(a['width']*p['scale']/4);h=round(a['height']*p['scale']/4)
        xx=round(p['x']/4-p['pivot'][0]*w);yy=round(p['y']/4-p['pivot'][1]*h)
        x0,y0=max(0,xx),max(0,yy)
        x1,y1=min(z.shape[1],xx+w),min(z.shape[0],yy+h)
        if x0>=x1 or y0>=y1:continue
        part=z[y0:y1,x0:x1]
        mask=bits(a['texture'],w,h)[y0-yy:y1-yy,x0-xx:x1-xx]
        part[mask]=p['depth']/4
    for height in [0,.5,1,1.25,1.5]:
        occ=sum((z[y-round(16*height),x+i]>y).astype(int)for i in [-4,-2,0,2,4])
        ids=np.where(occ>=3)[0]
        clocks[height]=dict(mostlyHidden=len(ids),example=[xy(r[i],c[i]) for i in ids[:4]])
    print(label,clocks)
    return clocks
if __name__=='__main__':
    m=read(art/'candidate.json')
    outp={'before':scan(s,old,'before'),'after':scan(m['scene'],grid,'after')}
    save(out/'visibility.json',outp)

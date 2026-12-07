
from pathlib import Path
import sys,json,hashlib,uuid
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
RES=ROOT/'assets/resources'
MAP=RES/'data/maps/mengzhong.json'
REV='mengzhong-detail-review-20261205'
OUT=ROOT.parent/'outputs'/REV
DEST=RES/'maps'/REV
REL=f'maps/{REV}'
sys.path.insert(0,str(ROOT/'art-source/maps/mengzhong-unified-town-20261205'))
from rebuild import materials,shadow
from copy import deepcopy

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,d): p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def smooth(v):
    v=np.clip(v,0,1)
    return v*v*(3-2*v)
def uid(s): return str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+s))
def save_asset(im,name,template):
    d=DEST/(name+'.png')
    im.save(d,compress_level=4)
    old=read(RES/(template+'.png.meta'))
    old_id=old['uuid']
    dmeta=json.loads(json.dumps(old).replace(old_id,uid(name)))
    for entry in dmeta.get('subMetas',{}).values():
        ud=entry.get('userData',{})
        if 'width' in ud:
            if 'vertices' in ud and (ud['width'],ud['height'])!=im.size:
                raise ValueError('Trimmed sprite needs a same-size source')
            ud.update(width=im.width,height=im.height,rawWidth=im.width,rawHeight=im.height)
    write(d.with_suffix('.png.meta'),dmeta)
    return {'texture':f'{REL}/{name}','width':im.width,'height':im.height,'sha256':sha(d)}

def make_floor(s):
    grass,*_=materials()
    updates={}
    for tile in s['floorChunks']:
        c=round(tile['x']/tile['width']);r=round(tile['y']/tile['height'])
        if not (2<=c<=5 and 2<=r<=5 and (c in (2,5) or r in (2,5))):continue
        source=tile['texture']
        old=np.asarray(Image.open(RES/(source+'.png')).convert('RGB'))
        h,w=old.shape[:2]
        X=c*w+np.arange(w)[None,:];Y=r*h+np.arange(h)[:,None]
        x=((X*s['sourceWidth']/8192-s['sourceWidth']/2)/3.12+627).astype(np.float32)
        y=((Y*s['sourceHeight']/8192-s['sourceHeight']/2)/3.12+616).astype(np.float32)
        # Close gates onto the original meadow; keep all intramural paths.
        gate=np.zeros((h,w),dtype=np.float32)
        if c in (3,4) and r in (2,5):
            gate=smooth((86-abs(x-626.5))/22)*(smooth((123-y)/13) if r==2 else smooth((y-1118)/15))
        bare=grass[Y%grass.shape[0],X%grass.shape[1]].astype(np.float32)
        lawn=bare*(1+(.025*np.cos(x*.014+y*.003)+.023*np.sin(x*.019-y*.011))[...,None])
        lawn*=1-shadow(x,y)[...,None]
        # At the outer scene tiles, cross-fade to the same continuous meadow
        # material used by the next chunk. No rectilinear grass color seams.
        transition=np.zeros((h,w),dtype=np.float32)
        if c==2:transition=np.maximum(transition,smooth((68-(X-c*w))/68))
        if c==5:transition=np.maximum(transition,smooth((68-(c*w+w-1-X))/68))
        if r==2:transition=np.maximum(transition,smooth((68-(Y-r*h))/68))
        if r==5:transition=np.maximum(transition,smooth((68-(r*h+h-1-Y))/68))
        value=old*(1-gate[...,None])+lawn*gate[...,None]
        value=value*(1-transition[...,None])+bare*transition[...,None]
        new=np.uint8(np.clip(np.rint(value),0,255))
        row=save_asset(Image.fromarray(new),f'gate-grass-{c}-{r}',source)
        updates[source]={k:row[k] for k in ('texture','sha256')}
    return updates

def make_grass(s):
    source=s['assets']['field-tuft']['texture']
    input=ROOT/'art-source/maps'/REV/'grass-atlas.png'
    if not input.exists():return {}
    sheet=Image.open(input).convert('RGBA')
    a=np.array(sheet.getchannel('A'))
    if a.min()==255:raise ValueError('Grass sheet must have native alpha')
    results={}
    for i in range(4):
        x=i%2;y=i//2; W,H=sheet.size
        im=sheet.crop((W*x//2,H*y//2,W*(x+1)//2,H*(y+1)//2))
        alpha=im.getchannel('A')
        box=alpha.point(lambda p: 255 if p>=30 else 0).getbbox()
        if box is None: continue
        im=im.crop(box)
        im.thumbnail((250,88),Image.Resampling.LANCZOS)
        board=Image.new('RGBA',(274,110))
        board.alpha_composite(im,((274-im.width)//2,105-im.height))
        name=f'field-grass-{i+1}'
        results[name]=save_asset(board,name,source)
    if len(results)!=4: raise ValueError('All four short grass shapes are required')
    return results

def main():
    OUT.mkdir(parents=True,exist_ok=True);DEST.mkdir(parents=True,exist_ok=True)
    d=read(ROOT/'art-source/maps/mengzhong-unified-town-20261205/directory.meta')
    d['uuid']=uid('folder');write(DEST.with_suffix('.meta'),d)
    baseline=OUT/'baseline-map.json'
    if not baseline.exists(): baseline.write_bytes(MAP.read_bytes())
    m=read(baseline);s=m['scene']
    write(OUT/'terrain-manifest.json',{'floors':make_floor(s),'assets':make_grass(s)})
if __name__=='__main__':main()


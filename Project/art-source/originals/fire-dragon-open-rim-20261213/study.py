from pathlib import Path
import json, numpy as np, collections
from scipy import ndimage as ndi
from PIL import Image,ImageDraw
art=Path(__file__).resolve().parent
out=art.parents[3]/'outputs'/art.name
res=art.parents[2]/'assets/resources'
demo=out.parents[1]/'Demo/art-source/maps/scorching-canyon-no-road-20261104'
def read(p):return json.loads(p.read_text('utf-8-sig'))
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def rc(x,y):return int(216-2*y),int(360+2*x)
def xy(r,c):return [round(float(c*.5-179.75),3),round(float(107.75-r*.5),3)]
def parts(mask,radius=.54):
    n=int(radius*2+1)
    dy,dx=np.abs(np.mgrid[-n:n+1,-n:n+1])
    st=np.maximum(0,dy*.5-.25)**2+np.maximum(0,dx*.5-.25)**2<radius*radius-1e-9
    ok=ndi.binary_erosion(mask,st)
    lab,count=ndi.label(ok)
    main=lab[rc(-127.75,6.25)] or np.argmax(np.bincount(lab.ravel())[1:])+1
    return ok,lab==main,lab
def summ(grid):
    ok,main,lab=parts(grid)
    print('Free',grid.sum(),'safe',ok.sum(),'reachable',main.sum(),'islands',lab.max()-1,'lost',ok.sum()-main.sum())
    print('isolated',sorted([(int((lab==i).sum()),xy(*(np.argwhere(lab==i).mean(axis=0))))for i in range(1,lab.max()+1) if not (main&(lab==i)).any()],reverse=True)[:20])
    for rad in [1,1.5,2,2.5]:
        x,y,_=parts(grid,rad); print(rad,x.sum(),y.sum())
d=read(art/'before.json');s=d['scene']
old=np.array([list(v) for v in d['collisionGrid']['passable']])=='1'
terrain=np.load(art/'native.npz')
iso=.6000000238418579
X,Y=np.meshgrid(np.arange(-179.75,180,.5),np.arange(107.75,-108,-.5))
u=((X+134)+(Y+246)/iso)/2
v=((Y+246)/iso-(X+134))/2
U,V=np.floor(u).astype(int)-105,np.floor(v).astype(int)-25
def sample(a):return a[V.clip(0,239),U.clip(0,289)]*((V>=0)&(V<240)&(U>=0)&(U<290))
depth=sample(terrain['dist'])
wet=sample(terrain['lava'])
base=(depth>=4)&~wet
ps=[p for p in s['props'] if p['role']!='rock-cliff'];walls=[p for p in s['props'] if p['role']=='rock-cliff']
pos=read(art/'footprints.json')['positions']
assert len(ps)==len(pos)
foot={}
for i,(p,q) in enumerate(zip(ps,pos)):
    x,y=q['foot'];y+=28;rx,ry=q['collisionEllipse']
    assert p['assetId']==q['assetId'] and abs(p['x']/64-180-x)<1e-4 and abs(108-p['depth']/64-y)<1e-4,(i,p,q)
    if rx:
        r,c=rc(x,y);sl=np.s_[r-5:r+6,c-8:c+9]
        rows,cols=np.where(((X[sl]-x)/rx)**2+((Y[sl]-y)/ry)**2<=1)
        foot[i]=(rows+r-5,cols+c-8)
def build(ids,grid=base):
    work=grid.copy()
    for i in ids:
        if i in foot:work[foot[i]]=False
    return work
if __name__=='__main__':
    print('recipe diff',np.count_nonzero(build(foot)!=old),'blockers',len(foot),'on land',sum(base[c].any() for c in foot.values()))
    summ(old); summ(base)
    for x,y in [(40.023,40.61),(-10.75,64.25),(-127.75,6.25)]:
        r,c=rc(x,y)
        print('local',x,y, [(i,p['role']) for i,p in enumerate(ps) if abs(p['x']/64-180-x)<4 and abs(108-p['depth']/64-y)<5])
        print('\n'.join(''.join(('X' if depth[j,i]<4 else '~' if wet[j,i] else 'O' if not old[j,i] else '.') for i in range(c-14,c+14))for j in range(r-7,r+8)))
    print('mask check',[(int(depth[rc(p['x']/64-180,108-p['depth']/64)]),p['x'],p['depth']) for p in walls[:4]])
    print('huts',[(i,p['role'],[round(p['x']/64-180,1),round(108-p['depth']/64,1)]) for i,p in enumerate(ps) if ('house'in p['role'] or 'build'in p['role'] or 'Entrance'in p['role'])])
    ok,main,lab=parts(old)
    a=np.zeros((*old.shape,3),np.uint8)
    a[:]=[34,32,35];a[depth>0]=[78,61,67];a[base]=[112,94,89];a[wet]=[244,106,30];a[old]=[110,116,105];a[main]=[192,198,166];a[ok&~main]=[18,202,255];a[base&~old]=[203,49,43]
    im=Image.fromarray(a).resize((2160,1296),0)
    draw=ImageDraw.Draw(im)
    for y in range(-100,108,20):
        for x in range(-160,180,20):
            draw.text(((x+180)*6,(108-y)*6),str(x)+','+str(y),fill='white',stroke_width=1,stroke_fill='black')
    im.save(out/'before-collision.png')
    src=read(demo.parent/'scorching-canyon-fire-dragon-faithful-20261104/original-registration.json')
    pts=[tuple(p['cell'][:2]) for p in src['cells'] if p['layer']=='BG_5']
    wall=[tuple(p['cell'][:2]) for p in src['cells'] if '_wall' in src['assets'][p['asset']]['name']]
    print('Top Heroes',len(pts),len(wall),len(set(pts)&set(wall)),collections.Counter(p['layer'] for p in src['cells']))
    for k,p in sorted({p['assetId']:p for p in ps}.items()):
        a=s['assets'][k]; print(p['role'],a['width'],a['height'])

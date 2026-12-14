"""Pack original art into the live canyon. Keep the 64 px lattice and absolute floor sampling."""
from study import *
from open import grid,keep,detail,dry,foot,lava,kind,flat
from pathlib import Path
from collections import Counter
from copy import deepcopy
from PIL import ImageFilter
from math import hypot
import hashlib, os, sys, random, uuid, io
rev=art.name
rundir=res/'maps'/rev
live=res/'data/maps/scorching-canyon.json'
active=res.parents[1]/'art-source/maps/scorching-canyon-active.json'
mini=res/'art/clarity-unified-20261207/minimap/scorching-canyon.png'
folder=art/'textures'
folder.mkdir(exist_ok=True)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def put(p,raw):
    if p.exists() and p.read_bytes()==raw:return
    tmp=p.with_name(p.name+'.'+uuid.uuid4().hex+'.tmp')
    tmp.write_bytes(raw)
    os.replace(tmp,p) # never modify historical hard-linked authoring snapshots
def data_bytes(doc):return (json.dumps(doc,ensure_ascii=False,indent=2)+'\n').encode()
def pack(name,im):
    f=folder/(name+'.png')
    im.save(f,compress_level=5)
    return dict(texture='maps/'+rev+'/'+name,width=im.width,height=im.height,sha256=sha(f))
def local(tex):
    return folder/(tex.split('/')[-1]+'.png') if tex.startswith('maps/'+rev+'/') else res/(tex+'.png')
def make_meta(tex):
    isdir=tex==rundir
    source=res/('maps/scorching-canyon-soft-lava-20261205.meta' if isdir else 'maps/scorching-canyon-grid-loop/ground-8-1.png.meta')
    a=read(source)
    ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'xdkt/'+tex.relative_to(res).as_posix()))
    a=json.loads(json.dumps(a).replace(a['uuid'],ident))
    if not isdir:
        im=Image.open(tex)
        w,h=im.size
        for sub in a['subMetas'].values():sub['displayName']=tex.stem
        fr=a['subMetas']['f9941']['userData'];fr.update(width=w,height=h,rawWidth=w,rawHeight=h)
        x,y=w/2,h/2
        fr['vertices'].update(rawPosition=[-x,-y,0,x,-y,0,-x,y,0,x,y,0,-x,y,0][:12],uv=[0,h,w,h,0,0,w,0],minPos=[-x,-y,0],maxPos=[x,y,0])
        fr['vertices']['rawPosition']=[-x,-y,0,x,-y,0,-x,y,0,x,y,0]
        a['userData']['hasAlpha']='A' in im.mode
    put(Path(str(tex)+'.meta'),data_bytes(a))

def pack_rim():
    atlas=Image.open(art/'rim.png')
    assert atlas.size==(1536,1024) and atlas.mode=='RGBA'
    shapes={}
    for i in range(6):
        x,y=i%3*512,i//3*512
        im=atlas.crop((x,y,x+512,y+512))
        a=np.asarray(im)[:,:,3]
        r,c=np.where(a>=10)
        assert min(c.min(),r.min(),511-c.max(),511-r.max())>4
        im=im.crop((c.min()-4,r.min()-4,c.max()+5,r.max()+5))
        w=352
        im=im.resize((w,round(w*im.height/im.width)),Image.Resampling.LANCZOS)
        key='basalt-'+str(i)
        shapes[key]=pack(key,im)
    # Background material on an opaque, lower-value plane. Wrap the mip filter and
    # share a border sample across neighbours so a bilinear lookup never sees clear.
    src=Image.open(art/'plate.png').convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS)
    rgb=np.asarray(src,dtype=np.float32)
    rgb=rgb*[.57,.59,.67]+[4,3,4]
    for a in (rgb,rgb.transpose(1,0,2)):
        mean=(a[0]+a[-1])*.5
        for j in range(4):
            blend=(1-j/4)**2
            a[j]+=blend*(mean-a[j]);a[-1-j]+=blend*(mean-a[-1-j])
    bg=pack('shelf',Image.fromarray(rgb.round().clip(0,255).astype('uint8')))
    return shapes,bg

def banks():
    # Rebuild the original soft shore ONLY in and around the two shortened tongues.
    atlas=Image.open(art/'existing-terrain.png').convert('RGB')
    def material(i):
        w,h=atlas.size
        x,y=i%3,i//3
        a=np.asarray(atlas.crop((round(x*w/3)+5,round(y*h/2)+5,round((x+1)*w/3)-5,round((y+1)*h/2)-5)).resize((512,512),Image.Resampling.LANCZOS),float)
        a=(a-a.mean(axis=(0,1))).astype(np.float32)
        return np.pad(a,((0,512),(0,512),(0,0)),mode='symmetric')
    soil,liquid,bank=map(material,[0,3,4])
    decals=read(art/'footprints.json')['decals'];new=[]
    for chunk in s['floorChunks']:
        ox,oy,w,h=[chunk[k]for k in ('x','y','width','height')]
        if not (ox<2600 and 4000<oy<6100 or 11800<ox<14300 and 3600<oy<6200):continue
        yy,xx=np.ogrid[-96:h+96,-96:w+96]
        x,y=(xx+ox+.5)/64-180,80-(yy+oy+.5)/64
        U=np.floor(((x+134)+(y+274)/iso)/2).astype(int)-105
        V=np.floor(((y+274)/iso-(x+134))/2).astype(int)-25
        def get(m):return m[V.clip(0,239),U.clip(0,289)]*((V>=0)&(V<240)&(U>=0)&(U<290))
        water=get(lava)
        delta=get(lava^terrain['lava'])
        if not delta.any():continue
        dist=get(terrain['dist'])
        box=np.s_[96:-96,96:-96]
        region=ndi.maximum_filter(delta,size=193)[box]&get(terrain['lava'])[box]&(dist[box]>2)
        if not region.any():continue
        tx,ty=(ox+xx[:,96:-96])%1024,(oy+yy[96:-96,:])%1024
        wx,wy=x[:,96:-96],y[96:-96,:]
        def blur(mask,radius):
            return np.asarray(Image.fromarray(mask.astype('uint8')*255).filter(ImageFilter.GaussianBlur(radius)),np.float32)[box]/255
        heat=blur(water,24)
        wave=(np.sin(wx*3.2+wy*1.7)+np.sin(wx*1.1-wy*4.3))*.5
        flow=np.clip((heat-(.62+wave*.11))/.035,0,1)*water[box]
        k=np.clip((heat-.53)/.28,0,1)
        fade=(1-k*k*(3-2*k))*(1-flow)*water[box]*np.clip(1-4*blur(dist<=2,28),0,1)
        patch=(np.sin(wx*.087+wy*.12)+np.cos(wx*.13-wy*.065))*.5
        base_rgb=[71,37,39]+soil[ty,tx]*.4+np.maximum(0,patch[:,:,None])*[15,10,-7]
        bank_rgb=[49,29,31]+bank[ty,tx]*.35
        molten=[242,105,13]+liquid[ty,tx]*.75
        result=base_rgb.copy()
        result[water[box]]=(bank_rgb*(1-flow[:,:,None])+molten*flow[:,:,None]+(base_rgb-bank_rgb)*fade[:,:,None])[water[box]]
        rendered=Image.fromarray(result.clip(0,255).astype('uint8')).convert('RGBA')
        for p in decals:
            if abs(p['x']-ox-w/2)>w or abs(p['y']-oy-h/2)>h:continue
            a=s['assets'][p['assetId']]
            dim=(round(a['width']*.64),round(a['height']*.64))
            im=Image.open(local(a['texture'])).convert('RGBA').resize(dim,Image.Resampling.LANCZOS)
            rendered.alpha_composite(im,(round(p['x']-dim[0]*.5)-ox,round(p['y']-dim[1]*.5)-oy))
        path=local(chunk['texture'])
        assert sha(path)==chunk['sha256']
        data=np.array(Image.open(path).convert('RGBA'))
        data[region,:3]=np.asarray(rendered)[region,:3]
        new.append(dict(pack(f'ground-{ox//768}-{oy//768}',Image.fromarray(data)),x=ox,y=oy))
    assert len(new)>2
    save(art/'new-shores.json',new);print('bank chunks',len(new))
    return new

def cliff(assets):
    rng=random.Random(671291)
    allrock=[]
    def rock(key,x,y,width,role,pivot=.87):
        sc=width*64/assets[key]['width']
        allrock.append(dict(assetId=key,x=round((x+180)*64,3),y=round((108-y)*64,3),pivot=[.5,pivot],depth=round((108-y)*64,3),scale=round(sc,7),layer='objects',rotation=0,role=role))
    # Keep the cliff's two existing diamond courses. Break up their silhouette
    # with wider ledges, shorter front lips, individual spires and occasional fins.
    land=terrain['dist']
    edge=ndi.distance_transform_edt(land==0)
    smooth=ndi.gaussian_filter((land>0).astype(float),1.45)
    dy,dx=np.gradient(smooth)
    def cells(mask):
        pts=np.argwhere(mask).tolist()
        rng.shuffle(pts)
        for v,u in pts:
            x=u-v-54;y=(u+v+131)*iso-246
            if -180<x<180 and -108<y<108:
                under=bool(dx[v,u]+dy[v,u]>.008)
                yield x,y,under,v,u
    def spread(mask,minspace):
        src=list(cells(mask));pts=np.array([[p[0],p[1]*1.28] for p in src])
        from scipy.spatial import cKDTree
        tr=cKDTree(pts);used=set()
        for i,p in enumerate(src):
            if i in used:continue
            used.update(tr.query_ball_point(pts[i],minspace*rng.uniform(.9,1.12)))
            yield p
    keys=['dragon-48956603808026909','dragon-n2406442478486669036']
    for x,y,front,v,u in spread((edge>=1.8)&(edge<=4.25),4.45):
        # Small outcrops continuing into the distant rocky bed.
        if rng.random()<.32:continue
        k=rng.choice([0,2,3,5])
        rock('basalt-'+str(k),x,y,rng.uniform(2.3,4.7),'beyond-rim')
        if rng.random()<.28:
            rock(rng.choice(keys),x+rng.uniform(-1.2,1.2),y+.4,rng.uniform(1.65,2.3),'beyond-rim',.965)
    for x,y,front,v,u in spread(land==1,2.27):
        peak=rng.choice([0,2,5,0,1,3])
        if front: peak=rng.choice([1,3,4,5])
        w=rng.uniform(4.4,6.2) if not front else rng.uniform(3.95,5.15)
        rock('basalt-'+str(peak),x+rng.uniform(-.28,.28),y+rng.uniform(-.22,.12),w,'rock-cliff')
        if (rng.random() < (.34 if front else .62)):
            off=rng.uniform(-1.6,1.6)
            rock(rng.choice(keys),x+off,y+rng.uniform(-.42,.44),rng.uniform(1.4,2.48) if not front else rng.uniform(1,1.48),'rock-cliff',.97)
    for x,y,front,v,u in spread(land==2,1.74):
        k=rng.choice([1,3,4,4,1] if front else [0,1,2,3,4,5,4,3,1])
        w=rng.uniform(2.65,3.45) if front else rng.uniform(3.25,4.55)
        rock('basalt-'+str(k),x+rng.uniform(-.19,.19),y+rng.uniform(-.16,.03),w,'rock-lip',.79)
    # Check the actual cutout profiles, not just the rectangular sprite sizes.
    # Fill any breaks between the inner and outer skirts with low pieces.
    from functools import lru_cache
    @lru_cache(220)
    def cutout(key,w):
        im=Image.open(local(assets[key]['texture']))
        return np.array(im.getchannel('A').resize((w,round(im.height*w/im.width))))
    coverage=np.zeros((216*8+160,360*8+160),np.uint8)
    def mark(p):
        a=cutout(p['assetId'],round(assets[p['assetId']]['width']*p['scale']/8))
        x=80+round(p['x']/8-a.shape[1]*p['pivot'][0]);y=80+round(p['y']/8-a.shape[0]*p['pivot'][1])
        dest=coverage[y:y+a.shape[0],x:x+a.shape[1]]
        np.maximum(dest,a,out=dest)
    for p in allrock:mark(p)
    for x,y,front,v,u in cells((land==1)|(land==2)):
        r,c=80+round((108-y)*8),80+round((x+180)*8)
        if np.mean(coverage[r-4:r+5,c-5:c+6]>170)>.84:continue
        k=rng.choice([1,3,4,4])
        rock('basalt-'+str(k),x,y-.28,rng.uniform(1.9,2.9),'rock-lip',.78)
        mark(allrock[-1])
    # Debris always lands on the nonwalkable margin. Scatter small groups at a
    # minority of the feet so the floor transition has interruptions.
    chips=[p['assetId']for p in ps if p['role'] in ['fieldmap5_dec_stone1','fieldmap5_dec_stone2','fieldmap5_dec_stone3']]
    for x,y,front,v,u in spread(land==3,2.9):
        if rng.random()<.46 or lava[v,u]:continue
        rock(rng.choice(chips),x,y,rng.uniform(.43,1.18),'rim-chips',.78)
    return allrock

def design():
    m=deepcopy(d)
    sc=m['scene']
    shapes,texture=pack_rim()
    sc['assets'].update(shapes)
    # Place the bed before the existing cut-out terrain, with at least two
    # viewport heights of overscan beyond the world. One resident texture.
    tile=1536
    back=[dict(texture,x=x,y=y,width=tile,height=tile)
          for y in range(-3*tile,sc['sourceHeight']+3*tile,tile)
          for x in range(-3*tile,sc['sourceWidth']+3*tile,tile)]
    shores={(c['x'],c['y']):c for c in read(art/'new-shores.json')}
    sc['floorChunks']=back+[shores.get((c['x'],c['y']),c) for c in s['floorChunks']]
    sc['background']=[55,34,37]
    sc['surroundTexture']=texture['texture']
    props=[]
    for i in sorted(keep):
        p=deepcopy(ps[i])
        if i in detail:
            p['layer']='rear';p['scale']=round(p['scale']*.8,4)
        props.append(p)
    rocks=cliff(sc['assets'])
    sc['props']=props+rocks
    sc['assets']={k:a for k,a in sc['assets'].items() if k in {p['assetId'] for p in sc['props']}}
    sc['registrySha256']=hashlib.sha256(data_bytes(dict(assets=sc['assets'],props=sc['props'],floorChunks=sc['floorChunks']))).hexdigest()
    m['revision']=rev
    m['normalMonsterLimit']=85
    m['collisionGrid']['passable']=[''.join(row)for row in np.where(grid,'1','0')]
    assert not (old&~grid).any()
    assert np.array_equal(*parts(grid)[:2])
    save(art/'candidate.json',m)
    report=dict(revision=rev,art_source={'rim.png':'host_image','plate.png':'host_image','existing-terrain.png':'existing'},
        model='built-in image_gen',estimateUsd=None,externalApiCalls=0,
        parent=sha(art/'before.json'),sourceMap=d['revision'],retainedPropIndices=sorted(keep),groundDressingIndices=sorted(detail),
        originalBlockers=sum(int(base[f].any())for f in foot.values()),
        blockers=sum(int(dry[foot[i]].any())for i in keep-detail if i in foot),
        removedInterior=len(ps)-len(keep),retainedInterior=len(keep),
        oldWalls=len(walls),rim=Counter(p['role'] for p in rocks),
        lavaRemoved=int(np.count_nonzero(lava^terrain['lava'])),shores=len(shores),
        oldReachable=int(parts(old)[1].sum()),newReachable=int(parts(grid)[1].sum()),oldPassable=int(old.sum()),newPassable=int(grid.sum()),
        oldPockets=int(parts(old)[2].max()-1),newPockets=int(parts(grid)[2].max()-1),newBlocked=int((old&~grid).sum()),
        retainedWorld=[360,216],cameraScale=sc['displayScale'],minimap=mini.relative_to(res).as_posix(),
        textures={f.name:sha(f) for f in sorted(folder.glob('*.png'))},candidate=sha(art/'candidate.json'))
    save(art/'registration.json',report)
    print({k:v for k,v in report.items() if k not in ['textures','retainedPropIndices','groundDressingIndices']})
    return m

def install():
    report=read(art/'registration.json')
    m=read(art/'candidate.json')
    assert sha(art/'candidate.json')==report['candidate']
    assert sha(live) in [report['parent'],report['candidate']] or read(live).get('revision')==rev and sha(live)==read(art/'last-install.json')['map']
    assert sha(mini) in [sha(art/'minimap-before.png'),sha(art/'minimap.png')] or sha(mini)==read(art/'last-install.json')['mini']
    assert read(active)==read(art/'active-before.json') or read(active)['revision']==rev
    rundir.mkdir(exist_ok=True)
    make_meta(rundir)
    for n,h in report['textures'].items():
        src=folder/n
        assert sha(src)==h
        dest=rundir/n
        put(dest,src.read_bytes());make_meta(dest)
    for a in m['scene']['floorChunks']+list(m['scene']['assets'].values()):
        assert sha(res/(a['texture']+'.png'))==a['sha256'],a['texture']
    put(live,(art/'candidate.json').read_bytes())
    put(mini,(art/'minimap.png').read_bytes())
    orig=read(art/'active-before.json')
    orig.update(previousSource=orig['source'],revision=rev,source='art-source/originals/'+rev+'/registration.json',
                sourceRevision=rev,tool='art-source/originals/'+rev+'/assemble.py')
    put(active,data_bytes(orig))
    save(art/'last-install.json',{'map':sha(live),'mini':sha(mini)})
    print('Installed',sha(live))
if __name__=='__main__':
    for t in sys.argv[1:]:
        {'design':design,'banks':banks,'install':install}[t]()


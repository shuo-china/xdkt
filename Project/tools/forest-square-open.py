"""Install the selected square-forest composition as a layered Project map.

No image generation, no changes to existing maps, actor art or combat scripts.
Commands: install, verify, scope. All masters are frozen on first install.
"""
from pathlib import Path
import importlib.util, json, hashlib, shutil, uuid, math, sys, collections
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT=Path(__file__).resolve().parents[1]
REV='forest-square-open-installed-20261112'
ART=ROOT/'art-source/maps'/REV
REPORT=ROOT/'reports'/REV
SOURCE=ROOT.parent/'outputs/forest-square-open-concept-20261111'
FROZEN=ART/'source'
RUN=ROOT/'assets/resources/maps/square-forest'
MAP=ROOT/'assets/resources/data/maps/square-forest.json'
CATALOG=ROOT/'assets/resources/data/map-catalog.json'
PPU=64;SIZE=4096;WORLD=64;CW=.25;N=256;RADIUS=.65
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

def freeze():
    if FROZEN.exists():
        for rel,digest in read(ART/'source-sha256.json').items():assert sha(FROZEN/rel)==digest,rel
        return
    assert (REPORT/'before/map-catalog.json').exists(),'Snapshot the current runtime before installation'
    FROZEN.mkdir(parents=True)
    for name in ['build_map.py','source-assets.json','source-ponds.json','used-assets.json','composition.json','forest-square-open-4096.png','forest-square-open-preview.jpg']:
        shutil.copyfile(SOURCE/name,FROZEN/name)
    shutil.copytree(SOURCE/'source-sprites',FROZEN/'source-sprites')
    write(ART/'source-sha256.json',{p.relative_to(FROZEN).as_posix():sha(p) for p in FROZEN.rglob('*') if p.is_file()})
    # The selected clipboard image is the same composition at overview resolution.
    selected=np.asarray(Image.open(REPORT/'before/user-selected-map.png').convert('RGB'))
    preview=np.asarray(Image.open(FROZEN/'forest-square-open-preview.jpg').convert('RGB'))
    assert selected.shape==preview.shape
    delta=np.abs(selected.astype(float)-preview.astype(float))
    assert delta.mean()<3,'Selected image does not match the frozen composition'
    write(ART/'selection-match.json',{'selectedSize':list(selected.shape[:2][::-1]),'meanChannelDifference':float(delta.mean()),'maximumChannelDifference':float(delta.max()),'selectedSHA256':sha(REPORT/'before/user-selected-map.png')})

def metadata(p):
    p=Path(p);dest=Path(str(p)+'.meta')
    if dest.exists():return
    ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-square-forest-20261112/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/ground.png.meta')
        d=json.loads(json.dumps(d).replace(d['uuid'],ident))
        with Image.open(p) as im:w,h=im.size
        for v in d['subMetas'].values():
            v['displayName']=p.stem
            if v['importer']=='sprite-frame':
                u=v['userData'];u.update({'trimX':0,'trimY':0,'offsetX':0,'offsetY':0,'width':w,'height':h,'rawWidth':w,'rawHeight':h,'trimType':'none','packable':False,'pixelsToUnit':64})
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],
                    'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    else:
        kind='directory' if p.is_dir() else 'json'
        d={'ver':'1.2.0' if kind=='directory' else '2.0.1','importer':kind,'imported':True,'uuid':ident,
           'files':[] if kind=='directory' else ['.json'],'subMetas':{},'userData':{}}
    write(dest,d)
    if p.parent!=ROOT/'assets' and p.parent.is_relative_to(ROOT/'assets'):metadata(p.parent)

def body_structure(radius=RADIUS):
    half=math.ceil((radius+CW/2)/CW)
    yy,xx=np.mgrid[-half:half+1,-half:half+1]
    return (np.maximum(0,np.abs(xx)*CW-CW/2)**2+np.maximum(0,np.abs(yy)*CW-CW/2)**2)<radius**2-1e-9

def install():
    freeze()
    spec=importlib.util.spec_from_file_location('selected_square_forest',FROZEN/'build_map.py')
    b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
    source=read(FROZEN/'composition.json');RUN.mkdir(parents=True,exist_ok=True)
    floor,_,_=b.ground_layer();watermask,_=b.build_ponds(floor);b.roads(floor,watermask)
    flat_roles={'ground-detail','small-flowers','water-ripples','pond-leaves'}
    for p in source['placements']:
        if p['role'] in flat_roles:floor.alpha_composite(b.sprite(p['asset'],p['uniform_scale']),tuple(p['pixel_rect'][:2]))
    standing=[p for p in source['placements'] if p['anchor'][1]>.9]
    reconstructed=floor.copy()
    for p in standing:reconstructed.alpha_composite(b.sprite(p['asset'],p['uniform_scale']),tuple(p['pixel_rect'][:2]))
    expected=np.asarray(Image.open(FROZEN/'forest-square-open-4096.png').convert('RGB'))
    actual=np.asarray(reconstructed.convert('RGB'))
    error=np.abs(expected.astype(np.int16)-actual.astype(np.int16))
    assert not error.any(),'Layer decomposition changed the selected map'
    chunks=[]
    for y in range(0,SIZE,1024):
        for x in range(0,SIZE,1024):
            p=RUN/f'ground-{x//1024}-{y//1024}.png'
            floor.crop((x,y,x+1024,y+1024)).save(p,compress_level=7);metadata(p)
            chunks.append({'texture':'maps/square-forest/'+p.stem,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(p)})
    assets={};props=[];footprints=[];input_assets=read(FROZEN/'source-assets.json')['assets']
    for k in sorted({p['asset'] for p in standing}):
        aid='square-'+k.replace('-','n');im=b.sprite(k);p=RUN/(aid+'.png');im.save(p);metadata(p)
        assets[aid]={'texture':'maps/square-forest/'+aid,'width':im.width,'height':im.height,'sha256':sha(p)}
    for i,p in enumerate(standing):
        aid='square-'+p['asset'].replace('-','n');x,y,w,h=p['pixel_rect'];ax,ay=p['anchor']
        sx=x+w*ax;sy=y+h*ay
        props.append({'assetId':aid,'x':sx,'y':sy,'scale':1,'pivot':[ax,ay],'rotation':0,'layer':'objects','depth':p['world'][1]*PPU,'role':p['role']})
        role=p['role'];rx=ry=0
        if role in ['perimeter-tree','interior-grove-tree']:rx=.32;ry=.25
        elif role=='boundary-rock':rx=w/PPU*.29;ry=.36
        elif role=='scattered-rock':rx=w/PPU*.30;ry=max(.16,h/PPU*.15)
        elif role=='woodland-landmark':rx=w/PPU*.27;ry=max(.14,h/PPU*.14)
        if rx:
            footprints.append({'sourcePixelFoot':[sx,sy],'world':{'x':sx/PPU-32,'y':32-sy/PPU},'radiusX':rx,'radiusY':ry,'role':role,'assetId':aid})
    mask=Image.fromarray((watermask.astype(np.uint8)*255));draw=ImageDraw.Draw(mask)
    border=round(.75*PPU)
    draw.rectangle((0,0,SIZE,border),fill=255);draw.rectangle((0,SIZE-border,SIZE,SIZE),fill=255)
    draw.rectangle((0,0,border,SIZE),fill=255);draw.rectangle((SIZE-border,0,SIZE,SIZE),fill=255)
    for f in footprints:
        x,y=f['sourcePixelFoot'];rx,ry=f['radiusX']*PPU,f['radiusY']*PPU
        draw.ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
    blocked=np.asarray(mask)>0
    raw=~blocked.reshape(N,16,N,16).any(axis=(1,3))
    safe=ndimage.binary_erosion(raw,structure=body_structure(),border_value=0)
    labels,total=ndimage.label(safe)
    areas=np.bincount(labels.ravel());areas[0]=0;main=int(areas.argmax())
    ys,xs=np.where(labels==main)
    assert len(xs)>20000,'Map unexpectedly obstructed'
    def nearest(sx,sy):
        j=np.argmin((xs*CW+CW/2-sx)**2+(ys*CW+CW/2-sy)**2)
        return {'x':float((xs[j]+.5)*CW-32),'y':float(32-(ys[j]+.5)*CW)}
    spawn=nearest(30,33.8)
    requests=[('central-crossroads',30,33.8),('central-clearing',32,30),('north-clearing',34,7),
        ('northwest-lakeshore',23,17),('northwest-upper-shore',14,8),('western-clearing',6,38),
        ('southwest-path',12,44),('south-clearing',29,54),('southeast-lakeshore',44,50),
        ('southeast-lower-shore',51,54),('east-clearing',56,33),('northeast-clearing',56,16),
        ('upper-path',46,22),('northwest-edge',5,9),('southeast-edge',57,56),('southwest-edge',7,56)]
    landmarks=[{'name':name,'requestedSourceWorld':[x,y],'world':nearest(x,y)} for name,x,y in requests]
    base=read(ROOT/'assets/resources/data/maps/novice-camp.json')
    m={k:[] for k in base if k.endswith('Spawns')}
    m.update({'id':'squareForest','name':'方形森林','revision':REV,'width':64,'height':64,'heroSpawn':spawn,
        'wolfSpawns':[],'safeZone':True,'previewSpawns':[],'obstacles':[],'seed':261112,
        'collisionGrid':{'columns':N,'rows':N,'cellWidth':CW,'cellHeight':CW,'originX':-32,'originY':32,
                         'passable':[''.join('1' if v else '0' for v in row) for row in raw]},
        'scene':{'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/PPU,
             'background':[51,65,28],'floorChunks':chunks,'assets':assets,'props':props,
             'sourceMapId':'forest-square-open-concept-20261111','registrySha256':sha(FROZEN/'composition.json'),
             'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'revision':REV}}})
    write(MAP,m);metadata(MAP)
    catalog=read(CATALOG);entry={'id':'squareForest','name':'方形森林','resource':'data/maps/square-forest','mode':'safe',
         'description':'林间小径贯穿开阔草甸，西北与东南各有一处池塘，可自由探索。','background':[51,65,28]}
    existing=[x for x in catalog['maps'] if x['id']=='squareForest']
    if existing:assert existing==[entry]
    else:catalog['maps'].insert(1,entry)
    write(CATALOG,catalog)
    mask.resize((1024,1024)).save(REPORT/'collision-mask.png')
    debug=reconstructed.resize((1024,1024)).convert('RGBA')
    tint=Image.new('RGBA',debug.size,(240,35,40,0));tint.putalpha(mask.resize(debug.size).point(lambda a:round(a*.40)))
    debug.alpha_composite(tint);debug.convert('RGB').save(REPORT/'navigation-overlay.jpg',quality=94)
    write(ART/'registration.json',{'revision':REV,'runtimeMap':MAP.relative_to(ROOT).as_posix(),
         'artSource':'existing','source':SOURCE.as_posix(),'worldSize':[64,64],'pixelsPerWorld':64,
         'groundChunks':len(chunks),'props':len(props),'independentPropTextures':len(assets),
         'layerDecompositionMaxChannelError':int(error.max()),'layerDecompositionChangedPixels':int(np.any(error,axis=2).sum()),
         'heroSpawn':spawn,'landmarks':landmarks,'footprints':footprints,
         'safeRadius':RADIUS,'bodyReachableCells':len(xs),'bodyComponents':total,'waterPixelCount':int(watermask.sum()),
         'runtimeTextures':{p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')},
         'colliderPolicy':'water and outer boundary; tree trunks, rocks, stumps and logs; canopy and low grass do not block',
         'monsters':'none; safe exploration','imageGenerationCalls':0})
    write(ROOT/'art-source/maps/square-forest-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json',
         'mapId':'squareForest','tool':'tools/forest-square-open.py'})
    verify()

def verify():
    r=read(ART/'registration.json');m=read(MAP)
    for p,h in r['runtimeTextures'].items():assert sha(ROOT/p)==h,p
    assert m['revision']==REV and m['width']==m['height']==64
    assert all(not v for k,v in m.items() if k.endswith('Spawns'))
    assert len(m['scene']['floorChunks'])==16 and len(m['scene']['props'])==r['props']
    cat=read(CATALOG);before=read(REPORT/'before/map-catalog.json')
    assert cat['defaultId']==before['defaultId']
    assert [v for v in cat['maps'] if v['id']!='squareForest']==before['maps'],'Existing maps were modified'
    for rel,h in read(ART/'source-sha256.json').items():assert sha(FROZEN/rel)==h,rel
    ids={}
    for p in (ROOT/'assets').rglob('*.meta'):
        ident=read(p)['uuid'];assert ident not in ids,(p,ids.get(ident));ids[ident]=str(p)
    result={'passed':True,'groundChunks':16,'props':r['props'],'textures':len(r['runtimeTextures']),
            'decompositionError':r['layerDecompositionMaxChannelError'],'sourceFrozen':True,'existingMapsPreserved':len(before['maps']),'uniqueMetaUuids':len(ids)}
    write(REPORT/'asset-validation.json',result);print(json.dumps(result))

def scope():
    results={}
    for name in ['Project','Demo']:
        root=ROOT.parent/name;before=read(REPORT/f'before/{name}-runtime-sha256.json')
        now={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
        changed=[p for p,h in before.items() if p in now and now[p]!=h]
        deleted=sorted(set(before)-set(now));added=sorted(set(now)-set(before))
        assert not deleted,(name,deleted)
        concurrent=[];creator=[]
        if name=='Demo':assert not changed and not added,'Demo changed'
        else:
            assert 'assets/resources/data/map-catalog.json' in changed
            for rel in changed:
                if rel=='assets/resources/data/map-catalog.json':continue
                if rel.endswith('.png.meta') and rel.startswith('assets/resources/spine/outfits/'):
                    image=ROOT/rel[:-5]
                    assert sha(image)==before[rel[:-5]],'Outfit PNG changed during build'
                    creator.append(rel)
                elif rel in ['assets/resources/art/backpack/redesign-20261110/bracelet-gold-bracelet-8x-20261030.png',
                             'assets/resources/art/backpack/redesign-20261110/bracelet-knight-bracelet-8x-20261030.png',
                             'assets/resources/art/backpack/redesign-20261110/bracelet-shengzhan-bracelet-8x-20261030.png']:
                    p=ROOT/rel;u=read(Path(str(p)+'.meta'))['uuid']
                    compiled=ROOT/'build/web-desktop/assets/resources/native'/u[:2]/(u+'.png')
                    assert sha(p)==sha(compiled),'Concurrent bracelet is not present in the final build'
                    concurrent.append({'path':rel,'sha256':sha(p),'preservedInCompiledBuild':True})
                else:raise AssertionError('Unexpected existing asset change: '+rel)
            allowed_prefix='assets/resources/maps/square-forest'
            assert all(p.startswith(allowed_prefix) or p.startswith('assets/resources/data/maps/square-forest.json') for p in added),added
        results[name]={'changed':changed,'added':added,'deleted':deleted,'unchanged':len(before)-len(changed),
                       'taskExistingChanges':['assets/resources/data/map-catalog.json'] if name=='Project' else [],
                       'creatorAutomaticOutfitMetadata':creator,'concurrentBraceletUpdatesPreserved':concurrent}
    write(REPORT/'scope-validation.json',results)
    print(json.dumps({k:{'changed':v['changed'],'added':len(v['added']),'deleted':len(v['deleted']),'unchanged':v['unchanged']} for k,v in results.items()}))

if __name__=='__main__':{'install':install,'verify':verify,'scope':scope}[sys.argv[1]]()

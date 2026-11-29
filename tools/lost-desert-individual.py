"""Install the approved 160-world desert using individually generated art.

The 1254-pixel approval image supplies layout/semantic geometry only. Runtime
colour pixels come solely from newly generated independent masters. No source
Top Heroes art and no enlarged concept plate are used in the scene.
"""
from pathlib import Path
from functools import lru_cache
import argparse
import collections
import copy
import hashlib
import json
import math
import os
import shutil
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
REV = 'lost-desert-individual-installed-20261114'
ART = ROOT / 'art-source/maps' / REV
REPORT = ROOT / 'reports' / REV
OUTPUT = ROOT.parent / 'outputs' / REV
RUN = ROOT / 'assets/resources/maps' / REV
MAP = ROOT / 'assets/resources/data/maps/lost-desert.json'
CAT = ROOT / 'assets/resources/data/map-catalog.json'
WORLD = 160
PPU = 64
SIZE = WORLD * PPU
REF = 1254
F = SIZE / REF
GRID = 640
CELL = WORLD / GRID
RADIUS = .54
read = lambda p: json.loads(Path(p).read_text('utf-8-sig'))
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()


def write(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def meta(path):
    path = Path(path)
    dest = Path(str(path) + '.meta')
    if dest.exists():
        return
    ident = str(uuid.uuid5(uuid.NAMESPACE_URL, REV + '/' + path.relative_to(ROOT).as_posix()))
    if path.suffix == '.png':
        d = read(ROOT / 'assets/resources/art/ground.png.meta')
        d = json.loads(json.dumps(d).replace(d['uuid'], ident))
        with Image.open(path) as im:
            w, h = im.size
        for sub in d['subMetas'].values():
            sub['displayName'] = path.stem
            if sub['importer'] == 'sprite-frame':
                u = sub['userData']
                u.update(trimX=0, trimY=0, offsetX=0, offsetY=0, width=w, height=h,
                         rawWidth=w, rawHeight=h, trimType='none', packable=False, pixelsToUnit=64)
                u['vertices'] = {'rawPosition': [-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
                    'indexes':[0,1,2,2,1,3], 'uv':[0,h,w,h,0,0,w,0], 'nuv':[0,0,1,0,0,1,1,1],
                    'minPos':[-w/2,-h/2,0], 'maxPos':[w/2,h/2,0]}
    else:
        directory = path.is_dir()
        d = {'ver':'1.2.0' if directory else '2.0.1', 'importer':'directory' if directory else 'json',
             'imported':True, 'uuid':ident, 'files':[] if directory else ['.json'], 'subMetas':{}, 'userData':{}}
    write(dest, d)
    if path.parent != ROOT / 'assets' and path.parent.is_relative_to(ROOT / 'assets'):
        meta(path.parent)


def pack():
    plan = read(ART / 'asset-plan.json')
    ledger = read(ART / 'generation-ledger.json')
    assets = {}
    positions = {'pyramid':(.5,.82),'sphinx':(.5,.86),'gate':(.5,.90),'gate-broken':(.5,.90),
                 'hut':(.48,.84),'rock-large':(.5,.86),'rock-small':(.5,.86),'wall':(.5,.82),
                 'column':(.5,.96),'obelisk':(.5,.96),'tree':(.5,.985),'paving':(.5,.5)}
    for entry in plan:
        key = entry['id']
        receipt = next((r for r in reversed(ledger) if r['id'] == key and r['status'] == 'success'), None)
        assert receipt, 'Missing separately generated asset ' + key
        src = ART / receipt['file']
        assert sha(src) == receipt['sha256']
        im = Image.open(src).convert('RGBA')
        box = [0,0,im.width,im.height]
        if entry['transparent']:
            assert im.getchannel('A').getextrema()[0] == 0, key + ' has no native alpha'
            raw = np.asarray(im).copy()
            raw[raw[:,:,3] < 8,3] = 0
            im = Image.fromarray(raw)
            bbox = im.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
            assert bbox
            box = [max(0,bbox[0]-8),max(0,bbox[1]-8),min(im.width,bbox[2]+8),min(im.height,bbox[3]+8)]
            im = im.crop(box)
            body = im.getchannel('A').point(lambda a: 255 if a > 64 else 0).getbbox()
            assert body and min(im.size) > 200, (key,im.size)
            w0,h0 = body[2]-body[0],body[3]-body[1]
            target_w,target_h = entry['targetWorldAlphaBox']
            scale = target_h * PPU / h0
            if key in ['rock-large','rock-small','cactus-branch','cactus-round',
                       'dry-grass','bones-small','paving','pot','brazier']:
                scale = min(scale, target_w * PPU / w0)
            actual = [w0 * scale / PPU, h0 * scale / PPU]
            anchor = positions.get(key,(.5,.97))
            anchor = [body[0]+w0*anchor[0],body[1]+h0*anchor[1]]
        else:
            im = im.convert('RGB')
            body = [0,0,im.width,im.height]
            actual = None
            scale = None
            anchor = [im.width/2,im.height/2]
        dst = ART / 'individual' / (key+'.png')
        dst.parent.mkdir(exist_ok=True)
        im.save(dst, compress_level=7)
        assets[key] = {'id':key,'file':'individual/'+dst.name,'width':im.width,'height':im.height,
            'anchor':anchor,'alphaBox':list(body),'scale':scale,'targetWorld':entry['targetWorldAlphaBox'],
            'actualWorld':actual,'sourceCrop':box,'sha256':sha(dst),'masterFile':receipt['file'],
            'masterSHA256':receipt['sha256'],'kind':'prop' if entry['transparent'] else 'texture',
            'art_source':'host_image','prompt':receipt['prompt']}
    write(ART / 'individual-assets.json', assets)
    audit = {'world':[WORLD,WORLD],'sourcePixelsPerWorld':PPU,
             'displayScale':read(REPORT/'before/assets/resources/data/maps/lost-desert.json')['scene']['displayScale'],
             'actorAndCameraSourceUnchanged':True,'items':[{k:a[k] for k in ['id','targetWorld','actualWorld','scale']}
             for a in assets.values() if a['kind']=='prop']}
    write(REPORT / 'scale-audit.json', audit)
    gallery = Image.new('RGB',(1600,6*310),(218,189,145))
    draw = ImageDraw.Draw(gallery)
    for i,(key,a) in enumerate(assets.items()):
        sprite = Image.open(ART/a['file']).convert('RGBA')
        sprite.thumbnail((370,265),Image.Resampling.LANCZOS)
        x,y=(i%4)*400,(i//4)*310
        gallery.paste(sprite,(x+(400-sprite.width)//2,y+5),sprite)
        draw.text((x+10,y+278),key,fill=(40,30,20))
    gallery.save(REPORT/'individual-assets.jpg',quality=94)
    print(json.dumps({'packed':len(assets),'originalSourcePixelsReused':0,'scaleAudit':audit['items']},ensure_ascii=False))


def masks():
    image = np.asarray(Image.open(ART/'approved-layout.png').convert('RGB')).astype(float)
    r,g,b=image.transpose(2,0,1)
    wet=(g>r*.98)&(b>r*.75)&(g>b*.9)&(r<185)&(b>85)
    wet=ndimage.binary_closing(wet,iterations=3)
    labels,n=ndimage.label(wet)
    sizes=np.bincount(labels.ravel())
    candidates=[i for i in range(1,n+1) if sizes[i]>250]
    components={i:np.column_stack(np.where(labels==i)).mean(axis=0)[::-1] for i in candidates}
    chosen=[]
    for center in [(957,291),(286,901),(580,236),(1051,740)]:
        ident=min((i for i in candidates if i not in chosen),key=lambda i:np.linalg.norm(components[i]-center))
        chosen.append(ident)
    wet=ndimage.binary_fill_holes(np.isin(labels,chosen))
    wet=ndimage.binary_opening(wet,iterations=1)
    wet=ndimage.gaussian_filter(wet.astype(float),2.4)>.48
    contours,_=cv2.findContours(wet.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    polygons=[]
    for contour in contours:
        if cv2.contourArea(contour)<250:
            continue
        pts=cv2.approxPolyDP(contour,1.7,True)[:,0,:].astype(float).tolist()
        for _ in range(3):
            pts=[q for u,v in zip(pts,pts[1:]+pts[:1])
                 for q in [[u[0]*.75+v[0]*.25,u[1]*.75+v[1]*.25],
                           [u[0]*.25+v[0]*.75,u[1]*.25+v[1]*.75]]]
        polygons.append(pts)
    assert len(polygons)==4,len(polygons)
    mask=Image.new('L',(REF*2,REF*2));dr=ImageDraw.Draw(mask)
    for poly in polygons:
        dr.polygon([(x*2,y*2) for x,y in poly],fill=255)
    mask=mask.resize((REF,REF),Image.Resampling.LANCZOS)
    mask.save(ART/'water-reference-mask.png')
    write(ART/'water-polygons.json',polygons)
    # Broad low-contrast sand material variation; never draw a road/path mask.
    soil=Image.new('L',(REF,REF));sd=ImageDraw.Draw(soil)
    for x,y,rx,ry in [(300,266,135,85),(615,536,130,110),(370,684,150,115),
                       (938,988,155,110),(721,1123,130,80),(124,447,90,80)]:
        sd.ellipse((x-rx,y-ry,x+rx,y+ry),fill=90)
    soil.filter(ImageFilter.GaussianBlur(30)).save(ART/'sand-variation-mask.png')
    print('Saved four approved semantic pond outlines; no concept RGB reused.')


def terrain():
    masks()
    entries=read(ART/'individual-assets.json');textures={}
    for key in ['sand','dust','water','shore']:
        textures[key]=np.asarray(Image.open(ART/entries[key]['file']).convert('RGB')).astype(np.float32)
    water=Image.open(ART/'water-reference-mask.png').convert('L')
    soil=Image.open(ART/'sand-variation-mask.png').convert('L')
    outer=water.filter(ImageFilter.MaxFilter(9))
    bank=np.maximum(np.asarray(outer,dtype=np.int16)-np.asarray(water,dtype=np.int16),0).astype('uint8')
    bank=Image.fromarray(bank).filter(ImageFilter.GaussianBlur(1.4))
    def material(key,x,y,w,h):
        a=textures[key];th,tw=a.shape[:2]
        xx=np.arange(x,x+w)%(tw*2);yy=np.arange(y,y+h)%(th*2)
        xx=np.where(xx<tw,xx,tw*2-1-xx);yy=np.where(yy<th,yy,th*2-1-yy)
        return a[yy[:,None],xx[None,:]]
    folder=ART/'terrain';folder.mkdir(exist_ok=True)
    chunks=[];overview=Image.new('RGB',(2000,2000))
    for y in range(0,SIZE,1024):
        for x in range(0,SIZE,1024):
            box=(x/F,y/F,(x+1024)/F,(y+1024)/F)
            rgb=material('sand',x,y,1024,1024).copy()
            for mask,key in [(soil,'dust'),(bank,'shore'),(water,'water')]:
                alpha=np.asarray(mask.transform((1024,1024),Image.Transform.EXTENT,box,Image.Resampling.BICUBIC),dtype=np.float32)[:,:,None]/255
                rgb=rgb*(1-alpha)+material(key,x,y,1024,1024)*alpha
            im=Image.fromarray(np.clip(np.rint(rgb),0,255).astype('uint8'))
            path=folder/f'ground-{x//1024}-{y//1024}.png';im.save(path,compress_level=6)
            chunks.append({'file':'terrain/'+path.name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(path)})
            overview.paste(im.resize((200,200),Image.Resampling.LANCZOS),(x//1024*200,y//1024*200))
        print('terrain row',y//1024+1,flush=True)
    overview.save(ART/'ground-overview.png');write(ART/'terrain-chunks.json',chunks)
    write(ART/'terrain-provenance.json',{'art_source':'host_image','runtimeConceptRGBPixels':0,
        'materials':['sand','dust','water','shore'],'sourceSize':[SIZE,SIZE],
        'processing':'Data-defined semantic pond outlines, low-contrast broad sand variation and mirrored native generated material tiling; no painted narrow paths.'})


def layout():
    assets=read(ART/'individual-assets.json');rng=np.random.default_rng(14116023);props=[];solids=[]
    water=Image.open(ART/'water-reference-mask.png').convert('L')
    def wet(x,y):
        return 0<=x<REF and 0<=y<REF and water.getpixel((int(x),int(y)))>64
    def add(key,x,y,role=None,factor=1,solid=True,layer='objects'):
        a=assets[key];scale=a['scale']*factor;anchor=a['anchor']
        ident=f'desert-{len(props):04d}'
        p={'id':ident,'assetId':key,'x':float(x*F),'y':float(y*F),'scale':float(scale),
           'pivot':[anchor[0]/a['width'],anchor[1]/a['height']], 'rotation':0,'depth':float(y*F),
           'layer':layer,'role':role or key,'referenceFoot':[float(x),float(y)]}
        props.append(p)
        w=a['actualWorld'][0]*factor;h=a['actualWorld'][1]*factor
        wx=x/REF*WORLD-WORLD/2;wy=WORLD/2-y/REF*WORLD
        if not solid:
            return p
        def ellipse(dx,dy,rx,ry):
            solids.append({'id':ident,'role':p['role'],'kind':'ellipse','center':[wx+dx,wy+dy],'radii':[rx,ry]})
        if key=='pyramid':
            rx,ry=w*.44,w*.23
            solids.append({'id':ident,'role':p['role'],'kind':'polygon',
                           'points':[[wx-rx,wy],[wx,wy+ry],[wx+rx,wy],[wx,wy-ry]]})
        elif key in ['gate','gate-broken']:
            # Distinct post feet leave the doorway physically traversable.
            ellipse(-w*.30,h*.035,w*.105,h*.065)
            ellipse(w*.30,-h*.035,w*.105,h*.065)
        elif key=='hut':
            ellipse(-w*.06,h*.015,w*.35,h*.18)
            ellipse(w*.40,-h*.14,.16,.16)
        elif key=='sphinx':ellipse(0,0,w*.43,h*.15)
        elif key=='tree':ellipse(0,0,max(.25,w*.11),max(.22,w*.075))
        elif key in ['column','obelisk']:ellipse(0,0,max(.25,w*.28),max(.22,w*.20))
        elif key in ['rock-large','rock-small','wall']:ellipse(0,0,w*.40,max(.30,h*.19))
        elif key.startswith('cactus'):ellipse(0,0,w*.23,max(.22,h*.10))
        elif key=='bones-large':ellipse(0,0,w*.32,max(.28,h*.10))
        return p
    # Approved drawing positions are preserved; object sizes come from the old
    # desert world measurements, never from the overall concept image pixels.
    for x,y,f in [(294,298,1),(171,226,.5),(440,264,.5)]:add('pyramid',x,y,factor=f)
    add('sphinx',617,560)
    for i,(x,y) in enumerate([(406,326),(539,473),(624,433),(472,535),(748,511),
                              (521,614),(765,614),(581,691),(724,735),(612,740)]):
        add('gate-broken' if i in [2,5,7] else 'gate',x,y)
    for x,y in [(552,692),(673,733),(581,605),(770,617),(661,430),(510,689),
                (886,992),(780,1004),(1024,1009),(927,1076)]:add('column',x,y)
    for x,y in [(341,608),(248,651),(415,664),(234,732),(355,744),(454,776),(459,824)]:add('hut',x,y)
    for x,y in [(932,873),(849,919),(1006,932),(805,997),(922,1018),(1082,1009),(861,1091)]:add('obelisk',x,y)
    for x,y in [(518,211),(652,112),(721,283),(795,301),(1007,204),(1134,120),
                (1116,274),(859,400),(1090,392),(156,460),(132,727),(198,810),
                (309,823),(172,884),(197,991),(332,1017),(1032,778),(1096,760),
                (730,1100),(791,1185),(177,1067),(643,251),(1138,465)]:
        if not wet(x,y):add('tree',x,y)
    for x,y in [(384,165),(1035,536),(153,1012),(618,963)]:add('bones-large',x,y)
    for cx,cy in [(624,134),(1136,436),(352,450),(91,615),(810,545),(1117,641),
                  (617,805),(807,1160),(332,1121),(133,1130),(1100,1110)]:
        for i in range(4):
            x=cx+(i-1.5)*14;y=cy+math.sin(i*1.4)*6
            if not wet(x,y):add('rock-large' if i%2 else 'rock-small',x,y)
    # The generated wall is a multi-rock section. Match its stone height,
    # crop/repeat by length on horizontal borders; natural crags form the sides.
    wall_step=assets['wall']['actualWorld'][0]*REF/WORLD*.88
    for i in [0,2]:
        for t in np.linspace(42,REF-42,math.ceil((REF-84)/wall_step)+1):
            x,y=[(t,38),(REF-38,t),(REF-t,REF-38),(38,REF-t)][i]
            add('wall',x,y,role='border-wall')
    for i in [1,3]:
        for j,t in enumerate(np.linspace(42,REF-42,77)):
            x,y=[(t,38),(REF-38,t),(REF-t,REF-38),(38,REF-t)][i]
            add('rock-large' if j%3 else 'rock-small',x,y,role='border-wall',factor=1 if j%3 else 1.4)
    for x,y in [(574,470),(424,537),(699,535),(655,605),(381,666),(250,719)]:add('brazier',x,y,solid=False)
    for x,y in [(788,706),(450,783),(353,624),(652,431),(548,777),(948,1048)]:add('pot',x,y,solid=False)
    for cx,cy,n in [(612,625,24),(672,733,12),(335,675,9),(935,1008,12)]:
        for _ in range(n):add('paving',cx+rng.uniform(-32,32),cy+rng.uniform(-20,20),solid=False,layer='rear')
    # Dense enough for regular gameplay views, but no rows/road borders.
    accepted=[]
    for _ in range(7000):
        if len(accepted)>=1180:break
        x,y=rng.uniform(65,REF-65,2)
        if wet(x,y):continue
        wx=x/REF*WORLD-80;wy=80-y/REF*WORLD
        if any(s['kind']=='ellipse' and ((wx-s['center'][0])/(s['radii'][0]+.7))**2+
               ((wy-s['center'][1])/(s['radii'][1]+.5))**2<1 for s in solids):continue
        if any((x-a)**2+(y-b)**2<7.5**2 for a,b in accepted):continue
        key=rng.choice(['dry-grass','rock-small','cactus-branch','cactus-round','bones-small'],p=[.57,.13,.11,.13,.06])
        # Low decorative rocks/tufts reuse the generated master at native downscale.
        factor=float(rng.choice([.35,.5,.65])) if key=='rock-small' else 1
        add(key,x,y,factor=factor,solid=key in ['cactus-branch','cactus-round'],
            layer='rear' if key in ['dry-grass','bones-small'] else 'objects')
        accepted.append((x,y))
    write(ART/'placements.json',props);write(ART/'footprints.json',solids)
    write(REPORT/'layout-audit.json',{'placements':len(props),'independentSpriteTypes':len({p['assetId'] for p in props}),
         'nativePixelsPerWorld':PPU,'sourceWorld':[SIZE,SIZE],'actorScaleUnchanged':True,
         'propRotationMax':max(abs(p['rotation']) for p in props),'conceptRGBReused':0,
         'counts':dict(collections.Counter(p['assetId'] for p in props))})
    print(json.dumps({'placements':len(props),'physicalBases':len(solids)}))


def safe_grid(grid,radius=RADIUS):
    safe=grid.copy();extent=math.ceil(radius/CELL+.5)
    for dr in range(-extent,extent+1):
        for dc in range(-extent,extent+1):
            if (max(0,abs(dc)-.5)*CELL)**2+(max(0,abs(dr)-.5)*CELL)**2>=radius*radius-1e-9:continue
            shift=np.zeros_like(grid)
            ra=max(0,-dr);rb=min(GRID,GRID-dr);ca=max(0,-dc);cb=min(GRID,GRID-dc)
            shift[ra:rb,ca:cb]=grid[ra+dr:rb+dr,ca+dc:cb+dc]
            safe &= shift
    return safe


LANDMARKS=[('pyramid-front',296,337),('pyramid-west',155,262),('north-small-pool',570,268),
 ('oasis-northwest',852,265),('oasis-south',955,419),('sphinx-front',617,591),
 ('central-gate',623,458),('west-camp-upper',340,650),('west-camp-lower',383,796),
 ('southwest-oasis-north',278,821),('southwest-oasis-south',292,1029),
 ('east-small-pool',1055,784),('obelisk-court',936,973),('obelisk-front',938,1121),
 ('south-open-sand',633,1111),('west-perimeter',85,783),('east-perimeter',1167,875)]


def collision():
    mask=Image.open(ART/'water-reference-mask.png').resize((GRID*2,GRID*2),Image.Resampling.LANCZOS)
    draw=ImageDraw.Draw(mask)
    def pix(x,y):return ((x+80)/CELL*2,(80-y)/CELL*2)
    for s in read(ART/'footprints.json'):
        if s['kind']=='ellipse':
            x,y=s['center'];rx,ry=s['radii'];draw.ellipse((*pix(x-rx,y+ry),*pix(x+rx,y-ry)),fill=255)
        else:draw.polygon([pix(x,y) for x,y in s['points']],fill=255)
    pixels=np.asarray(mask.resize((GRID,GRID),Image.Resampling.BOX))>100
    rr,cc=np.indices((GRID,GRID));xx=-80+(cc+.5)*CELL;yy=80-(rr+.5)*CELL
    pixels[(abs(xx)>72.8)|(abs(yy)>72.8)]=True
    seal_path=ART/'review-sliver-seals.json'
    for row,col in read(seal_path) if seal_path.exists() else []:pixels[row,col]=True
    grid=~pixels;closed=[]
    for iteration in range(5):
        safe=safe_grid(grid);labels,n=ndimage.label(safe,structure=ndimage.generate_binary_structure(2,1))
        sizes=np.bincount(labels.ravel());sizes[0]=0
        if n<=1:break
        largest=int(np.argmax(sizes));other=(labels!=0)&(labels!=largest)
        ids=np.column_stack(np.where(other));closed.extend(ids.tolist());grid[other]=False
    safe=safe_grid(grid);labels,n=ndimage.label(safe,structure=ndimage.generate_binary_structure(2,1));assert n==1,n
    coords=np.column_stack(np.where(safe))
    points=np.column_stack([-80+(coords[:,1]+.5)*CELL,80-(coords[:,0]+.5)*CELL])
    enemy_coords=np.column_stack(np.where(safe_grid(grid,.75)))
    enemy_points=np.column_stack([-80+(enemy_coords[:,1]+.5)*CELL,80-(enemy_coords[:,0]+.5)*CELL])
    def nearest(x,y,enemy=False):
        use=enemy_points if enemy else points
        q=use[np.argmin(np.sum((use-[x,y])**2,axis=1))]
        return {'x':float(q[0]),'y':float(q[1])}
    m=read(REPORT/'before/assets/resources/data/maps/lost-desert.json')
    spawn_records=[]
    for k,v in list(m.items()):
        if k=='heroSpawn' or k.endswith('Spawns'):
            old=[v] if k=='heroSpawn' else v;values=[]
            for q in old:
                desired={axis:q[axis]*WORLD/256 for axis in ['x','y']}
                new={**q,**nearest(desired['x'],desired['y'],k!='heroSpawn')};values.append(new)
                spawn_records.append({'key':k,'old':q,'desired':desired,'new':new,
                    'clearanceAdjustment':math.hypot(new['x']-desired['x'],new['y']-desired['y'])})
            m[k]=values[0] if k=='heroSpawn' else values
    landmarks=[{'name':name,'source':[x,y],'world':nearest(x/REF*WORLD-80,80-y/REF*WORLD)} for name,x,y in LANDMARKS]
    write(ART/'landmarks.json',landmarks)
    write(ART/'spawn-remap.json',spawn_records)
    write(ART/'map-gameplay-base.json',m)
    write(ART/'collision-grid.json',{'columns':GRID,'rows':GRID,'cellWidth':CELL,'cellHeight':CELL,
        'originX':-80,'originY':80,'passable':[''.join('1' if c else '0' for c in row) for row in grid]})
    Image.fromarray((~grid).astype('uint8')*255).save(ART/'collision-materials.png')
    write(REPORT/'collision-audit.json',{'grid':[GRID,GRID],'actorRadius':RADIUS,
         'connectedSafeCells':int(safe.sum()),'safeComponents':n,'closedDecorativeSlivers':closed,
         'footprints':len(read(ART/'footprints.json')),'landmarks':len(landmarks),
         'spawnCountPreserved':True,'spawns':spawn_records})
    print(json.dumps({'connectedSafeCells':int(safe.sum()),'closedSliverCells':len(closed),'landmarks':len(landmarks)}))


def preview():
    assets=read(ART/'individual-assets.json');props=read(ART/'placements.json')
    im=Image.open(ART/'ground-overview.png').convert('RGBA');s=2000/SIZE
    @lru_cache(maxsize=1024)
    def sprite(key,w,h):
        return Image.open(ART/assets[key]['file']).convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
    for p in sorted(props,key=lambda p:(p['layer']!='rear',p['depth'])):
        a=assets[p['assetId']];w=max(1,round(a['width']*p['scale']*s));h=max(1,round(a['height']*p['scale']*s))
        im.alpha_composite(sprite(p['assetId'],w,h),(round(p['x']*s-w*p['pivot'][0]),round(p['y']*s-h*p['pivot'][1])))
    im.save(REPORT/'map-overview.png');shutil.copy2(REPORT/'map-overview.png',OUTPUT/'map-overview.png')
    ref=Image.open(ART/'approved-layout.png').convert('RGB').resize((900,900),Image.Resampling.LANCZOS)
    compare=Image.new('RGB',(1800,940),(219,190,146));compare.paste(ref,(0,40));compare.paste(im.convert('RGB').resize((900,900),Image.Resampling.LANCZOS),(900,40))
    draw=ImageDraw.Draw(compare);draw.text((12,12),'APPROVED DESIGN',fill='black');draw.text((912,12),'INDEPENDENT SPRITES / ORIGINAL DESERT WORLD SCALE',fill='black')
    compare.save(REPORT/'layout-comparison.jpg',quality=95)
    print('Saved native-resolution independent-sprite overview.')


def assemble():
    terrain()
    layout()
    collision()
    preview()


def candidate():
    assets=read(ART/'individual-assets.json');props=read(ART/'placements.json');chunks=read(ART/'terrain-chunks.json')
    runtime={key:{'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':a['sha256']}
             for key,a in assets.items() if a['kind']=='prop'}
    floor=[{'texture':f'maps/{REV}/'+Path(c['file']).stem,**{k:c[k] for k in ['x','y','width','height','sha256']}} for c in chunks]
    m=read(ART/'map-gameplay-base.json');m.update(revision=REV,width=WORLD,height=WORLD)
    m['collisionGrid']=read(ART/'collision-grid.json')
    m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':read(REPORT/'before/assets/resources/data/maps/lost-desert.json')['scene']['displayScale'],
        'background':[207,162,104],'floorChunks':floor,'assets':runtime,
        'props':[{k:v for k,v in q.items() if k not in ['id','referenceFoot']} for q in props],
        'sourceMapId':REV,'registrySha256':sha(ART/'placements.json'),
        'scaleBasis':{'sceneSourcePixelsPerWorldUnit':PPU,'revision':REV,'policy':'New individually generated masters; old desert alpha-bound world dimensions and original scene/actor/camera scale retained.'}}
    write(ART/'candidate-map.json',m)
    print('Saved reviewable candidate map; runtime unchanged.')


def bundle():
    candidate()
    m=read(ART/'candidate-map.json');assets=read(ART/'individual-assets.json');props=read(ART/'placements.json');bundle_size=1280;ppu=bundle_size/WORLD;factor=SIZE/bundle_size
    Image.open(ART/'ground-overview.png').resize((bundle_size,bundle_size),Image.Resampling.LANCZOS).save(ART/'ground-bundle.png')
    objects=[]
    for p in props:
        a=assets[p['assetId']];anchor=[p['pivot'][0]*a['width'],p['pivot'][1]*a['height']]
        objects.append({'id':p['id'],'prop':p['assetId'],'x':p['x']/factor,'y':p['y']/factor,'scale':p['scale']/factor,
            'anchor_px':anchor,'sortY':p['depth']/factor,'layer':'props','solid':False,
            'occupant_policy':'static_back' if p['layer']=='rear' else 'y_sort'})
    d={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'迷失沙漠独立贴片审阅版',
       'world':{'width':bundle_size,'height':bundle_size,'unit':'px'},'tile_size':2,
       'layers':[{'name':'ground','kind':'image','image':'ground-bundle.png','sha256':sha(ART/'ground-bundle.png')},{'name':'props','kind':'objects'}],
       'props':{key:{'image':a['file'],'sha256':a['sha256'],'anchor_px':a['anchor'],'solid':False,'occupant_policy':'y_sort'}
                for key,a in assets.items() if a['kind']=='prop'},'objects':objects,
       'collision':{'actorRadius':RADIUS*ppu,'ySquash':1},
       'material_map':{'image':'collision-materials.png','sha256':sha(ART/'collision-materials.png'),
          'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
       'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+80)*ppu,'y':(80-m['heroSpawn']['y'])*ppu}],
       'anchors':{z['name']:{'point':[(z['world']['x']+80)*ppu,(80-z['world']['y'])*ppu],
                           'slots':[[(z['world']['x']+80)*ppu,(80-z['world']['y'])*ppu]]} for z in read(ART/'landmarks.json')},
       'portals':[],'interactions':[],'art_source':'host_image'}
    write(ART/'map-bundle.json',d)
    print('Saved standard review bundle with seventeen reachable landmark anchors.')


def install():
    assert not (ART/'registration.json').exists(),'One-shot installation; never overwrite a completed revision.'
    assert MAP.read_bytes()==(REPORT/'before/assets/resources/data/maps/lost-desert.json').read_bytes(),'Concurrent desert map edit: inspect before installation.'
    assets=read(ART/'individual-assets.json');props=read(ART/'placements.json');chunks=read(ART/'terrain-chunks.json')
    RUN.mkdir(parents=True,exist_ok=True);meta(RUN);runtime={};floor=[]
    for key,a in assets.items():
        if a['kind']=='texture':continue
        dest=RUN/(key+'.png');shutil.copy2(ART/a['file'],dest);meta(dest)
        runtime[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
    for c in chunks:
        dest=RUN/Path(c['file']).name;shutil.copy2(ART/c['file'],dest);meta(dest)
        floor.append({'texture':f'maps/{REV}/{dest.stem}',**{k:c[k] for k in ['x','y','width','height','sha256']}})
    m=read(ART/'candidate-map.json')
    assert m['scene']['assets']==runtime and m['scene']['floorChunks']==floor
    write(MAP,m)
    ledger=read(ART/'generation-ledger.json')
    reg={'revision':REV,'status':'installed; QA pending','mapId':'lostDesert','name':m['name'],
         'worldSize':[WORLD,WORLD],'sourceSize':[SIZE,SIZE],'pixelsPerWorld':PPU,'displayScale':m['scene']['displayScale'],
         'generationCalls':len(ledger),'successfulCalls':sum(e['status']=='success' for e in ledger),
         'apiCalls':0,'cliCalls':0,'art_source':'host_image','individualMasters':len(assets),
         'independentPlacements':len(props),'groundChunks':len(floor),
         'runtimeTextures':{q.relative_to(ROOT).as_posix():sha(q) for q in RUN.glob('*.png')},
         'runtimeConceptRGBPixels':0,'wholeMapPictureRuntimeTextures':0,'originalTopHeroesTextureReuse':0,
         'scaleAudit':read(REPORT/'scale-audit.json'),'landmarks':read(ART/'landmarks.json'),
         'spawnRemap':read(ART/'spawn-remap.json'),'runtimeTsChanges':0,'runtimeCatalogChanges':0,
         'enemyEconomyPolicy':'Preserve all current species, spawn counts, IDs, stats, skills and drop rules. Only remap existing positions into the compact new collision geometry.'}
    write(ART/'registration.json',reg)
    active=read(ROOT/'art-source/maps/lost-desert-active.json')
    write(ART/'previous-active.json',active)
    write(ROOT/'art-source/maps/lost-desert-active.json',{**active,'revision':REV,'source':f'art-source/maps/{REV}/registration.json',
        'recipe':f'art-source/maps/{REV}/map-gameplay-base.json','tool':'tools/lost-desert-individual.py','supersedes':active['revision'],
        'worldSize':[WORLD,WORLD],'artPolicy':'Only newly generated independent desert art, zero old Top Heroes or concept RGB reuse.'})
    concept=read(ROOT/'art-source/maps/lost-desert-concept-active.json');concept.update(installedAs=REV,installationSource=f'art-source/maps/{REV}/registration.json')
    write(ROOT/'art-source/maps/lost-desert-concept-active.json',concept)
    print(json.dumps({'installed':REV,'textures':len(reg['runtimeTextures']),'props':len(props),'world':[WORLD,WORLD]}))


def verify():
    reg=read(ART/'registration.json');m=read(MAP);old=read(REPORT/'before/assets/resources/data/maps/lost-desert.json')
    assert m['id']==old['id']=='lostDesert' and m['width']==m['height']==160
    counts=collections.Counter(p['assetId'] for p in m['scene']['props'])
    for key,value in [('pyramid',3),('sphinx',1),('hut',7),('obelisk',7)]:assert counts[key]==value,key
    assert m['scene']['displayScale']==old['scene']['displayScale']
    for k,v in old.items():
        if k not in ['revision','width','height','scene','collisionGrid','heroSpawn'] and not k.endswith('Spawns'):
            assert m[k]==v,k
        if k.endswith('Spawns'):assert len(m[k])==len(v),k
    assert CAT.read_bytes()==(REPORT/'before/assets/resources/data/map-catalog.json').read_bytes(),'Preserve catalog; inspect concurrent changes.'
    for name in ['DemoGame.ts','SharedMapScene.ts','Battle.ts','MapCatalog.ts']:
        assert (ROOT/'assets/scripts'/name).read_bytes()==(REPORT/'before/assets/scripts'/name).read_bytes(),name
    baseline=read(REPORT/'assets-before.json');old_hashes=set(baseline.values())
    for path,h in reg['runtimeTextures'].items():
        assert sha(ROOT/path)==h,path
        assert h not in old_hashes,'Original runtime art reused: '+path
    assert all(a['texture'].startswith(f'maps/{REV}/') for a in list(m['scene']['assets'].values())+m['scene']['floorChunks'])
    write(REPORT/'verification.json',{'passed':True,'world':[160,160],'newRuntimePNGCount':len(reg['runtimeTextures']),
          'sourceActorAndCameraCodeUnchanged':True,'sceneScaleUnchanged':True,'enemyCountsAndEconomicDataPreserved':True,
          'oldRuntimeArtReuse':0,'conceptRGBReuse':0})
    print('PASS source/data/new-art verification')


def compiled():
    reg=read(ART/'registration.json');build=Path(os.environ.get('DESERT_BUILD_ROOT',ROOT/'build/web-desktop'))
    native={q.name:q for q in (build/'assets/resources/native').rglob('*.png')}
    for rel,h in reg['runtimeTextures'].items():
        data=read(str(ROOT/rel)+'.meta');ids=[data['uuid']]+[v['uuid'] for v in data['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),rel
    uid=read(str(MAP)+'.meta')['uuid'];assert read(build/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]==read(MAP)
    maps=[read(q) for q in (build/'assets').rglob('*.js.map')]
    for name in ['DemoGame.ts','SharedMapScene.ts','Battle.ts','MapCatalog.ts']:
        text=(ROOT/'assets/scripts'/name).read_text('utf-8').replace('\r\n','\n')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==text for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
    write(REPORT/'compiled.json',{'passed':True,'build':str(build),'textures':len(reg['runtimeTextures']),'completeMapSources':4})
    print('PASS compiled PNGs, JSON and full map TS sources')


def http_verify():
    reg=read(ART/'registration.json');build=Path(os.environ.get('DESERT_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('DESERT_QA_URL','http://127.0.0.1:9400/')
    native={q.name:q for q in (build/'assets/resources/native').rglob('*.png')};items=[]
    for rel,h in reg['runtimeTextures'].items():
        data=read(str(ROOT/rel)+'.meta');ids=[data['uuid']]+[v['uuid'] for v in data['subMetas'].values()]
        q=next(native[uid+'.png'] for uid in ids if uid+'.png' in native);items.append((q.relative_to(build).as_posix(),h))
    uid=read(str(MAP)+'.meta')['uuid'];q=build/'assets/resources/import'/uid[:2]/(uid+'.json');items.append((q.relative_to(build).as_posix(),sha(q)))
    def check(item):
        rel,h=item
        with urlopen(base+rel,timeout=30) as response:assert hashlib.sha256(response.read()).hexdigest()==h,rel
    with ThreadPoolExecutor(max_workers=10) as pool:list(pool.map(check,items))
    write(REPORT/'http-validation.json',{'passed':True,'base':base,'items':len(items)})
    print('PASS HTTP SHA',len(items))


def scope():
    before=read(REPORT/'assets-before.json');now={q.relative_to(ROOT).as_posix():sha(q) for q in (ROOT/'assets').rglob('*') if q.is_file()}
    own='assets/resources/data/maps/lost-desert.json';prefix=f'assets/resources/maps/{REV}'
    changed=[k for k,v in before.items() if k in now and now[k]!=v];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now))
    result={'ownChanged':[k for k in changed if k==own],
         'ownAdded':[k for k in added if k==prefix+'.meta' or k.startswith(prefix+'/')],
         'concurrentChangedPreserved':[k for k in changed if k!=own],
         'concurrentAddedPreserved':[k for k in added if k!=prefix+'.meta' and not k.startswith(prefix+'/')],
         'deleted':deleted,'oldPNGsUnchanged':sum(k.endswith('.png') and now.get(k)==v for k,v in before.items())}
    assert result['ownChanged']==[own] and not deleted
    write(REPORT/'scope.json',result)
    print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in result.items()}))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['pack','masks','terrain','layout','collision','preview','assemble','candidate','bundle','install','verify','compiled','http_verify','scope'])
    action=parser.parse_args().action
    if (ART/'registration.json').exists() and action in ['pack','masks','terrain','layout','collision','preview','assemble','candidate','bundle']:
        raise SystemExit('Installed art/data are frozen; use a new revision for future production changes.')
    globals()[action]()

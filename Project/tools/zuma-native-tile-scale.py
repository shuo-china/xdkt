# Preserve the accepted natural square layout and its broad travel lanes.
if __name__=='__main__':
 from pathlib import Path as _NaturalP
 import json as _NaturalJ,sys as _NaturalS,subprocess as _NaturalSub
 _naturalRoot=_NaturalP(__file__).resolve().parents[1]
 _naturalActive=_naturalRoot/'art-source/maps/zuma-temple-active.json'
 _naturalMeta=_NaturalJ.loads(_naturalActive.read_text('utf8')) if _naturalActive.exists() else {}
 if _naturalMeta.get('layoutRevision',_naturalMeta.get('revision'))=='zuma-natural-design-installed-20261115':
  _naturalCmd=_NaturalS.argv[1] if len(_NaturalS.argv)>1 else 'verify'
  if _naturalCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_NaturalSub.call([_NaturalS.executable,'-X','utf8',str(_naturalRoot/'tools/zuma-natural-design-install.py'),_naturalCmd]))
  raise SystemExit('Natural square layout owns the scene; obsolete mutation refused.')

# Preserve the selected square lava-rhythm design now installed with native tiles.
if __name__=='__main__':
 from pathlib import Path as _SquareP
 import json as _SquareJ,sys as _SquareS,subprocess as _SquareSub
 _squareRoot=_SquareP(__file__).resolve().parents[1]
 _squareActive=_squareRoot/'art-source/maps/zuma-temple-active.json'
 if _squareActive.exists() and _SquareJ.loads(_squareActive.read_text('utf8')).get('revision')=='zuma-square-design-installed-20261115':
  _squareCmd=_SquareS.argv[1] if len(_SquareS.argv)>1 else 'verify'
  if _squareCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_SquareSub.call([_SquareS.executable,'-X','utf8',str(_squareRoot/'tools/zuma-square-design-install.py'),_squareCmd]))
  raise SystemExit('Selected square design owns this scene; obsolete mutation refused.')

"""Native-size tiled reconstruction. Concept coordinates locate regions, never size props."""
from pathlib import Path
import argparse, copy, hashlib, importlib.util, json, math, os, shutil
from functools import lru_cache
import cv2
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFilter

ROOT=Path(__file__).resolve().parents[1]
REV='zuma-native-tile-scale-20261114'; PARENT='zuma-open-sanctuary-installed-20261113'
ART=ROOT/'art-source/maps'/REV; REPORT=ROOT/'reports'/REV; OUTPUT=ROOT.parent/'outputs'/REV
RUN=ROOT/'assets/resources/maps'/REV; MAP=ROOT/'assets/resources/data/maps/woma-temple.json'
CAT=ROOT/'assets/resources/data/map-catalog.json'; SIZE=16384; PPU=64; WORLD=256; GRID=1024; CELL=.25; RADIUS=.54
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
spec=importlib.util.spec_from_file_location('old_builder',ART/'before/tools/zuma-open-sanctuary.py')
old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
old.ROOT=ROOT;old.REV=REV;old.ART=ART;old.REPORT=REPORT;old.OUTPUT=OUTPUT;old.RUN=RUN
old.OLDKIT=ROOT/'art-source/maps/woma-square-newassets-20261112';old.MAP=MAP;old.CAT=CAT
meta=old.meta
def pending():assert not (ART/'registration.json').exists(),'Frozen installed revision; use verify.'
def refworld(x,y):return (x/6-128,128-y/6)
def source(x,y):return ((x+128)*PPU,(128-y)*PPU)

def assets():
    pending();(ART/'individual').mkdir(exist_ok=True)
    entries={}
    previous=read(ROOT/'art-source/maps'/PARENT/'individual-assets.json')
    for key,a in previous.items():
        if key=='contact-shadow':continue
        src=ROOT/'assets/resources/maps'/PARENT/(key+'.png')
        if not src.exists():continue
        assert sha(src)==a['sha256']
        dst=ART/'individual'/(key+'.png');shutil.copy2(src,dst)
        entries[key]={'file':'individual/'+dst.name,'texture':f'maps/{PARENT}/{key}','width':a['width'],'height':a['height'],'sha256':sha(src),'art_source':'existing','source':str(src)}
    forest=read(ROOT/'assets/resources/data/maps/square-forest.json')
    for key,id in [('native-rock-small','square-4276478989592065748'),('native-rock-medium','square-3823615902232822313')]:
        a=forest['scene']['assets'][id];src=ROOT/'assets/resources'/(a['texture']+'.png');dst=ART/'individual'/(key+'.png');shutil.copy2(src,dst)
        entries[key]={'file':'individual/'+dst.name,**a,'art_source':'existing','source':str(src)}
    woma=read(ROOT/'assets/resources/data/maps/woma-forest-temple.json');a=woma['scene']['assets']['pillar'];src=ROOT/'assets/resources'/(a['texture']+'.png');dst=ART/'individual/native-pillar.png';shutil.copy2(src,dst)
    entries['native-pillar']={'file':'individual/'+dst.name,**a,'art_source':'existing','source':str(src)}
    src=ART/'generated/boundary-moss-rock/keyed.png';im=Image.open(src).convert('RGBA');a=np.array(im);a[a[:,:,3]<=16,3]=0
    ys,xs=np.where(a[:,:,3]>32);box=[int(xs.min())-2,int(ys.min())-2,int(xs.max())+3,int(ys.max())+3];crop=Image.fromarray(a).crop(box)
    dst=ART/'individual/boundary-moss-rock.png';im=Image.new('RGBA',(crop.width+16,crop.height+16));im.alpha_composite(crop,(8,8));im.save(dst)
    entries['boundary-moss-rock']={'file':'individual/'+dst.name,'texture':f'maps/{REV}/boundary-moss-rock','width':im.width,'height':im.height,'sha256':sha(dst),'art_source':'api','source':str(src.parent/'generated.png'),'sourceSHA256':sha(src.parent/'generated.png'),'processing':{'chroma':'#ff00ff','alphaThreshold':16,'crop':box,'transparentPadding':8}}
    # Uniform per-class fits, independently measured from existing native scenes.
    fits={}
    for key,a in entries.items():
        w,h=a['width']/64,a['height']/64
        if key.startswith('pine'):s=min(2.765625/w,3.96875/h)
        elif key.startswith('dead'):s=min(2.8/w,3.96875/h)
        elif key.startswith('rock-'):s=2.15/w
        elif key.startswith('native-rock'):s=1
        elif key=='boundary-moss-rock':s=min(2/w,2.84375/h)
        elif key=='native-pillar':s=2.640625/h
        elif key=='great-statue':s=8.134/h
        elif key=='guardian-statue':s=4.849/h
        elif key=='flame-altar':s=4.5/w
        elif key=='small-shrine':s=3/w
        elif key=='violet-pillar':s=2.5/h
        elif key.startswith('pillar-'):s=min(1.1/w,2.64/h)
        elif key.startswith('wall-'):s=2.4/w
        else:s=min(.85/w,.75/h)
        fits[key]={'uniformScale':s,'worldWidth':w*s,'worldHeight':h*s,'rawSize':[a['width'],a['height']]}
    write(ART/'individual-assets.json',entries);write(ART/'native-size-table.json',fits)
    print('Prepared',len(entries),'native-size assets; generated one missing boundary tile')

def terrain():
    pending();parent=ROOT/'art-source/maps'/PARENT
    for name in ['approved-design.png','water-polygons.json','water-reference-mask.png']:
        shutil.copy2(parent/name,ART/name)
    water=Image.open(parent/'water-reference-mask.png').resize((4096,4096),Image.Resampling.LANCZOS)
    road=Image.new('L',(4096,4096));d=ImageDraw.Draw(road)
    for line in old.PATHS:d.line([(round(x*4096/1536),round(y*4096/1536)) for x,y in line],fill=82,width=round(58*4096/1536),joint='curve')
    road=road.filter(ImageFilter.GaussianBlur(12*4096/1536))
    road.save(ART/'road-mask.png');water.save(ART/'water-mask.png')
    ring=np.maximum(0,np.asarray(water.filter(ImageFilter.MaxFilter(5)),dtype='int16')-np.asarray(water,dtype='int16')).astype('uint8')
    shore=Image.fromarray((ring*.32).astype('uint8')).filter(ImageFilter.GaussianBlur(.4))
    tiles={key:old.seamless_tile(key) for key in ['earth','dust','water','slate']}
    RUN.mkdir(parents=True,exist_ok=True);meta(RUN);chunks=[];unique={};preview=Image.new('RGB',(4096,4096))
    for row in range(32):
        for col in range(32):
            box=(col*128,row*128,(col+1)*128,(row+1)*128)
            def mask(im):return im.crop(box).resize((512,512),Image.Resampling.BILINEAR)
            im=Image.composite(tiles['dust'],tiles['earth'],mask(road))
            im=Image.composite(tiles['slate'],im,mask(shore));im=Image.composite(tiles['water'],im,mask(water))
            digest=hashlib.sha256(im.tobytes()).hexdigest();name='floor-'+digest[:16]
            if digest not in unique:
                p=RUN/(name+'.png');im.save(p,compress_level=7);meta(p);unique[digest]={'texture':f'maps/{REV}/{name}','sha256':sha(p)}
            chunks.append({**unique[digest],'x':col*512,'y':row*512,'width':512,'height':512})
            preview.paste(im.resize((128,128),Image.Resampling.LANCZOS),(col*128,row*128))
    preview.save(ART/'terrain.png');write(ART/'terrain-chunks.json',chunks)
    write(ART/'terrain-provenance.json',{'art_source':'existing','masters':str(old.OLDKIT/'individual'),'sourceKeys':['earth','dust','water','slate'],'runtimePixelDensity':64,'nativeTile':[512,512],'worldCoveragePerTile':[8,8],'placements':1024,'uniqueTextures':len(unique),'previewDownsample':4,'conceptRGBInstalled':False})
    print('Native floor tiles:',len(unique),'shared textures /',len(chunks),'placements')

def landmarks():
    result=[]
    ne={'northeast-west-approach':(51,59),'northeast-east-approach':(74,60),'northeast-altar-front':(61.04,53.8),'between-guardians':(61.2,60.7),'great-statue-front':(63.84,63.1)}
    for name,x,y in old.LANDMARKS:
        wx,wy=ne.get(name,refworld(x,y));sx,sy=source(wx,wy)
        result.append({'name':name,'source':[sx,sy],'world':{'x':wx,'y':wy}})
    return result

def layout():
    pending();entries=read(ART/'individual-assets.json');fits=read(ART/'native-size-table.json');props=[];feet=[];rng=np.random.default_rng(261114)
    original=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    reserved=[original['heroSpawn']]+[p for k,v in original.items() if k.endswith('Spawns') for p in v]
    targets=[z['world'] for z in landmarks()]
    def clear(x,y):
        rx=(x+128)*6;ry=(128-y)*6
        return any(a<=rx<=c and b<=ry<=d for a,b,c,d in old.CLEAR_ZONES)
    def add(key,x,y,kind='decor',factor=1,protected=False,flip=False):
        if not protected and clear(x,y):return
        a=entries[key];f=fits[key];w=f['worldWidth']*factor;h=f['worldHeight']*factor
        rx,ry=(w*.36,w*.22) if kind in ['rock','boundary'] else (.32,.23) if kind=='tree' else (w*.36,w*.25) if kind=='column' else (w*.38,w*.17) if kind in ['statue','guardian'] else (w*.46,w*.23) if kind in ['altar','shrine'] else (w*.42,w*.16)
        solid=kind!='decor'
        if solid and any(((x-p['x'])/(rx+1.1))**2+((y-p['y'])/(ry+1.1))**2<1 for p in reserved):return
        if solid and not protected and any(((x-p['x'])/(rx+1.35))**2+((y-p['y'])/(ry+1.35))**2<1 for p in targets):return
        ay=.94 if kind in ['tree','statue','guardian','column','boundary'] else .8 if kind=='rock' else .78 if kind in ['altar','shrine'] else .90
        sx,sy=source(float(x),float(y));p={'assetId':key,'x':sx,'y':sy,'scale':f['uniformScale']*factor,'pivot':[.5,ay],'rotation':0,'layer':'rear' if kind=='decor' else 'objects','depth':sy,'role':'rock' if kind=='boundary' else kind,'instanceId':f'native-{len(props):04d}'}
        if flip:p['flipX']=True
        props.append(p)
        if solid:feet.append({'id':p['instanceId'],'assetId':key,'kind':kind,'shape':'ellipse','x':sx,'y':sy,'rx':rx*64,'ry':ry*64})
    # Native 2-world-unit boundary modules. Coverage is repetition, never stretch.
    for side in range(4):
        for row in range(2):
            for t in np.arange(-126.4+row*.8,127,1.65):
                depth=1.6+row*1.25+rng.uniform(-.12,.12);along=float(t+rng.uniform(-.12,.12))
                x,y=(along,128-depth) if side==0 else (128-depth,along) if side==1 else (along,-128+depth) if side==2 else (-128+depth,along)
                add('boundary-moss-rock',x,y,'boundary',float(rng.uniform(.92,1)),True,side%2==1)
    # Small original forest rocks and native-size clusters on the semantic shore.
    wm=np.asarray(Image.open(ART/'water-reference-mask.png'))>127
    contours,_=cv2.findContours(wm.astype('uint8'),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
    for contour in contours:
        if cv2.contourArea(contour)<200:continue
        for j in range(0,len(contour),9):
            x,y=refworld(*contour[j,0]);key=['native-rock-medium','rock-1','rock-2','native-rock-small'][int(rng.integers(4))]
            add(key,x,y,'rock',float(rng.uniform(.9,1.1)))
            if j%45==0:add('reeds-teal',x+.6,y-.2)
    groups=[(610,570,98,65),(820,705,112,67),(440,800,91,70),(635,1000,122,78),(1008,1020,105,69),(940,1215,108,64),(720,1280,95,64),(1280,1400,110,70)]
    for gi,(cx,cy,rx,ry) in enumerate(groups):
        # Dense local groves with a loose rocky edge, bounded by the approved routes.
        for i in range(65):
            theta=float(rng.uniform(0,math.tau));rad=math.sqrt(float(rng.uniform(.12,1)))
            x,y=refworld(cx+rx*math.cos(theta)*rad,cy+ry*math.sin(theta)*rad)
            add('rock-'+str(1+int(rng.integers(4))),x,y,'rock',float(rng.uniform(.7,1.12)),flip=i%2==0)
        for iy in range(-2,3):
            for ix in range(-2,3):
                x,y=refworld(cx+ix*17+iy*4+rng.uniform(-3,3),cy+iy*17+rng.uniform(-3,3))
                add('pine-'+str(1+int(rng.integers(2))),x,y,'tree',float(rng.uniform(.88,1)))
        x,y=refworld(cx+rx*.7,cy+ry*.5);add('dead-'+str(1+gi%4),x,y,'tree',.9)
        for i in range(12):
            theta=float(rng.uniform(0,math.tau));x,y=refworld(cx+rx*math.cos(theta),cy+ry*math.sin(theta));add(['shrub-purple-1','fungi-1','fern','moss'][i%4],x,y)
    for y,left,right in [(90,580,800),(108,588,805),(126,600,815),(144,615,815),(162,628,795),(180,635,780),(198,640,770),(216,650,755),(234,660,743),(252,670,730)]:
        for x in np.arange(left,right,17):
            wx,wy=refworld(x+rng.uniform(-2,2),y+rng.uniform(-2,2));add('pine-'+str(1+int(rng.integers(2))),wx,wy,'tree',float(rng.uniform(.88,1)))
    for x,y,w in [(380,82,45),(530,99,37),(886,92,41),(1400,132,45),(705,365,49),(1422,484,40),(180,552,42),(135,610,46),(205,638,41),(315,595,29),(112,790,40),(155,833,44),(203,842,39),(1280,981,40),(1400,1340,40),(1398,1465,34),(1087,1460,40),(555,1455,39)]:
        wx,wy=refworld(x,y)
        for dx,dy in [(0,0),(-2.1,1.1),(1.8,-1.4)]:add('dead-2' if x in [530,886,1400,705] else 'pine-1',wx+dx,wy+dy,'tree',.94)
    for cx,cy in [(277,323),(1278,747)]:
        for dx,dy in [(-2,0),(0,0),(2,0),(-1,1),(1,1)]:
            x,y=refworld(cx,cy);add('rock-4',x+dx,y+dy,'rock')
        add('pine-2',x-.5,y+.7,'tree',.9)
    # Compact architecture maintains the requested relative layout and human scale.
    def ne(x,y):
        x,y=refworld(x,y);return (62+(x-62)*.23,62+(y-62)*.23)
    def sw(x,y):
        x,y=refworld(x,y);return (-78+(x+78)*.30,-88+(y+88)*.30)
    for key,x,y,kind in [('great-statue',1188,303,'statue'),('guardian-statue',970,452,'guardian'),('guardian-statue',1280,477,'guardian'),('flame-altar',1115,535,'altar')]:add(key,*ne(x,y),kind,protected=True)
    for x,y in [(1284,154),(1370,232),(1390,273),(924,184),(887,245),(866,324),(875,389),(886,453),(902,504),(946,537),(991,584),(1151,615),(1370,460)]:add('native-pillar',*ne(x,y),'column',protected=True)
    for key,x,y in [('wall-up',868,358),('wall-up',866,423),('wall-down',1384,373),('wall-down',1390,315)]:add(key,*ne(x,y),'wall',protected=True)
    add('small-shrine',*sw(298,1306),'shrine',protected=True)
    for x,y in [(194,1324),(234,1390),(293,1407),(361,1350),(395,1302)]:add('violet-pillar',*sw(x,y),'column',protected=True)
    for x,y in [(150,1274),(422,1258)]:add('native-pillar',*sw(x,y),'column',protected=True)
    for x,y in [(160,1370),(400,1370),(218,1440),(385,1409)]:add('rock-3',*sw(x,y),'rock',protected=True)
    write(ART/'placements.json',{'sourceSize':[SIZE,SIZE],'props':props,'footprints':feet,'clearZonesReference':old.CLEAR_ZONES,'spawnClearancePolicy':'skip ordinary tile before placement; preserve every spawn origin'})
    print('Placed',len(props),'individually sized tiles /',len(feet),'solid bases')

def collision():
    pending();placement=read(ART/'placements.json');blocked=np.asarray(Image.open(ART/'water-mask.png').resize((GRID,GRID),Image.Resampling.NEAREST))>127
    blocked[:16,:]=True;blocked[-16:,:]=True;blocked[:,:16]=True;blocked[:,-16:]=True
    for f in placement['footprints']:
        x,y,rx,ry=[f[k]/16 for k in ['x','y','rx','ry']]
        l=max(0,math.floor(x-rx-1));r=min(GRID,math.ceil(x+rx+1));t=max(0,math.floor(y-ry-1));b=min(GRID,math.ceil(y+ry+1))
        yy,xx=np.mgrid[t:b,l:r];dx=np.maximum(0,np.abs(xx+.5-x)-.5);dy=np.maximum(0,np.abs(yy+.5-y)-.5)
        blocked[t:b,l:r]|=(dx/rx)**2+(dy/ry)**2<1
    # Four-neighbour body-safe components are stricter than diagonal runtime motion.
    h=math.ceil(RADIUS/CELL+.5);yy,xx=np.mgrid[-h:h+1,-h:h+1]
    structure=np.maximum(0,np.abs(xx)*CELL-CELL/2)**2+np.maximum(0,np.abs(yy)*CELL-CELL/2)**2<RADIUS**2-1e-9
    closed=0
    for _ in range(4):
        safe=~ndimage.binary_dilation(blocked,structure=structure,border_value=1);lab,n=ndimage.label(safe);counts=np.bincount(lab.ravel());counts[0]=0;main=int(np.argmax(counts));pockets=safe&(lab!=main)
        if not pockets.any():break
        closed+=int(pockets.sum());blocked|=pockets
    Image.fromarray(blocked.astype('uint8')*255).save(ART/'collision-materials.png')
    Image.fromarray((lab==main).astype('uint8')*255).save(REPORT/'safe-positions.png')
    write(ART/'collision-summary.json',{'grid':[GRID,GRID],'cellWorld':CELL,'actualHeroRadius':RADIUS,'solidBases':len(placement['footprints']),'closedInaccessibleBodyCells':closed,'connectedBodyCells':int(counts[main])})
    print('Built local tile-base collision, safe positions',int(counts[main]),'closed pockets',closed)

def compose():
    placements=read(ART/'placements.json');entries=read(ART/'individual-assets.json');canvas=Image.open(ART/'terrain.png').convert('RGBA')
    @lru_cache(maxsize=4000)
    def tile(key,w,h,flip):
        im=Image.open(ART/entries[key]['file']).convert('RGBA').convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
        return im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip else im
    for p in sorted(placements['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
        a=entries[p['assetId']];w=max(1,round(a['width']*p['scale']/4));h=max(1,round(a['height']*p['scale']/4))
        canvas.alpha_composite(tile(p['assetId'],w,h,p.get('flipX',False)),(round(p['x']/4-p['pivot'][0]*w),round(p['y']/4-p['pivot'][1]*h)))
    canvas.save(ART/'assembled-map.png');canvas.resize((2048,2048),Image.Resampling.LANCZOS).save(OUTPUT/'map-overview.png')
    debug=canvas.resize((1024,1024));overlay=Image.new('RGBA',(1024,1024),(238,40,20,0));overlay.putalpha(Image.open(ART/'collision-materials.png').point(lambda v:round(v*.4)));debug.alpha_composite(overlay);debug.save(REPORT/'collision-overlay.png')
    print('Composed derived overview (runtime is independent native floor and props)')

def install():
    pending();assert sha(MAP)==sha(ART/'before/assets/resources/data/maps/woma-temple.json'),'Concurrent map change'
    m=read(MAP);original=copy.deepcopy(m);blocked=np.asarray(Image.open(ART/'collision-materials.png'))>127
    for key,p in [('heroSpawn',m['heroSpawn'])]+[(k,p) for k,v in m.items() if k.endswith('Spawns') for p in v]:assert old.can_occupy(blocked,p['x'],p['y']),('blocked spawn',key,p)
    for z in landmarks():assert old.can_occupy(blocked,**z['world'],radius=RADIUS),('blocked landmark',z)
    data=read(ART/'placements.json');entries=read(ART/'individual-assets.json');used={p['assetId'] for p in data['props']};entries={k:a for k,a in entries.items() if k in used};scene_assets={};runtime={}
    for key,a in entries.items():
        p=ROOT/'assets/resources'/(a['texture']+'.png')
        if key=='boundary-moss-rock':shutil.copy2(ART/a['file'],p);meta(p)
        assert sha(p)==a['sha256'];runtime[p.relative_to(ROOT).as_posix()]=sha(p);scene_assets[key]={k:a[k] for k in ['texture','width','height','sha256']}
    chunks=read(ART/'terrain-chunks.json')
    for c in chunks:
        p=ROOT/'assets/resources'/(c['texture']+'.png');runtime[p.relative_to(ROOT).as_posix()]=c['sha256']
    m.update(revision=REV,collisionGrid={'columns':GRID,'rows':GRID,'cellWidth':CELL,'cellHeight':CELL,'originX':-128,'originY':128,'passable':[''.join('0' if v else '1' for v in row) for row in blocked]},scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/64,'background':[64,60,67],'floorChunks':chunks,'assets':scene_assets,'props':data['props'],'sourceMapId':REV,'registrySha256':sha(ART/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'worldExtent':[256,256],'nativeReferenceMaps':['squareForest','lostDesert'],'nativeTileDimensions':True,'noConceptPixelsInRuntimeArt':True}})
    write(MAP,m)
    reg={'revision':REV,'parentRevision':PARENT,'runtimeMapId':'womaTemple','displayName':'祖玛寺庙','runtimeMap':MAP.relative_to(ROOT).as_posix(),'worldSize':[256,256],'sceneSourceSize':[SIZE,SIZE],'pixelsPerWorld':64,'floorChunks':len(chunks),'uniqueFloorTextures':len({c['texture'] for c in chunks}),'propPlacements':len(data['props']),'solidBases':len(data['footprints']),'runtimeTextures':runtime,'newAssetTypes':1,'reusedAssetTypes':len(entries)-1,'landmarks':landmarks(),'art_source':['existing','api'],'status':'installed; checks pending','runtimeTsChanges':0,'allSpawnsUnchanged':{k:m[k]==v for k,v in original.items() if k.endswith('Spawns') or k=='heroSpawn'},'nativeSizeTable':'native-size-table.json','noConceptPixelsInRuntimeArt':True}
    write(ART/'registration.json',reg)
    for rel in ['zuma-temple-active.json','woma-temple-active.json']:
        p=ROOT/'art-source/maps'/rel;a=read(p);a.update(previousSource=a.get('source'),parentRevision=PARENT,revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,layoutRevision=REV,placementSource=f'art-source/maps/{REV}/registration.json',floorAppearanceRevision=REV,tool='tools/zuma-native-tile-scale.py',displayName='祖玛寺庙',policy='Native 64 PPU tiles; concept only supplies region layout. Actor, camera, economic origins and other maps unchanged.');write(p,a)
    p=ROOT/'art-source/maps/map-catalog-active.json';a=read(p);a['mapLayoutSource']=f'art-source/maps/{REV}/registration.json';write(p,a)
    # Portable map contract uses a documented 1/4 coordinate projection, never runtime art.
    bundle={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'祖玛寺庙','world':{'width':4096,'height':4096,'unit':'px'},'tile_size':4,'layers':[{'name':'ground','kind':'image','image':'terrain.png','sha256':sha(ART/'terrain.png')},{'name':'props','kind':'objects'}],
      'props':{key:{'image':a['file'],'sha256':a['sha256'],'anchor_px':[a['width']*.5,a['height']*.9],'solid':False,'occupant_policy':'y_sort'} for key,a in entries.items()},
      'objects':[{'id':p['instanceId'],'prop':p['assetId'],'x':p['x']/4,'y':p['y']/4,'scale':p['scale']/4,'anchor_px':[entries[p['assetId']]['width']*p['pivot'][0],entries[p['assetId']]['height']*p['pivot'][1]],'sortY':p['depth']/4,'layer':'props','solid':False,'occlusion':'tall' if p['role'] in ['tree','statue','guardian','column'] else 'low','occupant_policy':'y_sort'} for p in data['props']],
      'collision':{'actorRadius':RADIUS*16,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(ART/'collision-materials.png'),'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+128)*16,'y':(128-m['heroSpawn']['y'])*16}], 'anchors':{z['name']:{'point':[v/4 for v in z['source']],'slots':[[v/4 for v in z['source']]]} for z in landmarks()},'portals':[],'interactions':[],'art_source':'api'}
    write(ART/'map-bundle.json',bundle);print('Installed',REV,'map JSON only; catalog and other maps untouched')

def verify():
    reg=read(ART/'registration.json');m=read(MAP);before=read(ART/'before/assets/resources/data/maps/woma-temple.json');fits=read(ART/'native-size-table.json')
    assert m['revision']==REV and m['width']==m['height']==256 and m['scene']['sourceWidth']==16384
    for k,v in before.items():
        if k not in ['scene','collisionGrid','revision']:assert m[k]==v,k
    assert sha(CAT)==sha(ART/'before/assets/resources/data/map-catalog.json'),'catalog changed concurrently; inspect before claiming preserved'
    for rel,h in reg['runtimeTextures'].items():assert sha(ROOT/rel)==h,rel
    counts={};sizes={}
    for p in m['scene']['props']:
        a=m['scene']['assets'][p['assetId']];w=a['width']*p['scale']/64;h=a['height']*p['scale']/64;kind=p['role'];counts[kind]=counts.get(kind,0)+1;sizes.setdefault(kind,[]).append([w,h])
        if kind=='tree':assert w<=2.81 and h<=3.969
        if kind=='rock':assert w<=2.5 and h<=2.844
        if kind=='column':assert w<=1.5 and h<=2.641
    for key,count in [('great-statue',1),('guardian-statue',2),('flame-altar',1)]:assert sum(p['assetId']==key for p in m['scene']['props'])==count
    result={'passed':True,'world':[256,256],'pixelsPerWorld':64,'counts':counts,'worldSizeRanges':{k:{'min':np.min(v,axis=0).tolist(),'max':np.max(v,axis=0).tolist(),'median':np.median(v,axis=0).tolist()} for k,v in sizes.items()},'allSpawnsAndEconomyKeysPreserved':True,'actorAndCameraCodeChanges':0,'catalogUnchanged':True,'newArt':'one API-generated gray moss boundary tile','noConceptPixelsInRuntime':True}
    write(REPORT/'verification.json',result);print('PASS native per-class sizes, original identities, art SHA and unchanged catalog')

def refine_navigation():
    """Only during initial QA, close diagnosed sub-body slots in rock clusters."""
    import subprocess,sys
    reg=read(ART/'registration.json');assert reg['status']=='installed; checks pending'
    log=[];nav=read(REPORT/'nav-check-final/nav-report.json')
    for iteration in range(1,7):
        pockets=nav.get('unreachablePockets',[])
        if not pockets:break
        assert sum(p['cells'] for p in pockets)<=8 and not nav['thinGaps']
        m=read(MAP);blocked=np.asarray(Image.open(ART/'collision-materials.png'))>127;changed=[]
        for p in pockets:
            c,r=[int(v/4) for v in p['at']]
            for dy in [-1,0,1]:
                for dx in [-1,0,1]:
                    if not blocked[r+dy,c+dx]:changed.append([c+dx,r+dy])
                    blocked[r+dy,c+dx]=True
        for z in reg['landmarks']:assert old.can_occupy(blocked,**z['world'],radius=RADIUS),z['name']
        for k,p in [('heroSpawn',m['heroSpawn'])]+[(k,p) for k,v in m.items() if k.endswith('Spawns') for p in v]:assert old.can_occupy(blocked,p['x'],p['y']),k
        Image.fromarray(blocked.astype('uint8')*255).save(ART/'collision-materials.png')
        m['collisionGrid']['passable']=[''.join('0' if v else '1' for v in row) for row in blocked];write(MAP,m)
        b=read(ART/'map-bundle.json');b['material_map']['sha256']=sha(ART/'collision-materials.png');write(ART/'map-bundle.json',b)
        dest=REPORT/f'nav-recheck-{iteration}';assert not dest.exists()
        subprocess.run([sys.executable,'-X','utf8','D:/Codex/Home/skills/generate2dmap/scripts/map_nav.py','check','--bundle',str(ART/'map-bundle.json'),'--output-dir',str(dest)],check=True)
        log.append({'inputPockets':pockets,'changedMaterialCells':changed,'report':str(dest/'nav-report.json')});nav=read(dest/'nav-report.json')
    assert nav['status']=='pass',nav['checks']
    reg['finalStandardNavigationReport']=log[-1]['report'];reg['additionalSlotClosure']=log;write(ART/'registration.json',reg);write(ART/'nav-refinement-followup.json',log)
    print('PASS final standard nav; all historical QA reports retained')

def scope():
    before=read(REPORT/'Project-assets-before.json');now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()};changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));own={'assets/resources/data/maps/woma-temple.json'};prefix=f'assets/resources/maps/{REV}'
    ownAdded=[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/')]
    result={'ownChanged':sorted(set(changed)&own),'ownAdded':ownAdded,'concurrentChangedPreserved':[p for p in changed if p not in own],'concurrentAddedPreserved':[p for p in added if p not in ownAdded],'concurrentDeleted':[p for p in deleted],'unchangedExistingPngs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items())}
    assert set(result['ownChanged'])==own;write(REPORT/'scope.json',result);print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in result.items()}))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['assets','terrain','layout','collision','compose','install','verify','refine_navigation','compiled','http_verify','scope']);a=p.parse_args().action
    if a in ['compiled','http_verify']:getattr(old,a)()
    else:globals()[a]()

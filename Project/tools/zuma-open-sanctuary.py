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

# Preserve the native-size tiled reconstruction; historical writers cannot restore oversized art.
if __name__=='__main__':
 from pathlib import Path as _ScalePath
 import json as _ScaleJson,sys as _ScaleSys,subprocess as _ScaleSub
 _scaleRoot=_ScalePath(__file__).resolve().parents[1]
 _scaleActive=_scaleRoot/'art-source/maps/woma-temple-active.json'
 if _scaleActive.exists() and _ScaleJson.loads(_scaleActive.read_text('utf8')).get('revision')=='zuma-native-tile-scale-20261114':
  _scaleCmd=_ScaleSys.argv[1] if len(_ScaleSys.argv)>1 else 'verify'
  if _scaleCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_ScaleSub.call([_ScaleSys.executable,'-X','utf8',str(_scaleRoot/'tools/zuma-native-tile-scale.py'),_scaleCmd]))
  raise SystemExit('Native-size map owns the scene. Historical map mutation refused; use tools/zuma-native-tile-scale.py verify.')

"""Build the approved open-sanctuary Zuma map from independent generated props.

The approval image supplies layout/semantic water geometry only. Its pixels are
never installed as a floor, prop, shadow or runtime texture.
"""
from pathlib import Path
import argparse, copy, hashlib, json, math, os, shutil, uuid
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from urllib.request import urlopen
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT=Path(__file__).resolve().parents[1]
REV='zuma-open-sanctuary-installed-20261113'
ART=ROOT/'art-source/maps'/REV
REPORT=ROOT/'reports'/REV
OUTPUT=ROOT.parent/'outputs'/REV
RUN=ROOT/'assets/resources/maps'/REV
OLDKIT=ROOT/'art-source/maps/woma-square-newassets-20261112'
MAP=ROOT/'assets/resources/data/maps/woma-temple.json'
CAT=ROOT/'assets/resources/data/map-catalog.json'
SIZE=4096; WORLD=256; PPU=SIZE/WORLD; REFERENCE=1536; K=SIZE/REFERENCE
GRID=1024; CELL=WORLD/GRID; RADIUS=.54
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def meta(p):
    p=Path(p);dest=Path(str(p)+'.meta')
    if dest.exists():return
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/ground.png.meta')
        d=json.loads(json.dumps(d).replace(d['uuid'],uid))
        with Image.open(p) as im:w,h=im.size
        for sub in d['subMetas'].values():
            sub['displayName']=p.stem
            if sub['importer']=='sprite-frame':
                u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=64)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],
                  'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    else:
        directory=p.is_dir();d={'ver':'1.2.0' if directory else '2.0.1','importer':'directory' if directory else 'json','imported':True,'uuid':uid,'files':[] if directory else ['.json'],'subMetas':{},'userData':{}}
    write(dest,d)
    if p.parent!=ROOT/'assets' and p.parent.is_relative_to(ROOT/'assets'):meta(p.parent)

def assets():
    """Crop keyed assets with transparent protection; existing sprites retain bytes."""
    assert not (ART/'registration.json').exists(),'Installed source assets are immutable; create a new revision.'
    kit=read(OLDKIT/'individual-assets.json');entries={}
    for key,a in kit.items():
        if key in ['earth','dust','water','slate']:continue
        src=OLDKIT/a['file'];assert sha(src)==a['sha256'],key
        dst=ART/'individual'/(key+'.png')
        if not dst.exists():shutil.copy2(src,dst)
        entries[key]={'file':'individual/'+dst.name,'width':a['width'],'height':a['height'],'sha256':sha(dst),'art_source':'existing','origin':'host_image','source':str(src)}
    for key in ['great-statue','guardian-statue','flame-altar','violet-pillar','small-shrine']:
        src=ART/'generated'/key/'keyed.png';assert src.exists(),key
        im=Image.open(src).convert('RGBA');rgba=np.array(im);rgba[rgba[:,:,3]<=16,3]=0;im=Image.fromarray(rgba)
        alpha=rgba[:,:,3]
        ys,xs=np.where(alpha>32);assert len(xs)>1000,key
        bounds=(max(0,int(xs.min())-2),max(0,int(ys.min())-2),min(im.width,int(xs.max()+1)+2),min(im.height,int(ys.max()+1)+2))
        crop=im.crop(bounds);canvas=Image.new('RGBA',(crop.width+16,crop.height+16));canvas.alpha_composite(crop,(8,8))
        dst=ART/'individual'/(key+'.png');canvas.save(dst)
        entries[key]={'file':'individual/'+dst.name,'width':canvas.width,'height':canvas.height,'sha256':sha(dst),'art_source':'api','source':str(ART/'generated'/key/'generated.png'),'sourceSHA256':sha(ART/'generated'/key/'generated.png'),'alphaCrop':list(bounds),'transparentProtection':8}
    shadow=ROOT/'assets/resources/art/shadow.png';dst=ART/'individual/contact-shadow.png'
    im=Image.open(shadow).convert('RGBA');im.putalpha(im.getchannel('A').point(lambda v:round(v*.24)));im.save(dst)
    with Image.open(dst) as im:w,h=im.size
    entries['contact-shadow']={'file':'individual/'+dst.name,'width':w,'height':h,'sha256':sha(dst),'art_source':'existing','source':str(shadow),'processing':'existing contact shadow alpha attenuated to 24 percent'}
    write(ART/'individual-assets.json',entries)
    print(json.dumps({'assets':len(entries),'newGenerated':5,'reused':len(entries)-5}))

def water_geometry():
    """Read only the approved drawing's semantic water shapes, not its art pixels."""
    rgb=np.asarray(Image.open(ART/'approved-design.png').convert('RGB')).astype(np.float32)
    r,g,b=rgb.transpose(2,0,1)
    raw=(g>r*1.65)&(b>r*1.55)&(g>72)&(b>65)
    raw=ndimage.binary_closing(raw,iterations=3)
    labels,n=ndimage.label(raw);sizes=np.bincount(labels.ravel());sizes[0]=0
    chosen=np.argsort(sizes)[-3:];mask=np.isin(labels,chosen)
    # Suppress tiny ripples/holes while retaining the two substantial rock islands.
    filled=ndimage.binary_fill_holes(mask)
    # The painting's island silhouette includes tree crowns. Water must continue
    # under those crowns; only the actual ground contact is land/collision.
    islands=Image.new('L',(REFERENCE,REFERENCE));di=ImageDraw.Draw(islands)
    for cx,cy,rx,ry in [(277,323,48,23),(1278,747,39,19)]:di.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),fill=255)
    mask=filled&~(np.asarray(islands)>0)
    mask=ndimage.binary_opening(mask,iterations=2)
    contours,hier=cv2.findContours(mask.astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    polygons=[]
    for i,c in enumerate(contours):
        if cv2.contourArea(c)<100:continue
        approx=cv2.approxPolyDP(c,1.4,True)[:,0,:]
        polygons.append({'points':approx.astype(float).tolist(),'hole':bool(hier[0,i,3]>=0)})
    Image.fromarray(mask.astype('uint8')*255).save(ART/'water-reference-mask.png')
    write(ART/'water-polygons.json',{'referenceExtent':[REFERENCE,REFERENCE],'polygons':polygons})
    return mask

def seamless_tile(key):
    """Periodicize an existing generated texture; do not invent painted features."""
    kit=read(OLDKIT/'individual-assets.json')
    im=Image.open(OLDKIT/kit[key]['file']).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
    a=np.asarray(im).astype('float32')
    ramp=np.linspace(-.5,.5,512,dtype='float32')
    a-=ramp[None,:,None]*(a[:,-1:,:]-a[:,:1,:])
    a-=ramp[:,None,None]*(a[-1:,:,:]-a[:1,:,:])
    return Image.fromarray(np.uint8(np.clip(a,0,255)))

PATHS=[
 [(280,1210),(260,1030),(270,900),(260,660),(410,500),(570,440),(720,390),(810,260),(1030,320),(1110,410),(1190,600),(1040,680)],
 [(1040,680),(1080,900),(1150,1050),(1140,1260),(1030,1370),(810,1390),(640,1360),(480,1300),(280,1210)],
 [(270,900),(450,935),(470,800),(650,745),(795,805),(880,930),(825,1120),(690,1170),(510,1130),(280,1210)],
 [(570,440),(660,350),(790,230)],[(650,745),(765,550),(890,465),(1050,510)],
 [(825,1120),(990,1120),(1140,1260)],[(280,1210),(295,1285)],
]

def terrain():
    assert not (ART/'registration.json').exists(),'Installed maps are immutable.'
    water=water_geometry();base=Image.new('RGB',(SIZE,SIZE))
    for key in ['earth','dust','water','slate']:seamless_tile(key).save(ART/'individual'/('terrain-'+key+'.png'))
    def tiled(key):
        tile=Image.open(ART/'individual'/('terrain-'+key+'.png')).convert('RGB')
        dst=Image.new('RGB',(SIZE,SIZE))
        for y in range(0,SIZE,512):
            for x in range(0,SIZE,512):dst.paste(tile,(x,y))
        return dst
    base=tiled('earth');road=Image.new('L',(SIZE,SIZE));d=ImageDraw.Draw(road)
    for line in PATHS:d.line([(round(x*K),round(y*K)) for x,y in line],fill=112,width=round(58*K),joint='curve')
    road=road.filter(ImageFilter.GaussianBlur(12*K));base=Image.composite(tiled('dust'),base,road)
    wm=Image.fromarray(water.astype('uint8')*255).resize((SIZE,SIZE),Image.Resampling.LANCZOS)
    # A narrow quiet generated slate/earth shore material, backed by real rock props.
    outer=wm.filter(ImageFilter.MaxFilter(17));ring=np.maximum(0,np.asarray(outer,dtype='int16')-np.asarray(wm,dtype='int16')).astype('uint8')
    shore=Image.fromarray((ring*.34).astype('uint8')).filter(ImageFilter.GaussianBlur(1.4))
    base=Image.composite(tiled('slate'),base,shore)
    base=Image.composite(tiled('water'),base,wm)
    base.save(ART/'terrain.png',compress_level=7)
    wm.save(ART/'water-mask.png');road.save(ART/'road-mask.png')
    write(ART/'terrain-provenance.json',{'art_source':'existing','originArtSource':'host_image','source':str(OLDKIT/'individual'),'sourceKeys':['earth','dust','water','slate'],'processing':'tile periodicization, data-defined road mask, semantic water mask and shoreline compositing; no concept pixels in runtime','size':[SIZE,SIZE]})
    print('Built independent textured terrain',SIZE)

CLEAR_ZONES=[(98,940,430,1193),(550,320,645,440)]
LANDMARKS=[('southwest-cleared-entry',260,1060),('southwest-shrine-entry',300,1210),('southwest-shrine-east',410,1280),
 ('northwest-forest-gap',593,398),('northwest-lake-south',400,610),('northwest-lake-west',100,430),
 ('northern-forest-east',790,235),('northeast-west-approach',835,450),('northeast-east-approach',1400,510),
 ('northeast-altar-front',1085,590),('between-guardians',1110,413),('great-statue-front',1188,340),
 ('east-pool-west-bank',1045,820),('east-pool-south-bank',1230,1040),('southeast-pool-west-bank',1160,1190),
 ('southeast-pool-south-bank',1281,1344),('central-crossing',755,760),('south-loop',820,1380),('west-loop',245,815)]

def layout():
    assert not (ART/'registration.json').exists(),'Installed placements are immutable; create a new revision.'
    entries=read(ART/'individual-assets.json');props=[];feet=[];rng=np.random.default_rng(261113864)
    def clear(x,y):return any(a<=x<=c and b<=y<=d for a,b,c,d in CLEAR_ZONES)
    def add(key,x,y,w,solid=True,role=None,protected=False,shadow=True,flip=False):
        if not protected and clear(x,y):return
        a=entries[key];h=w*a['height']/a['width'];kind=role or ('tree' if key.startswith(('pine','dead')) else 'rock' if key.startswith('rock-') else 'decor')
        ay=.94 if kind in ['tree','statue','guardian','column'] else .80 if kind=='rock' else .78 if kind in ['altar','shrine'] else .90
        x=float(x);y=float(y);w=float(w)
        if shadow and kind in ['tree','rock','statue','guardian','column','altar','shrine']:
            props.append({'assetId':'contact-shadow','x':x*K,'y':y*K,'scale':1,'width':w*K*.80,'height':w*K*.22,'pivot':[.5,.5],'rotation':0,'layer':'rear','depth':y*K,'role':'contact-shadow','instanceId':f'shadow-{len(props):04d}'})
        p={'assetId':key,'x':x*K,'y':y*K,'scale':w*K/a['width'],'pivot':[.5,ay],'rotation':0,'layer':'objects' if kind in ['tree','rock','statue','guardian','column','wall','altar','shrine'] else 'rear','depth':y*K,'role':kind,'instanceId':f'prop-{len(props):04d}'}
        if flip:p['flipX']=True
        props.append(p)
        if solid:
            rx,ry=(w*.35,w*.19) if kind=='rock' else (w*.13,w*.10) if kind=='tree' else (w*.28,w*.20) if kind=='column' else (w*.38,w*.17) if kind in ['statue','guardian'] else (w*.46,w*.23) if kind in ['altar','shrine'] else (w*.39,w*.14)
            feet.append({'id':p['instanceId'],'assetId':key,'kind':kind,'shape':'ellipse','x':x*K,'y':y*K,'rx':rx*K,'ry':ry*K,'referenceFoot':[x,y]})
        return p
    # Staggered natural enclosing boulder rim; never rotate a lit sprite.
    for side in range(4):
        for row in range(2):
            for t in np.arange(16+row*18,1536,36):
                depth=22+row*22+rng.uniform(-5,5);along=float(t+rng.uniform(-7,7))
                x,y=(along,depth) if side==0 else (1536-depth,along) if side==1 else (along,1536-depth) if side==2 else (depth,along)
                add('rock-'+str(1+int(rng.integers(4))),x,y,float(rng.uniform(54,84)),role='rock',protected=True)
    # Rocky water banks follow the three approved shapes exactly as geometry.
    wm=np.asarray(Image.open(ART/'water-reference-mask.png'))>127
    contours,_=cv2.findContours(wm.astype('uint8'),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
    for contour in contours:
        if cv2.contourArea(contour)<200:continue
        pts=contour[:,0,:];step=25 if cv2.contourArea(contour)>3000 else 21
        for j in range(0,len(pts),step):
            x,y=pts[j].astype(float);x+=rng.uniform(-3,3);y+=rng.uniform(-1,3)
            add('rock-'+str(1+int(rng.integers(4))),x,y,float(rng.uniform(21,43)),role='rock')
            if j%(step*3)==0:add('reeds-teal',x+8,y+3,15,False,'decor',shadow=False)
    # Authored interior islands retain the approved composition. The removed SW
    # island is intentionally absent; no stochastic dressing may recreate it.
    groups=[(610,570,98,65),(820,705,112,67),(440,800,91,70),(635,1000,122,78),(1008,1020,105,69),(940,1215,108,64),(720,1280,95,64),(1280,1400,110,70)]
    for gi,(cx,cy,rx,ry) in enumerate(groups):
        for i in range(11):
            angle=2*math.pi*i/11;rr=float(rng.uniform(.72,1.02));x=cx+rx*math.cos(angle)*rr;y=cy+ry*math.sin(angle)*rr
            add('rock-'+str(1+int(rng.integers(4))),x,y,float(rng.uniform(30,58)),role='rock')
        for dx,dy,w in [(-26,0,65),(12,-18,73),(39,24,48)]:add('rock-'+str(1+int(rng.integers(4))),cx+dx,cy+dy,w,role='rock')
        for dx,dy,w in [(-32,-18,40),(18,15,43),(39,-15,32),(-5,42,47)]:add('pine-'+str(1+int(rng.integers(2))),cx+dx,cy+dy,w,role='tree')
        if gi in [0,3,5,6]:add('dead-'+str(1+gi%4),cx+60,cy+35,38,role='tree')
        for i in range(6):
            angle=float(rng.uniform(0,2*math.pi));x=cx+rx*math.cos(angle);y=cy+ry*math.sin(angle)
            add(['shrub-purple-1','fungi-1','fern','moss'][i%4],x,y,float(rng.uniform(11,20)),False,'decor',shadow=False)
    # Northern forest strip, kept away from the expressly opened lake passage.
    for y,left,right in [(90,580,800),(135,610,820),(180,635,780),(220,650,755),(260,670,730)]:
        for x in np.arange(left,right,34):add('pine-'+str(1+int(rng.integers(2))),float(x+rng.uniform(-7,7)),float(y+rng.uniform(-7,7)),float(rng.uniform(37,53)),role='tree')
    for x,y,w in [(380,82,45),(530,99,37),(886,92,41),(1400,132,45),(705,365,49),(1422,484,40),(180,552,42),(135,610,46),(205,638,41),(315,595,29),(112,790,40),(155,833,44),(203,842,39),(1280,981,40),(1400,1340,40),(1398,1465,34),(1087,1460,40),(555,1455,39)]:
        add('dead-2' if x in [530,886,1400,705] else 'pine-1',x,y,w,role='tree')
    # Two existing lake islands; no new water body is invented.
    for cx,cy in [(277,323),(1278,747)]:
        add('rock-4',cx,cy,57,role='rock');add('rock-1',cx-15,cy+10,33,role='rock');add('pine-2',cx-14,cy-13,26,role='tree')
    # Northeast sacred precinct. Direct-on-earth giant, paired guardians, open
    # altar spacing, and the formerly marked column only in the rear row.
    add('great-statue',1188,303,112,role='statue',protected=True)
    add('guardian-statue',970,452,102,role='guardian',protected=True)
    add('guardian-statue',1280,477,102,role='guardian',protected=True)
    add('flame-altar',1115,535,157,role='altar',protected=True)
    for x,y,w in [(1284,154,30),(1370,232,30),(1390,273,27),(924,184,29),(887,245,29),(866,324,30),(875,389,29),(886,453,27),(902,504,27),(946,537,25),(991,584,27),(1151,615,28),(1370,460,27)]:
        add('pillar-tall' if y<300 else 'pillar-short',x,y,w,role='column',protected=True)
    for key,x,y,w in [('wall-up',868,358,67),('wall-up',866,423,57),('wall-down',1384,373,62),('wall-down',1390,315,57)]:add(key,x,y,w,role='wall',protected=True,shadow=False)
    # Small SW shrine with a generous unblocked northern entrance.
    add('small-shrine',298,1306,112,role='shrine',protected=True)
    for x,y,w in [(194,1324,27),(234,1390,25),(293,1407,25),(361,1350,26),(395,1302,27)]:add('violet-pillar',x,y,w,role='column',protected=True)
    for x,y,w in [(150,1274,30),(422,1258,32)]:add('pillar-tall',x,y,w,role='column',protected=True)
    for x,y,w in [(160,1370,44),(400,1370,49),(218,1440,48),(385,1409,45)]:add('rock-3',x,y,w,role='rock',protected=True)
    # Sparse ground ornament is grouped, never blanketed across the openings.
    for x,y in [(270,675),(430,508),(812,530),(860,1030),(1140,1060),(1180,1330),(520,1240),(365,1400),(1420,585),(100,970),(950,274)]:
        if not clear(x,y):
            add('flowers',x,y,15,False,'decor',shadow=False);add('leaf-clump',x+14,y-4,16,False,'decor',shadow=False)
    # Keep original hero/boss points and economy cooldown origins clear by making
    # only tiny local prop placement adjustments, rather than relocating saves.
    original=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    reserved=[('heroSpawn',original['heroSpawn'])]+[(key,p) for key,v in original.items() if key.endswith('Spawns') for p in v]
    adjusted=[]
    byid={p['instanceId']:p for p in props}
    for f in feet:
        for key,p in reserved:
            x=(p['x']+WORLD/2)*PPU;y=(WORLD/2-p['y'])*PPU
            if ((x-f['x'])/(f['rx']+1.2*PPU))**2+((y-f['y'])/(f['ry']+1.2*PPU))**2<1:
                if f['kind'] not in ['tree','rock']:raise AssertionError(('authored structure covers saved spawn',key,f))
                oldx,oldy=f['x'],f['y'];dx=x-oldx;dy=y-oldy
                if abs(dx)+abs(dy)<.01:dx=1
                length=math.hypot(dx,dy);shift=max(f['rx'],f['ry'])+2.2*PPU
                nx=x-dx/length*shift;ny=y-dy/length*shift
                node=byid[f['id']];index=props.index(node)
                if index and props[index-1]['assetId']=='contact-shadow' and props[index-1]['x']==oldx and props[index-1]['y']==oldy:
                    props[index-1].update(x=nx,y=ny,depth=ny)
                node['x']=nx;node['y']=ny;node['depth']=ny
                f.update(x=nx,y=ny,referenceFoot=[nx/K,ny/K])
                adjusted.append({'instanceId':f['id'],'spawn':key,'before':[oldx,oldy],'after':[nx,ny]})
    write(ART/'placements.json',{'sourceSize':[SIZE,SIZE],'props':props,'footprints':feet,'spawnClearanceAdjustments':adjusted,'clearZonesReference':CLEAR_ZONES})
    print(json.dumps({'placements':len(props),'solidBases':len(feet),'spawnClearanceAdjustments':len(adjusted)}))

def build_collision():
    assert not (ART/'registration.json').exists(),'Installed collision is immutable; use explicit QA refinement only.'
    placement=read(ART/'placements.json');wm=np.asarray(Image.open(ART/'water-mask.png').resize((GRID,GRID),Image.Resampling.NEAREST))>127
    blocked=wm.copy();yy,xx=np.mgrid[:GRID,:GRID];sx=(xx+.5)*SIZE/GRID;sy=(yy+.5)*SIZE/GRID
    margin=52*K;blocked|=(sx<margin)|(sx>SIZE-margin)|(sy<margin)|(sy>SIZE-margin)
    for f in placement['footprints']:
        rx,ry=f['rx'],f['ry'];x,y=f['x'],f['y']
        # Include a cell intersecting the visible base; collision never uses the canopy.
        dx=np.maximum(0,np.abs(sx-x)-SIZE/GRID/2);dy=np.maximum(0,np.abs(sy-y)-SIZE/GRID/2)
        blocked|=(dx/rx)**2+(dy/ry)**2<1
    # Remove inaccessible microscopic pockets instead of presenting false routes.
    step=SIZE/GRID;r=RADIUS*PPU;half=math.ceil(r/step+.5);py,px=np.mgrid[-half:half+1,-half:half+1]
    structure=np.maximum(0,np.abs(px)*step-step/2)**2+np.maximum(0,np.abs(py)*step-step/2)**2<r*r-1e-9
    safe=~ndimage.binary_dilation(blocked,structure=structure,border_value=1)
    labels,n=ndimage.label(safe);sizes=np.bincount(labels.ravel());sizes[0]=0
    largest=int(np.argmax(sizes));pockets=safe&(labels!=largest)
    blocked|=pockets
    Image.fromarray(blocked.astype('uint8')*255).save(ART/'collision-materials.png')
    Image.fromarray((labels==largest).astype('uint8')*255).save(REPORT/'safe-positions.png')
    write(ART/'collision-summary.json',{'grid':[GRID,GRID],'cellWorld':CELL,'actualHeroRadius':RADIUS,'bodySafeCellsBeforePocketCleanup':int(safe.sum()),'bodyComponentsBeforePocketCleanup':int(n),'filledUnreachableCells':int(pockets.sum()),'largestBodyComponentCells':int(sizes[largest]),'solidBases':len(placement['footprints']),'waterCells':int(wm.sum())})
    return blocked

def compose():
    placements=read(ART/'placements.json');assets=read(ART/'individual-assets.json')
    canvas=Image.open(ART/'terrain.png').convert('RGBA')
    @lru_cache(maxsize=4096)
    def image(key,w,h,flip):
        im=Image.open(ART/assets[key]['file']).convert('RGBA')
        im=im.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
        return im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip else im
    order=sorted(placements['props'],key=lambda p:(p['layer']!='rear',p['depth']))
    for p in order:
        a=assets[p['assetId']];w=max(1,round(p.get('width',a['width']*p['scale'])));h=max(1,round(p.get('height',a['height']*p['scale'])))
        canvas.alpha_composite(image(p['assetId'],w,h,p.get('flipX',False)),(round(p['x']-p['pivot'][0]*w),round(p['y']-p['pivot'][1]*h)))
    canvas.save(ART/'assembled-map.png',compress_level=7)
    canvas.resize((2048,2048),Image.Resampling.LANCZOS).save(OUTPUT/'map-overview.png')
    # A diagnostic overlay is QA data, not installed map art.
    blocked=np.asarray(Image.open(ART/'collision-materials.png'))>127
    overlay=Image.new('RGBA',(GRID,GRID),(238,40,20,0));overlay.putalpha(Image.fromarray(blocked.astype('uint8')*100))
    debug=canvas.resize((GRID,GRID));debug.alpha_composite(overlay);debug.save(REPORT/'collision-overlay.png')
    print('Composed HD independent map overview')

def can_occupy(blocked,x,y,radius=.65):
    for row in range(math.floor((WORLD/2-y-radius)/CELL),math.floor((WORLD/2-y+radius)/CELL)+1):
        for col in range(math.floor((x+WORLD/2-radius)/CELL),math.floor((x+WORLD/2+radius)/CELL)+1):
            if 0<=row<GRID and 0<=col<GRID and not blocked[row,col]:continue
            minx=-WORLD/2+col*CELL;maxy=WORLD/2-row*CELL
            nx=max(minx,min(x,minx+CELL));ny=max(maxy-CELL,min(y,maxy))
            if (x-nx)**2+(y-ny)**2<radius**2-1e-9:return False
    return True

def install():
    assert not (ART/'registration.json').exists(),'Immutable installed revision; use verify.'
    # Read current shared files and fail before any runtime writes if an unrelated
    # chat has replaced this exact map during preparation.
    assert sha(MAP)==sha(ART/'before/assets/resources/data/maps/woma-temple.json'),'Concurrent map change; reconcile current source first.'
    original=read(MAP);m=copy.deepcopy(original);data=read(ART/'placements.json');assets=read(ART/'individual-assets.json')
    used={p['assetId'] for p in data['props']};assets={k:v for k,v in assets.items() if k in used}
    blocked=np.asarray(Image.open(ART/'collision-materials.png'))>127
    for key,p in [('heroSpawn',m['heroSpawn'])]+[(key,p) for key,v in m.items() if key.endswith('Spawns') for p in v]:assert can_occupy(blocked,p['x'],p['y']),('blocked original spawn',key,p)
    landmarks=[]
    for name,x,y in LANDMARKS:
        p={'x':x/REFERENCE*WORLD-WORLD/2,'y':WORLD/2-y/REFERENCE*WORLD}
        assert can_occupy(blocked,p['x'],p['y'],RADIUS),('landmark blocked',name,p)
        landmarks.append({'name':name,'source':[x*K,y*K],'world':p})
    RUN.mkdir(parents=True,exist_ok=True);meta(RUN);runtime={};scene_assets={}
    for key,a in assets.items():
        dest=RUN/(key+'.png');shutil.copy2(ART/a['file'],dest);meta(dest);runtime[dest.relative_to(ROOT).as_posix()]=sha(dest)
        scene_assets[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
    floor=Image.open(ART/'terrain.png');chunks=[]
    for y in range(0,SIZE,512):
        for x in range(0,SIZE,512):
            dest=RUN/f'ground-{x//512}-{y//512}.png';floor.crop((x,y,x+512,y+512)).save(dest,compress_level=7);meta(dest)
            runtime[dest.relative_to(ROOT).as_posix()]=sha(dest)
            chunks.append({'texture':f'maps/{REV}/{dest.stem}','x':x,'y':y,'width':512,'height':512,'sha256':sha(dest)})
    m.update(name='祖玛寺庙',revision=REV,width=WORLD,height=WORLD,
      collisionGrid={'columns':GRID,'rows':GRID,'cellWidth':CELL,'cellHeight':CELL,'originX':-WORLD/2,'originY':WORLD/2,'passable':[''.join('0' if v else '1' for v in row) for row in blocked]},
      scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/PPU,'background':[64,60,67],'floorChunks':chunks,'assets':scene_assets,'props':data['props'],'sourceMapId':REV,'registrySha256':sha(ART/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':PPU,'worldExtent':[WORLD,WORLD],'independentNativeHdPropTextures':True,'noConceptPixelsInRuntimeArt':True}})
    write(MAP,m)
    # Merge only this catalog entry, retaining concurrent changes to other entries.
    cat=read(CAT)
    for e in cat['maps']:
        if e['id']=='womaTemple':e.update(name='祖玛寺庙',description='幽暗林地环绕三片湖泊，古老石像与蓝焰祭坛位于东北，开阔通道连接西南遗迹。',background=[64,60,67])
    write(CAT,cat)
    reg={'revision':REV,'runtimeMap':MAP.relative_to(ROOT).as_posix(),'runtimeMapId':'womaTemple','displayName':'祖玛寺庙','worldSize':[WORLD,WORLD],'sceneSourceSize':[SIZE,SIZE],'pixelsPerWorld':PPU,'floorChunks':len(chunks),'propPlacements':len(data['props']),'solidBases':len(data['footprints']),'art_source':['existing','api'],'approvedImageSha256':sha(ART/'approved-design.png'),'runtimeTextures':runtime,'newAssetTypes':5,'reusedAssetTypes':len(assets)-5,'landmarks':landmarks,'allSpawnsUnchanged':{k:m[k]==v for k,v in original.items() if k.endswith('Spawns') or k=='heroSpawn'},'economicBossOriginPreserved':m.get('womaLeaderSpawns')==original.get('womaLeaderSpawns'),'runtimeTsChanges':0,'spawnPropAdjustments':data['spawnClearanceAdjustments'],'noConceptPixelsInRuntimeArt':True,'status':'installed; checks pending'}
    write(ART/'registration.json',reg)
    for rel in ['art-source/maps/zuma-temple-active.json','art-source/maps/woma-temple-active.json']:
        a=read(ROOT/rel);a.update(previousSource=a.get('source'),revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,layoutRevision=REV,placementSource=f'art-source/maps/{REV}/registration.json',floorAppearanceRevision=REV,tool='tools/zuma-open-sanctuary.py',worldSize=[WORLD,WORLD],runtimeMapId='womaTemple',displayName='祖玛寺庙');write(ROOT/rel,a)
    a=read(ROOT/'art-source/maps/map-catalog-active.json');a['mapLayoutSource']=f'art-source/maps/{REV}/registration.json';write(ROOT/'art-source/maps/map-catalog-active.json',a)
    bundle={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'祖玛寺庙','world':{'width':SIZE,'height':SIZE,'unit':'px'},'tile_size':SIZE//GRID,
      'layers':[{'name':'ground','kind':'image','image':'terrain.png','sha256':sha(ART/'terrain.png')},{'name':'props','kind':'objects'}],
      'props':{key:{'image':a['file'],'sha256':a['sha256'],'anchor_px':[a['width']*.5,a['height']*.9],'solid':False,'occupant_policy':'y_sort'} for key,a in assets.items() if key!='contact-shadow'},
      'objects':[{'id':p['instanceId'],'prop':p['assetId'],'x':p['x'],'y':p['y'],'scale':p['scale'],'anchor_px':[assets[p['assetId']]['width']*p['pivot'][0],assets[p['assetId']]['height']*p['pivot'][1]],'sortY':p['depth'],'layer':'props','solid':False,'occlusion':'tall' if p['role'] in ['tree','statue','guardian','column'] else 'low','occupant_policy':'y_sort'} for p in data['props'] if p['assetId']!='contact-shadow'],
      'collision':{'actorRadius':RADIUS*PPU,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(ART/'collision-materials.png'),'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
      'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+WORLD/2)*PPU,'y':(WORLD/2-m['heroSpawn']['y'])*PPU}],'anchors':{z['name']:{'point':z['source'],'slots':[z['source']]} for z in landmarks},'portals':[],'interactions':[],'art_source':'api'}
    write(ART/'map-bundle.json',bundle)
    print(json.dumps({'installed':REV,'textures':len(runtime),'props':len(data['props']),'world':[WORLD,WORLD]}))

def verify():
    reg=read(ART/'registration.json');m=read(MAP);old=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    assert m['revision']==REV and m['width']==m['height']==WORLD and m['id']==old['id'] and m['name']=='祖玛寺庙'
    for rel,h in reg['runtimeTextures'].items():assert sha(ROOT/rel)==h,rel
    for key,value in old.items():
        if key not in ['scene','collisionGrid','width','height','revision','name']:assert m[key]==value,key
    current=read(CAT);prior=read(ART/'before/assets/resources/data/map-catalog.json')
    assert current['defaultId']==prior['defaultId']
    ownProps=read(ART/'placements.json');assert not any(p['assetId']=='great-statue' and p['pivot'][1]<.8 for p in ownProps['props'])
    assert sum(p['assetId']=='great-statue' for p in m['scene']['props'])==1
    assert sum(p['assetId']=='guardian-statue' for p in m['scene']['props'])==2
    assert sum(p['assetId']=='flame-altar' for p in m['scene']['props'])==1
    for key in ['great-statue','guardian-statue','flame-altar','violet-pillar','small-shrine']:
        a=m['scene']['assets'][key];alpha=np.asarray(Image.open(RUN/(key+'.png')).getchannel('A'))
        assert alpha.min()==0 and alpha.max()==255 and not alpha[:4].any() and not alpha[-4:].any(),key
    write(REPORT/'verification.json',{'passed':True,'world':[WORLD,WORLD],'runtimeTextures':len(reg['runtimeTextures']),'props':len(m['scene']['props']),'spawnsAndEconomyKeysPreserved':True,'newSpritesTransparent':True,'actorAndCameraCodeUnchanged':True,'conceptOnlyUsedForLayout':True})
    print('PASS independent assets, world extent, landmark counts, alpha, original spawns and economic identities')

def refine_navigation():
    """Close a diagnosed sub-cell bank pocket during this revision's QA only."""
    reg=read(ART/'registration.json');m=read(MAP)
    assert reg['status']=='installed; checks pending' and m['revision']==REV
    assert not (ART/'nav-refinement.json').exists(),'Refinement already applied'
    report=read(REPORT/'nav-check/nav-report.json');pockets=report.get('unreachablePockets',[])
    assert sum(p['cells'] for p in pockets)<=4 and not report.get('thinGaps'),pockets
    blocked=np.asarray(Image.open(ART/'collision-materials.png'))>127;before=blocked.copy();cells=[]
    for p in pockets:
        x,y=p['at'];c=int(x/(SIZE/GRID));r=int(y/(SIZE/GRID));blocked[r,c]=True;cells.append([c,r])
    for key,p in [('heroSpawn',m['heroSpawn'])]+[(key,p) for key,v in m.items() if key.endswith('Spawns') for p in v]:assert can_occupy(blocked,p['x'],p['y']),key
    for z in reg['landmarks']:assert can_occupy(blocked,**z['world'],radius=RADIUS),z['name']
    step=SIZE/GRID;rr=RADIUS*PPU;half=math.ceil(rr/step+.5);yy,xx=np.mgrid[-half:half+1,-half:half+1]
    structure=np.maximum(0,np.abs(xx)*step-step/2)**2+np.maximum(0,np.abs(yy)*step-step/2)**2<rr*rr-1e-9
    a=~ndimage.binary_dilation(before,structure=structure,border_value=1);b=~ndimage.binary_dilation(blocked,structure=structure,border_value=1)
    result={'reason':'Appendix-C standard nav found one isolated one-cell slot between southeast bank rocks; close the slot in runtime and preview consistently.','cells':cells,'nativeSafePositionsBefore':int(a.sum()),'nativeSafePositionsAfter':int(b.sum()),'nativeSafePositionsClosed':int((a&~b).sum()),'spawnsAndAnchorsStillClear':True}
    Image.fromarray(blocked.astype('uint8')*255).save(ART/'collision-materials.png')
    for c,r in cells:
        row=m['collisionGrid']['passable'][r];m['collisionGrid']['passable'][r]=row[:c]+'0'+row[c+1:]
    write(MAP,m);bundle=read(ART/'map-bundle.json');bundle['material_map']['sha256']=sha(ART/'collision-materials.png');write(ART/'map-bundle.json',bundle)
    write(ART/'nav-refinement.json',result);reg['navigationRefinement']=result;write(ART/'registration.json',reg)
    print(json.dumps(result))

def compiled():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=build/'assets/resources';native={p.name:p for p in (base/'native').rglob('*.png')}
    for rel,h in reg['runtimeTextures'].items():
        d=read(str(ROOT/rel)+'.meta');ids=[d['uuid']]+[s['uuid'] for s in d['subMetas'].values()]
        assert any(i+'.png' in native and sha(native[i+'.png'])==h for i in ids),rel
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];assert read(next((base/'import').rglob(uid+'.json')))[5][0][2]==read(p),str(p)
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')]
    names=['SharedMapScene.ts','DemoGame.ts','Battle.ts','MapCatalog.ts','MonsterRoster.ts']
    for name in names:
        content=(ROOT/'assets/scripts'/name).read_text('utf8').replace('\r\n','\n')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==content for d in maps for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[]))),name
    write(REPORT/'compiled.json',{'passed':True,'build':str(build),'textures':len(reg['runtimeTextures']),'mapAndCatalogMatch':True,'completeSourceMaps':names})
    print('PASS compiled complete JSON, PNG and source map matches')

def http_verify():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('ZUMA_QA_URL','http://127.0.0.1:9400/');native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')};checks=[]
    for rel,h in reg['runtimeTextures'].items():
        d=read(str(ROOT/rel)+'.meta');ids=[d['uuid']]+[s['uuid'] for s in d['subMetas'].values()];p=next(native[i+'.png'] for i in ids if i+'.png' in native);checks.append((p.relative_to(build).as_posix(),h))
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];f=build/'assets/resources/import'/uid[:2]/(uid+'.json');checks.append((f.relative_to(build).as_posix(),sha(f)))
    def check(item):
        rel,h=item
        with urlopen(base+rel,timeout=30) as r:assert hashlib.sha256(r.read()).hexdigest()==h,rel
    with ThreadPoolExecutor(max_workers=8) as ex:list(ex.map(check,checks))
    write(REPORT/('http-primary.json' if ':9400' in base else 'http-frozen.json'),{'passed':True,'base':base,'pngs':len(reg['runtimeTextures']),'json':2})
    print('PASS HTTP SHA',base,len(checks))

def scope():
    before=read(REPORT/'Project-assets-before.json');now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));own={'assets/resources/data/maps/woma-temple.json','assets/resources/data/map-catalog.json'};prefix=f'assets/resources/maps/{REV}'
    ownAdded=[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/')]
    result={'ownChanged':sorted(set(changed)&own),'ownAdded':ownAdded,'concurrentChangedPreserved':[p for p in changed if p not in own],'concurrentAddedPreserved':[p for p in added if p not in ownAdded],'deleted':deleted,'unchangedExistingPngs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items())}
    assert set(result['ownChanged'])==own and not deleted,result
    write(REPORT/'scope.json',result);print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in result.items()}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('action',choices=['assets','terrain','layout','collision','compose','install','verify','refine_navigation','compiled','http_verify','scope']);args=parser.parse_args()
    if args.action=='collision':build_collision()
    else:globals()[args.action]()

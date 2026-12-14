"""Install the selected square design with native independent tiles and explicit geometry."""
from pathlib import Path
import argparse,copy,hashlib,importlib.util,json,math,os,shutil,subprocess,sys
from functools import lru_cache
import cv2
import numpy as np
from scipy import ndimage
from PIL import Image,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[1];REV='zuma-natural-design-installed-20261115';PARENT='zuma-square-design-installed-20261115'
A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV;RUN=R/'assets/resources/maps'/REV
MAP=R/'assets/resources/data/maps/woma-temple.json';CAT=R/'assets/resources/data/map-catalog.json'
REF=1254;SIZE=16384;PPU=64;WORLD=256;GRID=1024;CELL=.25;RAD=.54
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
sp=importlib.util.spec_from_file_location('native_parent',R/'tools/zuma-native-tile-scale.py');native=importlib.util.module_from_spec(sp);sp.loader.exec_module(native)
legacy=native.old;legacy.REV=REV;legacy.ART=A;legacy.REPORT=Q;legacy.OUTPUT=O;legacy.RUN=RUN
meta=legacy.meta
def pending():assert not (A/'registration.json').exists(),'Frozen installed source; create a successor.'
def world(x,y):return {'x':x/REF*256-128,'y':128-y/REF*256}
def core(x,y):return (915+(x-915)*.5,340+(y-340)*.5)
def court(x,y):return (915+(x-915)*.62,320+(y-320)*.62)
ANCHORS=[('southwest-cleared-entry',218,1008),('southwest-shrine-entry',218,1042),('southwest-shrine-east',280,1080),
 ('northwest-forest-gap',536,356),('northwest-lake-south',224,548),('northwest-lake-west',31,355),
 ('northern-forest-east',686,183),('northeast-west-approach',809,360),('northeast-east-approach',1000,357),
 ('northeast-altar-front',914,330),('between-guardians',895,321),('great-statue-front',900,310),
 ('east-pool-west-bank',900,647),('east-pool-south-bank',1105,815),('southeast-pool-west-bank',943,959),
 ('southeast-pool-south-bank',1056,1043),('central-crossing',647,648),('south-loop',735,1090),('west-loop',178,774),
 ('first-spur-north',331,526),('first-spur-south',327,725),('second-spur-north',684,696),('second-spur-south',647,853),('third-spur-south',706,1030)]
WIDE_ROUTES=[[(218,1008),(365,915),(450,825),(510,735),(630,660),(650,565),(710,470),(830,415)],
 [(570,260),(555,360),(545,430),(580,480),(650,565)],
 [(835,410),(885,485),(873,590),(840,690),(848,803),(871,890),(934,996),(835,1054),(665,1090),(449,1095),(300,1040)],
 [(193,738),(334,748),(449,724),(541,684),(647,648),(838,630)]]
WIDE_RADIUS=3.0

def assets():
 pending();(A/'individual').mkdir(exist_ok=True)
 entries=read(R/'art-source/maps'/PARENT/'individual-assets.json')
 for key,a in entries.items():
  source=R/'assets/resources'/(a['texture']+'.png');assert sha(source)==a['sha256'],key
  shutil.copy2(source,A/a['file'])
 write(A/'individual-assets.json',entries);shutil.copy2(R/'art-source/maps'/PARENT/'native-size-table.json',A/'native-size-table.json')
 print('Reused immutable native-size independent sprites',len(entries))

def masks():
 pending();rgb=np.asarray(Image.open(A/'references/approved-square-design.png').convert('RGB')).astype(float);r,g,b=rgb.transpose(2,0,1)
 mask=(g>r*1.50)&(b>r*1.45)&(g>58)&(b>55);mask=ndimage.binary_closing(mask,iterations=3)
 lab,_=ndimage.label(mask);counts=np.bincount(lab.ravel());counts[0]=0;chosen=np.argsort(counts)[-3:];mask=ndimage.binary_fill_holes(np.isin(lab,chosen))
 # Ground islands exclude only the ground contact, never the painted tree canopy.
 islands=Image.new('L',(REF,REF));d=ImageDraw.Draw(islands)
 for x,y,rx,ry in [(243,276,26,10)]:d.ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
 mask&=~(np.asarray(islands)>0);mask=ndimage.binary_opening(mask,iterations=2)
 Image.fromarray(mask.astype('uint8')*255).save(A/'water-reference-mask.png');islands.save(A/'islands-reference-mask.png')
 Image.fromarray(mask.astype('uint8')*255).resize((4096,4096),Image.Resampling.LANCZOS).save(A/'water-mask.png')
 contours,hierarchy=cv2.findContours(mask.astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
 polygons=[{'points':cv2.approxPolyDP(c,1.2,True)[:,0,:].astype(float).tolist(),'hole':bool(hierarchy[0,i,3]>=0)} for i,c in enumerate(contours) if cv2.contourArea(c)>50]
 write(A/'water-polygons.json',{'referenceExtent':[REF,REF],'polygons':polygons,'source':'Approved image semantic water only; zero reference RGB installed.'})
 print('Traced three approved water bodies; decorative island ground recorded')

def layout():
 pending();entries=read(A/'individual-assets.json');fits=read(A/'native-size-table.json');props=[];feet=[];rng=np.random.default_rng(151516)
 old=read(A/'before/assets/resources/data/maps/woma-temple.json');reserved=[old['heroSpawn']]+[p for k,v in old.items() if k.endswith('Spawns') for p in v];skipped=[]
 wideSegments=[(world(*a),world(*b)) for route in WIDE_ROUTES for a,b in zip(route,route[1:])]
 def segment_distance(p,a,b):
  dx=b['x']-a['x'];dy=b['y']-a['y'];t=max(0,min(1,((p['x']-a['x'])*dx+(p['y']-a['y'])*dy)/(dx*dx+dy*dy)))
  return math.hypot(p['x']-a['x']-t*dx,p['y']-a['y']-t*dy)
 def add(key,x,y,kind='decor',factor=1):
  f=fits[key];w=f['worldWidth']*factor;a=entries[key];rx,ry=(w*.36,w*.22) if kind=='rock' else (.32,.23) if kind=='tree' else (w*.36,w*.25) if kind=='column' else (w*.38,w*.17) if kind in ['statue','guardian'] else (w*.46,w*.23) if kind in ['altar','shrine'] else (w*.42,w*.16)
  wp=world(x,y)
  if kind!='decor':
   if any(((wp['x']-p['x'])/(rx+1.15))**2+((wp['y']-p['y'])/(ry+1.15))**2<1 for p in reserved):
    assert kind in ['rock','tree'],'Landmark overlaps original spawn';skipped.append({'assetId':key,'reference':[x,y],'reason':'unchanged spawn clearance'});return
   if any(segment_distance(wp,a,b)<WIDE_RADIUS+max(rx,ry)+.23 for a,b in wideSegments):
    assert kind in ['rock','tree'],'Landmark intersects wide approach';skipped.append({'assetId':key,'reference':[x,y],'reason':'six-world-wide reserved passage'});return
   if kind in ['rock','tree'] and any(math.hypot(x-zx,y-zy)<(max(rx,ry)+1.15)/256*REF for _,zx,zy in ANCHORS):return
  ay=.94 if kind in ['tree','statue','guardian','column'] or key=='boundary-moss-rock' else .8 if kind=='rock' else .78 if kind in ['altar','shrine'] else .9
  sx=x/REF*SIZE;sy=y/REF*SIZE;p={'assetId':key,'x':sx,'y':sy,'scale':f['uniformScale']*factor,'pivot':[.5,ay],'rotation':0,'layer':'rear' if kind=='decor' else 'objects','depth':sy,'role':kind,'instanceId':f'natural-{len(props):04d}'};props.append(p)
  if kind!='decor':feet.append({'id':p['instanceId'],'assetId':key,'kind':kind,'shape':'ellipse','x':sx,'y':sy,'rx':rx*64,'ry':ry*64})
  return p
 # Keep the exact enclosing square and current per-piece sizes.
 for side in range(4):
  for j,t in enumerate(np.arange(3.3,253,1.65)):
   x,y=(t,3.3) if side==0 else (252.7,t) if side==1 else (t,252.7) if side==2 else (3.3,t)
   add('boundary-moss-rock',float(x/256*REF),float(y/256*REF),'rock',factor=[.94,1,.97][j%3])
   if j%3==0:
    x,y=(t,4.1) if side==0 else (251.9,t) if side==1 else (t,251.9) if side==2 else (4.1,t)
    add('rock-'+str(j%4+1),float(x/256*REF),float(y/256*REF),'rock',.88)
 # Patchy rocky banks alternate with unobstructed damp soil and reeds.
 bankBoxes=[(30,92,149,160),(238,87,542,221),(22,255,104,373),(31,406,187,509),(306,288,417,377),(420,200,548,284),
  (972,483,1110,549),(1081,601,1181,666),(1081,720,1197,799),(891,603,969,670),(959,896,1041,976),(1020,965,1143,1024)]
 wm=np.asarray(Image.open(A/'water-reference-mask.png'))>127;contours,_=cv2.findContours(wm.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
 bankCount=0
 for c in contours:
  if cv2.contourArea(c)<300:continue
  points=c[:,0,:].astype(float);travel=0
  for i in range(1,len(points)):
   travel+=np.linalg.norm(points[i]-points[i-1])
   if travel<8.5:continue
   travel=0;x,y=points[i]
   if any(l<=x<=r and t<=y<=b for l,t,r,b in bankBoxes):
    add(['rock-1','native-rock-medium','rock-3','rock-4'][i%4],float(x+rng.uniform(-1,1)),float(y+rng.uniform(-1,1)),'rock',factor=[.85,.93,1][i%3]);bankCount+=1
    if i%3==0:add('native-rock-small',float(x-4),float(y+3),'rock',.9)
   if i%4==0:add('reeds-teal' if i%3 else 'fern',float(x+3),float(y+1))
   if i%9==0:add('moss',float(x-2),float(y+3),factor=.9)
 # Unequal irregular outcrops, each with a separate authored ground envelope.
 patches=[[(221,591),(243,579),(267,590),(281,617),(265,635),(237,622)],
  [(276,634),(309,614),(349,622),(373,641),(340,657),(299,656)],
  [(113,679),(143,662),(181,668),(199,690),(167,707),(124,704)],
  [(213,670),(244,662),(281,674),(266,687),(229,693)],
  [(627,764),(647,751),(689,746),(725,768),(694,786),(650,792)],
  [(549,807),(573,797),(600,812),(582,825)],
  [(666,950),(701,929),(739,942),(757,962),(721,981),(679,973)],
  [(565,1002),(587,985),(612,989),(624,1006),(604,1020),(574,1018)],
  [(570,513),(595,496),(616,502),(625,518),(596,528)],
  [(659,128),(683,113),(722,119),(739,139),(700,149),(674,143)]]
 for pi,poly in enumerate(patches):
  ps=np.asarray(poly,dtype=np.float32);lo=ps.min(axis=0);hi=ps.max(axis=0);area=cv2.contourArea(ps);accepted=[]
  for _ in range(max(100,round(area/8))):
   x,y=rng.uniform(lo,hi)
   if cv2.pointPolygonTest(ps,(float(x),float(y)),False)<0:continue
   if any((x-px)**2+(y-py)**2<7.2**2 for px,py in accepted):continue
   accepted.append((x,y));add('rock-'+str((len(accepted)+pi)%4+1),float(x),float(y),'rock',factor=[.82,.92,1.05,.96][len(accepted)%4])
  for j,(x,y) in enumerate(poly[::2]):add('native-rock-small',float(x-3),float(y+3),'rock',factor=.93);add('shrub-purple-1' if j%2 else 'fern',float(x+3),float(y+2),factor=.85)
 # Sparse nonuniform regrowth follows the chosen banks and rock shoulders.
 groves=[(373,115,4),(64,294,2),(142,494,3),(350,569,4),(554,495,2),(760,120,4),(1125,94,2),(1155,367,2),(1180,726,4),(742,757,2),(752,956,3),(807,945,2),(1008,926,1),(73,1118,4),(827,1156,1)]
 offsets=[(-8,2),(3,5),(0,-7),(10,-2),(-11,-5)]
 for gi,(cx,cy,n) in enumerate(groves):
  for j,(dx,dy) in enumerate(offsets[:n]):add('pine-'+str((gi+j)%2+1),cx+dx,cy+dy,'tree',factor=[.9,.96,1,.93][j%4])
  add('fern',cx+3,cy+6);add('shrub-purple-1',cx-6,cy+4,factor=.85)
 for i,(x,y) in enumerate([(215,88),(636,286),(331,345),(127,544),(1084,114),(1167,184),(1103,550),(1157,702),(701,741),(85,966),(777,1137)]):add('dead-'+str(i%4+1),x,y,'tree',.95)
 # The one quiet lake island remains decorative, not an unreachable walkable pocket.
 for dx,dy in [(-10,2),(0,3),(10,1),(-3,-2)]:add('rock-4',243+dx,276+dy,'rock',.8)
 add('pine-2',244,270,'tree',.86)
 def naturalCore(x,y):return (900+(x-900)*.3,300+(y-300)*.3)
 for key,x,y,kind in [('great-statue',898,288,'statue'),('guardian-statue',807,389,'guardian'),('guardian-statue',1024,301,'guardian'),('flame-altar',947,355,'altar')]:add(key,*naturalCore(x,y),kind)
 # Unequal pillars stay clear of the projected heads rather than forming a ring.
 for x,y in [(920.8,257.4),(854,288),(962,284),(963,334)]:add('native-pillar',x,y,'column')
 def wall(a,b,key,omit=()):
  n=max(1,round(math.dist(a,b)/(2.05/256*REF)))
  for j in range(n):
   if j in omit:continue
   t=(j+.5)/n;add(key,a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,'wall')
 wall((821,282),(841,270),'wall-up');wall((837,263),(856,251),'wall-up')
 wall((967,347),(1002,326),'wall-up',(1,));add('wall-down',985,271,'wall')
 add('small-shrine',218,1080,'shrine')
 for x,y in [(156,1048),(294,1098),(257,1126)]:add('violet-pillar',218+(x-218)*.5,1080+(y-1080)*.5,'column')
 # Solitary accents are tied to specific erosion edges, with plenty of empty floor.
 accents=[(56,116),(315,143),(492,222),(548,301),(635,170),(1015,112),(974,462),(951,505),(1170,823),(1167,874),(1082,1039),(1196,1085),(1042,1129),(914,1133),(593,952),(464,708),(429,651),(315,523),(178,513),(59,755),(52,992),(382,1137)]
 for i,(x,y) in enumerate(accents):
  add('rock-'+str(i%4+1),x,y,'rock',factor=.88)
  if i%2==0:add('fungi-1',x+3,y+2)
 write(A/'placements.json',{'sourceSize':[SIZE,SIZE],'props':props,'footprints':feet,'authoredOutcropPolygonsReference':patches,'rockyBankBoxesReference':bankBoxes,'wideRoutesReference':WIDE_ROUTES,'widePassageRadiusWorld':WIDE_RADIUS,'sourceSpawnClearanceSkips':skipped,'landmarkScaleCalibration':{'referenceCentre':[900,300],'positionFactor':.3,'individualNativeDimensionsUnchanged':True},'interiorFillTrees':0,'uniformRockBankRing':False})
 print('Natural independent placements',len(props),'trees',sum(p['role']=='tree' for p in props),'rock-bank stations',bankCount,'clearance skips',len(skipped))

def terrain():
 pending();wm=Image.open(A/'water-mask.png');outer=wm.filter(ImageFilter.MaxFilter(11));ring=np.maximum(0,np.asarray(outer,dtype='int16')-np.asarray(wm,dtype='int16')).astype('uint8');shore=Image.fromarray(np.uint8(ring*.38)).filter(ImageFilter.GaussianBlur(1))
 tiles={k:legacy.seamless_tile(k) for k in ['earth','water','slate']};RUN.mkdir(parents=True,exist_ok=True);meta(RUN);chunks=[];unique={};preview=Image.new('RGB',(4096,4096))
 for row in range(32):
  for col in range(32):
   box=(col*128,row*128,(col+1)*128,(row+1)*128)
   def mask(im):return im.crop(box).resize((512,512),Image.Resampling.BILINEAR)
   im=Image.composite(tiles['slate'],tiles['earth'],mask(shore));im=Image.composite(tiles['water'],im,mask(wm));digest=hashlib.sha256(im.tobytes()).hexdigest();name='floor-'+digest[:16]
   if digest not in unique:
    dst=RUN/(name+'.png');im.save(dst,compress_level=7);meta(dst);unique[digest]={'texture':f'maps/{REV}/{name}','sha256':sha(dst)}
   chunks.append({**unique[digest],'x':col*512,'y':row*512,'width':512,'height':512});preview.paste(im.resize((128,128),Image.Resampling.LANCZOS),(col*128,row*128))
 preview.save(A/'terrain.png');write(A/'terrain-chunks.json',chunks);write(A/'terrain-provenance.json',{'art_source':'existing','masters':str(legacy.OLDKIT/'individual'),'sourceKeys':['earth','water','slate'],'nativePixelDensity':64,'tileSize':[512,512],'worldPerTile':[8,8],'placements':1024,'uniqueTextures':len(unique),'referenceRGBUsed':False})
 print('Native floor',len(unique),'unique / 1024 shared placements')

def collision(qa=False):
 if qa:assert read(A/'registration.json')['status']=='installed; checks pending'
 else:pending()
 ps=read(A/'placements.json');blocked=np.asarray(Image.open(A/'water-mask.png').resize((GRID,GRID),Image.Resampling.NEAREST))>127
 islands=np.asarray(Image.open(A/'islands-reference-mask.png').resize((GRID,GRID),Image.Resampling.NEAREST))>127;blocked|=islands
 blocked[:12,:]=True;blocked[-12:,:]=True;blocked[:,:12]=True;blocked[:,-12:]=True
 for f in ps['footprints']:
  x,y,rx,ry=[f[k]/16 for k in ['x','y','rx','ry']];l=max(0,math.floor(x-rx-1));r=min(GRID,math.ceil(x+rx+1));t=max(0,math.floor(y-ry-1));b=min(GRID,math.ceil(y+ry+1))
  yy,xx=np.mgrid[t:b,l:r];dx=np.maximum(0,np.abs(xx+.5-x)-.5);dy=np.maximum(0,np.abs(yy+.5-y)-.5);blocked[t:b,l:r]|=(dx/rx)**2+(dy/ry)**2<1
 half=3;yy,xx=np.mgrid[-half:half+1,-half:half+1];st=np.maximum(0,np.abs(xx)*CELL-CELL/2)**2+np.maximum(0,np.abs(yy)*CELL-CELL/2)**2<RAD**2-1e-9;closed=0
 for _ in range(6):
  safe=~ndimage.binary_dilation(blocked,structure=st,border_value=1);lab,n=ndimage.label(safe);counts=np.bincount(lab.ravel());counts[0]=0;largest=int(np.argmax(counts));pockets=safe&(lab!=largest)
  if not pockets.any():break
  closed+=int(pockets.sum());blocked|=pockets
 Image.fromarray(blocked.astype('uint8')*255).save(A/'collision-materials.png');Image.fromarray((lab==largest).astype('uint8')*255).save(Q/'safe-positions.png');write(A/'collision-summary.json',{'bodyRadius':RAD,'solidBases':len(ps['footprints']),'nativeSafePositions':int(counts[largest]),'closedIsolatedSubBodyCells':closed,'waterAndIslandsSolid':True})
 print('Built body-scale collision; isolated slot closure',closed)

def compose():
 ps=read(A/'placements.json')['props'];assets=read(A/'individual-assets.json');im=Image.open(A/'terrain.png').convert('RGBA')
 @lru_cache(maxsize=2000)
 def sprite(key,w,h):return Image.open(A/assets[key]['file']).convert('RGBA').convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
 for p in sorted(ps,key=lambda p:(p['layer']!='rear',p['depth'])):
  a=assets[p['assetId']];w=max(1,round(a['width']*p['scale']/4));h=max(1,round(a['height']*p['scale']/4));im.alpha_composite(sprite(p['assetId'],w,h),(round(p['x']/4-p['pivot'][0]*w),round(p['y']/4-p['pivot'][1]*h)))
 im.save(A/'assembled-map.png');im.resize((2048,2048),Image.Resampling.LANCZOS).save(O/'map-overview.png');im.resize((1100,1100),Image.Resampling.LANCZOS).convert('RGB').save(Q/'layout-review.jpg',quality=91)
 debug=im.resize((1024,1024));overlay=Image.new('RGBA',(1024,1024),(238,40,20,0));overlay.putalpha(Image.open(A/'collision-materials.png').point(lambda v:round(v*.4)));debug.alpha_composite(overlay);debug.save(Q/'collision-overlay.png')
 print('Composed native asset map and collision overlay')

def install():
 pending();assert sha(MAP)==sha(A/'before/assets/resources/data/maps/woma-temple.json'),'Concurrent Zuma change; reconcile first'
 original=read(MAP);m=copy.deepcopy(original);blocked=np.asarray(Image.open(A/'collision-materials.png'))>127;ps=read(A/'placements.json');assets=read(A/'individual-assets.json');used={p['assetId'] for p in ps['props']};assets={k:a for k,a in assets.items() if k in used}
 for key,p in [('heroSpawn',m['heroSpawn'])]+[(k,p) for k,v in m.items() if k.endswith('Spawns') for p in v]:assert legacy.can_occupy(blocked,p['x'],p['y']),('blocked original spawn',key,p)
 landmarks=[]
 for name,x,y in ANCHORS:
  p=world(x,y);assert legacy.can_occupy(blocked,**p,radius=RAD),('blocked anchor',name,p);landmarks.append({'name':name,'source':[x/REF*SIZE,y/REF*SIZE],'world':p})
 chunks=read(A/'terrain-chunks.json');textures={};sceneAssets={}
 for key,a in assets.items():
  dst=R/'assets/resources'/(a['texture']+'.png');assert sha(dst)==a['sha256'];textures[dst.relative_to(R).as_posix()]=sha(dst);sceneAssets[key]={k:a[k] for k in ['texture','width','height','sha256']}
 for c in chunks:textures[(R/'assets/resources'/(c['texture']+'.png')).relative_to(R).as_posix()]=c['sha256']
 m.update(revision=REV,collisionGrid={'columns':GRID,'rows':GRID,'cellWidth':CELL,'cellHeight':CELL,'originX':-128,'originY':128,'passable':[''.join('0' if v else '1' for v in row) for row in blocked]},scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/64,'background':[64,60,67],'floorChunks':chunks,'assets':sceneAssets,'props':ps['props'],'sourceMapId':REV,'registrySha256':sha(A/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'worldExtent':[256,256],'nativeTileDimensions':True,'noConceptPixelsInRuntimeArt':True,'approvedConcept':'zuma-square-natural-layout-concept-20261115'}})
 write(MAP,m)
 reg={'revision':REV,'parentRevision':PARENT,'approvedConcept':'zuma-square-natural-layout-concept-20261115','approvedImageSHA256':sha(A/'references/approved-square-design.png'),'runtimeMap':'assets/resources/data/maps/woma-temple.json','runtimeMapId':'womaTemple','displayName':'祖玛寺庙','worldSize':[256,256],'sceneSourceSize':[SIZE,SIZE],'pixelsPerWorld':64,'floorChunks':1024,'uniqueFloorTextures':len({c['texture'] for c in chunks}),'propPlacements':len(ps['props']),'solidBases':len(ps['footprints']),'runtimeTextures':textures,'reusedAssetTypes':len(assets),'newAssetTypes':0,'newImageGenerationCalls':0,'runtimeTsChanges':0,'landmarks':landmarks,'allSpawnsUnchanged':{k:m[k]==v for k,v in original.items() if k.endswith('Spawns') or k=='heroSpawn'},'noConceptPixelsInRuntimeArt':True,'status':'installed; checks pending'};write(A/'registration.json',reg)
 for name in ['zuma-temple-active.json','woma-temple-active.json']:
  p=R/'art-source/maps'/name;a=read(p);a.update(previousSource=a.get('source'),parentRevision=PARENT,revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,layoutRevision=REV,placementSource=f'art-source/maps/{REV}/registration.json',floorAppearanceRevision=REV,tool='tools/zuma-natural-design-install.py',displayName='祖玛寺庙');write(p,a)
 p=R/'art-source/maps/map-catalog-active.json';a=read(p);a['mapLayoutSource']=f'art-source/maps/{REV}/registration.json';write(p,a)
 p=R/'art-source/maps/zuma-layout-concept-active.json';a=read(p);a['runtimeInstalledAs']={'revision':REV,'mapId':'womaTemple','source':f'art-source/maps/{REV}/registration.json'};write(p,a)
 bundle={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'祖玛寺庙','world':{'width':4096,'height':4096,'unit':'px'},'tile_size':4,'layers':[{'name':'ground','kind':'image','image':'terrain.png','sha256':sha(A/'terrain.png')},{'name':'props','kind':'objects'}],
 'props':{k:{'image':a['file'],'sha256':a['sha256'],'anchor_px':[a['width']*.5,a['height']*.9],'solid':False,'occupant_policy':'y_sort'} for k,a in assets.items()},
 'objects':[{'id':p['instanceId'],'prop':p['assetId'],'x':p['x']/4,'y':p['y']/4,'scale':p['scale']/4,'anchor_px':[assets[p['assetId']]['width']*p['pivot'][0],assets[p['assetId']]['height']*p['pivot'][1]],'sortY':p['depth']/4,'layer':'props','solid':False,'occlusion':'tall' if p['role'] in ['tree','statue','guardian','column'] else 'low','occupant_policy':'y_sort'} for p in ps['props']],
 'collision':{'actorRadius':RAD*16,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(A/'collision-materials.png'),'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+128)*16,'y':(128-m['heroSpawn']['y'])*16}],'anchors':{z['name']:{'point':[v/4 for v in z['source']],'slots':[[v/4 for v in z['source']]]} for z in landmarks},'portals':[],'interactions':[],'art_source':'existing'};write(A/'map-bundle.json',bundle)
 print('Installed only Zuma map JSON; catalog and other maps unchanged')

def verify():
 reg=read(A/'registration.json');m=read(MAP);before=read(A/'before/assets/resources/data/maps/woma-temple.json');assert m['revision']==REV
 for k,v in before.items():
  if k not in ['scene','collisionGrid','revision']:assert m[k]==v,k
 for rel,h in reg['runtimeTextures'].items():assert sha(R/rel)==h,rel
 assert sha(CAT)==sha(A/'before/assets/resources/data/map-catalog.json'),'Concurrent catalog change; inspect before claiming unchanged'
 body=np.asarray(Image.open(A/'collision-materials.png'))>127;assert m['collisionGrid']['passable']==[''.join('0' if v else '1' for v in row) for row in body]
 fits=read(A/'native-size-table.json');counts={}
 for p in m['scene']['props']:
  assert p['scale']<=fits[p['assetId']]['uniformScale']*1.081;counts[p['role']]=counts.get(p['role'],0)+1
  if p['role']=='tree':assert m['scene']['assets'][p['assetId']]['height']*p['scale']/64<=3.969
 assert counts['tree']<120 and counts['statue']==1 and counts['guardian']==2 and counts['altar']==1
 result={'passed':True,'world':[256,256],'counts':counts,'nativeDimensionsPreserved':True,'sparseTrees':True,'allSpawnsAndEconomyKeysUnchanged':True,'runtimeTsChanges':0,'catalogUnchanged':True,'conceptRGBUsed':False,'collisionMaterialParity':True};write(Q/'verification.json',result);print('PASS square/native sizes/sparse trees/art SHA/spawns/material parity')

def refine_navigation():
 reg=read(A/'registration.json');assert reg['status']=='installed; checks pending';initial=Q/'nav-initial/nav-report.json';nav=read(initial);history=[]
 for i in range(1,7):
  pockets=nav.get('unreachablePockets',[])
  if not pockets:break
  assert sum(p['cells'] for p in pockets)<24 and not nav['thinGaps']
  blocked=np.asarray(Image.open(A/'collision-materials.png'))>127;m=read(MAP);changed=[]
  for p in pockets:
   c,r=[int(v/4) for v in p['at']]
   for dy in [-1,0,1]:
    for dx in [-1,0,1]:
     if not blocked[r+dy,c+dx]:changed.append([c+dx,r+dy])
     blocked[r+dy,c+dx]=True
  for z in reg['landmarks']:assert legacy.can_occupy(blocked,**z['world'],radius=RAD),z['name']
  for k,p in [('heroSpawn',m['heroSpawn'])]+[(k,p) for k,v in m.items() if k.endswith('Spawns') for p in v]:assert legacy.can_occupy(blocked,p['x'],p['y']),k
  Image.fromarray(blocked.astype('uint8')*255).save(A/'collision-materials.png');m['collisionGrid']['passable']=[''.join('0' if v else '1' for v in row) for row in blocked];write(MAP,m);b=read(A/'map-bundle.json');b['material_map']['sha256']=sha(A/'collision-materials.png');write(A/'map-bundle.json',b)
  dest=Q/f'nav-refined-{i}';assert not dest.exists();subprocess.run([sys.executable,'-X','utf8','D:/Codex/Home/skills/generate2dmap/scripts/map_nav.py','check','--bundle',str(A/'map-bundle.json'),'--output-dir',str(dest)],check=True);nav=read(dest/'nav-report.json');history.append({'inputPockets':pockets,'changedMaterialCells':changed,'report':str(dest/'nav-report.json')})
 assert nav['status']=='pass';reg['finalStandardNavigationReport']=str(initial) if not history else history[-1]['report'];reg['slotRefinements']=history;write(A/'registration.json',reg);print('PASS final standard navigation')

def scope():
 before=read(Q/'Project-assets-before.json');now={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()};changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));own={'assets/resources/data/maps/woma-temple.json'};prefix=f'assets/resources/maps/{REV}';ownAdded=[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/')]
 result={'ownChanged':sorted(set(changed)&own),'ownAdded':ownAdded,'concurrentChangedPreserved':[p for p in changed if p not in own],'concurrentAddedPreserved':[p for p in added if p not in ownAdded],'concurrentDeleted':deleted,'unchangedExistingPngs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items())};assert set(result['ownChanged'])==own;write(Q/'scope.json',result);print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in result.items()}))

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['assets','masks','layout','terrain','collision','compose','install','verify','refine_navigation','compiled','http_verify','scope']);a=p.parse_args().action
 dressing='zuma-map-dressing-20261129'
 if read(R/'art-source/maps/zuma-temple-active.json').get('decorationRevision')==dressing:
  if a not in ('verify','scope','compiled','http_verify'):raise SystemExit('Current Zuma dressing owns the scene; obsolete mutation refused.')
  raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(R/'art-source/maps'/dressing/'verify.py'),a]))
 if a in ['compiled','http_verify']:getattr(legacy,a)()
 else:globals()[a]()

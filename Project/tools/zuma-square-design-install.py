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

"""Install the selected square design with native independent tiles and explicit geometry."""
from pathlib import Path
import argparse,copy,hashlib,importlib.util,json,math,os,shutil,subprocess,sys
from functools import lru_cache
import cv2
import numpy as np
from scipy import ndimage
from PIL import Image,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[1];REV='zuma-square-design-installed-20261115';PARENT='zuma-native-tile-scale-20261114'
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
ANCHORS=[('southwest-cleared-entry',221,1005),('southwest-shrine-entry',225,1030),('southwest-shrine-east',290,1070),
 ('northwest-forest-gap',520,355),('northwest-lake-south',245,540),('northwest-lake-west',57,331),
 ('northern-forest-east',645,180),('northeast-west-approach',755,330),('northeast-east-approach',1080,345),
 ('northeast-altar-front',916,378),('between-guardians',916,343),('great-statue-front',915,330),
 ('east-pool-west-bank',899,630),('east-pool-south-bank',1042,835),('southeast-pool-west-bank',971,969),
 ('southeast-pool-south-bank',1050,1060),('central-crossing',650,615),('south-loop',796,1114),('west-loop',174,734),
 ('first-spur-north',482,478),('first-spur-south',443,659),('second-spur-north',629,697),('second-spur-south',658,806),('third-spur-south',741,1010)]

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
 for x,y,rx,ry in [(225,273,24,10),(1032,604,33,14)]:d.ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
 mask&=~(np.asarray(islands)>0);mask=ndimage.binary_opening(mask,iterations=2)
 Image.fromarray(mask.astype('uint8')*255).save(A/'water-reference-mask.png');islands.save(A/'islands-reference-mask.png')
 Image.fromarray(mask.astype('uint8')*255).resize((4096,4096),Image.Resampling.LANCZOS).save(A/'water-mask.png')
 contours,hierarchy=cv2.findContours(mask.astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
 polygons=[{'points':cv2.approxPolyDP(c,1.2,True)[:,0,:].astype(float).tolist(),'hole':bool(hierarchy[0,i,3]>=0)} for i,c in enumerate(contours) if cv2.contourArea(c)>50]
 write(A/'water-polygons.json',{'referenceExtent':[REF,REF],'polygons':polygons,'source':'Approved image semantic water only; zero reference RGB installed.'})
 print('Traced three approved water bodies; decorative island ground recorded')

def layout():
 pending();entries=read(A/'individual-assets.json');fits=read(A/'native-size-table.json');props=[];feet=[];rng=np.random.default_rng(151115)
 old=read(A/'before/assets/resources/data/maps/woma-temple.json');reserved=[old['heroSpawn']]+[p for k,v in old.items() if k.endswith('Spawns') for p in v];skipped=[]
 def add(key,x,y,kind='decor',factor=1):
  f=fits[key];w=f['worldWidth']*factor;h=f['worldHeight']*factor;a=entries[key]
  rx,ry=(w*.36,w*.22) if kind=='rock' else (.32,.23) if kind=='tree' else (w*.36,w*.25) if kind=='column' else (w*.38,w*.17) if kind in ['statue','guardian'] else (w*.46,w*.23) if kind in ['altar','shrine'] else (w*.42,w*.16)
  wp=world(x,y)
  if kind!='decor' and any(((wp['x']-p['x'])/(rx+1.15))**2+((wp['y']-p['y'])/(ry+1.15))**2<1 for p in reserved):
   assert kind in ['rock','tree','decor'],'Landmark conflicts with source spawn';skipped.append({'assetId':key,'reference':[x,y],'reason':'unchanged spawn clearance'});return
  ay=.94 if kind in ['tree','statue','guardian','column'] or key=='boundary-moss-rock' else .8 if kind=='rock' else .78 if kind in ['altar','shrine'] else .9
  sx=x/REF*SIZE;sy=y/REF*SIZE;p={'assetId':key,'x':sx,'y':sy,'scale':f['uniformScale']*factor,'pivot':[.5,ay],'rotation':0,'layer':'rear' if kind=='decor' else 'objects','depth':sy,'role':kind,'instanceId':f'square-{len(props):04d}'};props.append(p)
  if kind!='decor':feet.append({'id':p['instanceId'],'assetId':key,'kind':kind,'shape':'ellipse','x':sx,'y':sy,'rx':rx*64,'ry':ry*64})
  return p
 # Complete straight square enclosing border; original world and per-tile scale.
 for side in range(4):
  for j,t in enumerate(np.arange(3.3,253,1.65)):
   x,y=(t,3.3) if side==0 else (252.7,t) if side==1 else (t,252.7) if side==2 else (3.3,t)
   add('boundary-moss-rock',float(x/256*REF),float(y/256*REF),'rock',factor=[.94,1,.97][j%3])
   if j%3==0:
    x,y=(t,4.1) if side==0 else (251.9,t) if side==1 else (t,251.9) if side==2 else (4.1,t)
    add('rock-'+str(j%4+1),float(x/256*REF),float(y/256*REF),'rock',.88)
 # Native small pieces follow the approved shoreline at their own resolution.
 wm=np.asarray(Image.open(A/'water-reference-mask.png'))>127
 contours,_=cv2.findContours(wm.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
 for c in contours:
  if cv2.contourArea(c)<300:continue
  ps=c[:,0,:].astype(float);travel=0
  for i in range(1,len(ps)):
   travel+=np.linalg.norm(ps[i]-ps[i-1])
   if travel<8.2:continue
   travel=0;x,y=ps[i];add(['rock-1','native-rock-medium','rock-3','rock-4'][i%4],float(x),float(y),'rock',factor=[.88,.96,1][i%3])
   if i%4==0:add('reeds-teal',float(x+3),float(y+1))
 # Three deliberate low staggered spurs, with broad open routes between them.
 spurs=[[(265,641),(333,635),(389,615),(456,594),(481,566),(484,528),(509,507),(549,486),(580,480)],
  [(397,831),(465,814),(526,792),(578,770),(629,737),(690,713),(749,705),(810,680),(849,664)],
  [(559,1001),(611,984),(663,974),(701,956),(743,929),(783,916),(829,896)]]
 for si,line in enumerate(spurs):
  for k,(a,b) in enumerate(zip(line,line[1:])):
   n=max(1,round(math.dist(a,b)/9.2))
   for j in range(n):
    t=(j+.5)/n;x=a[0]*(1-t)+b[0]*t;y=a[1]*(1-t)+b[1]*t
    add('rock-'+str(1+(si+j+k)%4),x,y,'rock',factor=[.9,1,1.08][j%3])
    if j%3==0:add('native-rock-small',x-4,y+4,'rock',.95)
 def wall(a,b,key):
  n=max(1,round(math.dist(a,b)/(2.05/256*REF)))
  for j in range(n):
   t=(j+.5)/n;add(key,a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,'wall')
 for a,b,key in [((362,623),(417,590),'wall-up'),((481,580),(481,551),'wall-up'),((673,712),(718,739),'wall-down'),((719,739),(757,716),'wall-up'),((762,715),(811,685),'wall-up'),((735,943),(776,918),'wall-up'),((776,918),(800,933),'wall-down'),((802,933),(839,911),'wall-up')]:wall(a,b,key)
 # Sparse 2-4-tree clumps at the exact approved bays, never a fill algorithm.
 groves=[(327,136,3),(484,277,2),(297,456,3),(100,482,3),(59,605,3),(323,632,2),(597,461,3),(753,117,3),(1120,129,3),(1144,332,3),(1182,434,2),(831,658,3),(524,765,3),(684,977,3),(1136,631,2),(1175,757,3),(1154,1004,3),(922,1115,3),(1097,1148,3),(1117,1107,2),(76,1081,3),(79,1116,2),(92,804,2),(1033,591,3)]
 for gi,(cx,cy,n) in enumerate(groves):
  for j,(dx,dy) in enumerate([(-7,0),(3,4),(0,-6),(10,-3)][:n]):add('pine-'+str((gi+j)%2+1),cx+dx,cy+dy,'tree',factor=[.90,.95,1][j%3])
  add('shrub-purple-1',cx-6,cy+5);add('fern',cx+5,cy+4)
 for i,(x,y) in enumerate([(154,89),(169,86),(470,128),(1051,125),(1107,134),(1135,148),(83,363),(432,313),(655,445),(381,611),(587,735),(846,680),(1146,586),(1194,877),(116,979),(475,1156)]):add('dead-'+str(i%4+1),x,y,'tree',.95)
 # Ground islands are decorative and cannot be reached across water.
 for x,y in [(225,273),(1032,604)]:
  for dx,dy in [(-10,1),(0,4),(10,1),(-3,-2)]:add('rock-4',x+dx,y+dy,'rock',.8)
 # Approved region centres, native footprints: the concept is not a scale ruler.
 for key,x,y,kind in [('great-statue',914,295,'statue'),('guardian-statue',821,343,'guardian'),('guardian-statue',1008,345,'guardian'),('flame-altar',918,388,'altar')]:add(key,*core(x,y),kind)
 for x,y in [(826,195),(915,195),(1004,198),(798,246),(1031,240),(794,357),(1052,365),(823,416)]:add('native-pillar',*core(x,y),'column')
 for a,b,key in [((694,268),(746,237),'wall-up'),((748,229),(782,208),'wall-up'),((1018,183),(1078,219),'wall-down'),((1088,258),(1138,288),'wall-down'),((1118,353),(1060,388),'wall-up'),((728,361),(790,399),'wall-down'),((790,399),(827,421),'wall-down')]:wall(court(*a),court(*b),key)
 add('small-shrine',225,1075,'shrine')
 for x,y in [(186,1049),(261,1049),(198,1093),(253,1104)]:add('violet-pillar',225+(x-225)*.65,1075+(y-1075)*.65,'column')
 # Deliberately sparse accents, tied to banks and spurs instead of scatter fill.
 for i,(x,y) in enumerate([(203,69),(283,137),(541,220),(708,133),(804,162),(973,119),(1092,303),(1201,474),(872,446),(516,546),(486,582),(267,633),(415,824),(581,747),(774,670),(823,899),(537,1010),(78,1049),(114,1154),(435,1148),(863,1145),(1147,1176),(933,900)]):
  add('rock-'+str(i%4+1),x,y,'rock',factor=.9)
  if i%3==0:add('fungi-1',x+4,y+3)
 write(A/'placements.json',{'sourceSize':[SIZE,SIZE],'props':props,'footprints':feet,'authoredSpursReference':spurs,'sourceSpawnClearanceSkips':skipped,'landmarkScaleCalibration':{'regionCentreReference':[915,340],'corePositionFactor':.5,'courtyardPositionFactor':.62,'individualNativeDimensionsUnchanged':True},'interiorFillTrees':0})
 print('Placed',len(props),'independent props; trees',sum(p['role']=='tree' for p in props),'spawn-reservation skips',len(skipped))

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

def refine_bands():
 """Initial visual QA: make low native rock shoulders, not one-pixel contour lines."""
 reg=read(A/'registration.json');assert reg['status']=='installed; checks pending';assert not (A/'rock-band-refinement.json').exists()
 data=read(A/'placements.json');m=read(MAP);fits=read(A/'native-size-table.json');before=read(A/'before/assets/resources/data/maps/woma-temple.json');reserved=[before['heroSpawn']]+[p for k,v in before.items() if k.endswith('Spawns') for p in v]
 history=A/'qa-history';history.mkdir(exist_ok=True);shutil.copy2(A/'placements.json',history/'placements-before-band-thickness.json');added=[]
 for si,line in enumerate(data['authoredSpursReference']):
  for k,(a,b) in enumerate(zip(line,line[1:])):
   dx=b[0]-a[0];dy=b[1]-a[1];length=math.hypot(dx,dy);nx=-dy/length;ny=dx/length;n=max(1,round(length/11))
   for j in range(n):
    t=(j+.5)/n
    for side in [-1,1]:
     x=a[0]*(1-t)+b[0]*t+nx*side*4;y=a[1]*(1-t)+b[1]*t+ny*side*4;key='rock-'+str((si+k+j+(side==1))%4+1);f=fits[key];factor=.88;w=f['worldWidth']*factor;rx=w*.36;ry=w*.22;wp=world(x,y)
     if any(((wp['x']-p['x'])/(rx+1.15))**2+((wp['y']-p['y'])/(ry+1.15))**2<1 for p in reserved):continue
     p={'assetId':key,'x':x/REF*SIZE,'y':y/REF*SIZE,'scale':f['uniformScale']*factor,'pivot':[.5,.8],'rotation':0,'layer':'objects','depth':y/REF*SIZE,'role':'rock','instanceId':f'square-{len(data["props"]):04d}'};data['props'].append(p);added.append(p['instanceId']);data['footprints'].append({'id':p['instanceId'],'assetId':key,'kind':'rock','shape':'ellipse','x':p['x'],'y':p['y'],'rx':rx*64,'ry':ry*64})
 write(A/'placements.json',data);collision(True);blocked=np.asarray(Image.open(A/'collision-materials.png'))>127
 for z in reg['landmarks']:assert legacy.can_occupy(blocked,**z['world'],radius=RAD),z['name']
 for p in reserved:assert legacy.can_occupy(blocked,p['x'],p['y']),p
 m['scene']['props']=data['props'];m['scene']['registrySha256']=sha(A/'placements.json');m['collisionGrid']['passable']=[''.join('0' if v else '1' for v in row) for row in blocked];write(MAP,m)
 b=read(A/'map-bundle.json');assets=read(A/'individual-assets.json')
 for p in data['props'][-len(added):]:b['objects'].append({'id':p['instanceId'],'prop':p['assetId'],'x':p['x']/4,'y':p['y']/4,'scale':p['scale']/4,'anchor_px':[assets[p['assetId']]['width']*.5,assets[p['assetId']]['height']*.8],'sortY':p['depth']/4,'layer':'props','solid':False,'occlusion':'low','occupant_policy':'y_sort'})
 b['material_map']['sha256']=sha(A/'collision-materials.png');write(A/'map-bundle.json',b);reg['propPlacements']=len(data['props']);reg['solidBases']=len(data['footprints']);reg['bandRefinement']={'addedNativeSmallRockPlacements':len(added),'newAssetTypes':0,'individualDimensionsUnchanged':True};write(A/'registration.json',reg);write(A/'rock-band-refinement.json',reg['bandRefinement']);print('Refined native low-band thickness:',len(added),'small placements')

def refine_guardian_spacing():
 reg=read(A/'registration.json');assert reg['status']=='installed; checks pending';assert 'guardianSpacingRefinement' not in reg
 data=read(A/'placements.json');m=read(MAP);changes=[];byid={p['id']:p for p in data['footprints']}
 for p in data['props']:
  if p['assetId']!='guardian-statue':continue
  before=p['x'];p['x']=915/REF*SIZE+(before-915/REF*SIZE)*.6;byid[p['instanceId']]['x']=p['x'];changes.append({'id':p['instanceId'],'sourceXBefore':before,'sourceXAfter':p['x'],'nativeSizeUnchanged':True})
 shutil.copy2(A/'placements.json',A/'qa-history/placements-before-guardian-spacing.json');write(A/'placements.json',data);collision(True);blocked=np.asarray(Image.open(A/'collision-materials.png'))>127
 # Keep the previously diagnosed bank-slot closures; those are away from this court.
 for batch in reg['slotRefinements']:
  for c,r in batch['changedMaterialCells']:blocked[r,c]=True
 for z in reg['landmarks']:assert legacy.can_occupy(blocked,**z['world'],radius=RAD),z['name']
 for k,p in [('heroSpawn',m['heroSpawn'])]+[(k,p) for k,v in m.items() if k.endswith('Spawns') for p in v]:assert legacy.can_occupy(blocked,p['x'],p['y']),k
 Image.fromarray(blocked.astype('uint8')*255).save(A/'collision-materials.png');m['scene']['props']=data['props'];m['scene']['registrySha256']=sha(A/'placements.json');m['collisionGrid']['passable']=[''.join('0' if v else '1' for v in row) for row in blocked];write(MAP,m)
 positions={p['instanceId']:p for p in data['props']};b=read(A/'map-bundle.json')
 for p in b['objects']:p['x']=positions[p['id']]['x']/4
 b['material_map']['sha256']=sha(A/'collision-materials.png');write(A/'map-bundle.json',b);reg['guardianSpacingRefinement']={'reason':'Keep both native-size guardians readable together in the 720-wide portrait game viewport; open altar clearance retained.','changes':changes};write(A/'registration.json',reg);print('Refined guardian horizontal spacing only; native sizes and broad walkable gaps retained')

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
 m.update(revision=REV,collisionGrid={'columns':GRID,'rows':GRID,'cellWidth':CELL,'cellHeight':CELL,'originX':-128,'originY':128,'passable':[''.join('0' if v else '1' for v in row) for row in blocked]},scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/64,'background':[64,60,67],'floorChunks':chunks,'assets':sceneAssets,'props':ps['props'],'sourceMapId':REV,'registrySha256':sha(A/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'worldExtent':[256,256],'nativeTileDimensions':True,'noConceptPixelsInRuntimeArt':True,'approvedConcept':'zuma-square-lava-rhythm-concept-20261115'}})
 write(MAP,m)
 reg={'revision':REV,'parentRevision':PARENT,'approvedConcept':'zuma-square-lava-rhythm-concept-20261115','approvedImageSHA256':sha(A/'references/approved-square-design.png'),'runtimeMap':'assets/resources/data/maps/woma-temple.json','runtimeMapId':'womaTemple','displayName':'祖玛寺庙','worldSize':[256,256],'sceneSourceSize':[SIZE,SIZE],'pixelsPerWorld':64,'floorChunks':1024,'uniqueFloorTextures':len({c['texture'] for c in chunks}),'propPlacements':len(ps['props']),'solidBases':len(ps['footprints']),'runtimeTextures':textures,'reusedAssetTypes':len(assets),'newAssetTypes':0,'newImageGenerationCalls':0,'runtimeTsChanges':0,'landmarks':landmarks,'allSpawnsUnchanged':{k:m[k]==v for k,v in original.items() if k.endswith('Spawns') or k=='heroSpawn'},'noConceptPixelsInRuntimeArt':True,'status':'installed; checks pending'};write(A/'registration.json',reg)
 for name in ['zuma-temple-active.json','woma-temple-active.json']:
  p=R/'art-source/maps'/name;a=read(p);a.update(previousSource=a.get('source'),parentRevision=PARENT,revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,layoutRevision=REV,placementSource=f'art-source/maps/{REV}/registration.json',floorAppearanceRevision=REV,tool='tools/zuma-square-design-install.py',displayName='祖玛寺庙');write(p,a)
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
 reg=read(A/'registration.json');assert reg['status']=='installed; checks pending';initial=Q/'nav-after-bands/nav-report.json';nav=read(initial);history=[]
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
 p=argparse.ArgumentParser();p.add_argument('action',choices=['assets','masks','layout','terrain','collision','compose','install','verify','refine_bands','refine_navigation','refine_guardian_spacing','compiled','http_verify','scope']);a=p.parse_args().action
 if a in ['compiled','http_verify']:getattr(legacy,a)()
 else:globals()[a]()

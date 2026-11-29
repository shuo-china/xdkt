"""Independent generated cave kit, authored reference layout, native game install."""
from pathlib import Path
import sys,json,hashlib,shutil,uuid,copy,math,random,os
from functools import lru_cache
import numpy as np
from scipy import ndimage
from PIL import Image,ImageDraw,ImageFilter,ImageOps
ROOT=Path(__file__).resolve().parents[1]
REV='centipede-cave-design-replica-20261115'
A=ROOT/'art-source/maps'/REV; Q=ROOT/'reports'/REV; O=ROOT.parent/'outputs'/REV
RUN=ROOT/'assets/resources/maps'/REV; MAP=ROOT/'assets/resources/data/maps/centipede-cave.json'
WORLD=96; PPU=64; SIZE=WORLD*PPU; REF=1254; F=SIZE/REF; CELL=.25; N=384; RADIUS=.54
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def pending():assert not (A/'registration.json').exists(),'Installed revision frozen; create a new revision to change it.'
def world(x,y):return {'x':x/REF*WORLD-WORLD/2,'y':WORLD/2-y/REF*WORLD}
def ref(p):return ((p['x']+WORLD/2)/WORLD*REF,(WORLD/2-p['y'])/WORLD*REF)
def meta(p):
 p=Path(p);dest=Path(str(p)+'.meta')
 if dest.exists():return
 uid=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(ROOT).as_posix()))
 if p.suffix=='.png':
  d=read(ROOT/'assets/resources/art/ground.png.meta');d=json.loads(json.dumps(d).replace(d['uuid'],uid));w,h=Image.open(p).size
  for sub in d['subMetas'].values():
   sub['displayName']=p.stem
   if sub['importer']=='sprite-frame':
    sub['userData'].update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=64)
    sub['userData'].pop('vertices',None)
 else:d={'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid,'files':[],'subMetas':{},'userData':{}}
 write(dest,d)
 if p.parent!=ROOT/'assets' and p.parent.is_relative_to(ROOT/'assets'):meta(p.parent)
def pack():
 pending(); assets={}; out=A/'individual';out.mkdir(exist_ok=True)
 ledger=read(A/'generation-ledger.json');assert len(ledger)==23
 for e in ledger:
  key=e['id'];p=A/e['file'];assert sha(p)==e['sha256'];im=Image.open(p).convert('RGBA')
  if key=='earth':continue
  raw=np.array(im);raw[raw[:,:,3]<8,3]=0;im=Image.fromarray(raw);box=im.getchannel('A').getbbox();assert box
  # Native transparent trim and uniform downsample only; no painted/new RGB.
  im=im.crop(box);im.thumbnail((1024,1024),Image.Resampling.LANCZOS)
  canvas=Image.new('RGBA',(im.width+16,im.height+16));canvas.alpha_composite(im,(8,8));im=canvas
  dst=out/(key+'.png');im.save(dst)
  pivot=[.5,.88]
  if key in ['bones','eggs','mushrooms','rubble','paving','pond-west','pond-east','mine-track','nest-pit']:pivot=[.5,.5]
  if key=='pillar':pivot=[.5,.97]
  assets[key]={'file':'individual/'+dst.name,'width':im.width,'height':im.height,'sha256':sha(dst),'pivot':pivot,'art_source':'host_image','master':e['file'],'masterSHA256':e['sha256'],'processing':{'alphaBelow':8,'trim':box,'uniformResize':True,'padding':8}}
 write(A/'individual-assets.json',assets);print('Packed',len(assets),'separate cutouts')

# Explicit semantic coordinates measured from the user image. Every formation
# is assembled from separately generated modules, not an enlarged concept crop.
GROUPS=[('north-west',350,157,51,27),('north-centre',631,132,62,34),('north-east',831,199,72,40),('west-ridge',321,292,116,65),('east-ridge',1042,294,73,48),('central-spur',620,312,55,28),('west-low',448,412,47,32),('centre',559,495,37,29),('mine-backing',211,546,100,53),('east-mid',1022,487,78,46),('ore-ridge',780,608,57,31),('southwest-mid',385,735,67,38),('west-lower',245,852,76,41),('south-centre',518,910,66,37),('south-low',519,1021,82,44),('southeast-low',822,1083,59,30),('east-lower',1077,1019,58,28),('bottom-west',190,1009,54,28)]
OUTLINE=[(52,77),(126,58),(209,71),(278,45),(355,67),(425,43),(506,66),(586,46),(663,66),(743,45),(820,64),(900,47),(978,64),(1060,45),(1148,67),(1203,111),(1188,192),(1210,270),(1188,353),(1208,436),(1190,517),(1209,598),(1190,682),(1208,764),(1189,848),(1207,929),(1189,1012),(1203,1097),(1175,1177),(1100,1200),(1018,1186),(937,1208),(854,1187),(773,1208),(690,1189),(608,1209),(526,1189),(445,1206),(362,1186),(281,1206),(197,1187),(115,1204),(58,1167),(43,1085),(65,1003),(44,922),(64,839),(43,758),(65,676),(44,594),(64,513),(43,432),(65,350),(43,269),(63,186)]
def layout():
 pending();rng=random.Random(151115);assets=read(A/'individual-assets.json');props=[];solids=[]
 old=read(A/'before/centipede-cave.json'); protected=[world(*ref({'x':old['heroSpawn']['x']*.5,'y':old['heroSpawn']['y']*.5}))]
 reserved=[{'x':p['x']*.5,'y':p['y']*.5} for k,v in old.items() if k.endswith('Spawns') for p in v]+[{'x':old['heroSpawn']['x']*.5,'y':old['heroSpawn']['y']*.5}]
 def add(key,x,y,w,role='decor',solid=False,layer='objects',pivot=None,flip=False,foot=None,protect=True):
  a=assets[key];h=w*a['height']/a['width']; pivot=pivot or a['pivot'];ident=f'cave-{len(props):04d}'
  # All sprite fits preserve original aspect. Native small modules compose large ridges.
  p={'id':ident,'assetId':key,'x':x*F,'y':y*F,'scale':w*F/a['width'],'pivot':pivot,'rotation':0,'layer':layer,'depth':y*F,'role':role,'reference':[x,y],'referenceWidth':w}
  if flip:p['flipX']=True
  if solid:
   rx,ry=foot or (w*.42,min(h*.23,w*.24));cx=x;cy=y-h*(pivot[1]-.86)
   wp=world(cx,cy)
   if protect and any(((wp['x']-v['x'])/(rx/REF*WORLD+1.3))**2+((wp['y']-v['y'])/(ry/REF*WORLD+1.3))**2<1 for v in reserved):return
   solids.append({'id':ident,'key':key,'shape':'ellipse','cx':cx,'cy':cy,'rx':rx,'ry':ry})
  props.append(p)
  return p
 # Outer cave rock chain. Multiple offset bands cover the boundary continuously.
 for i,(p,q) in enumerate(zip(OUTLINE,OUTLINE[1:]+OUTLINE[:1])):
  length=math.dist(p,q);steps=max(1,math.ceil(length/26))
  for j in range(steps):
   t=j/steps;x=p[0]+(q[0]-p[0])*t;y=p[1]+(q[1]-p[1])*t
   dx=x-627;dy=y-627;l=math.hypot(dx,dy);dx/=l;dy/=l
   for offset in [35,8,-10]:
    key='boulder' if offset==35 else 'cave-rim' if (i+j)%3 else 'cliff-platform'
    add(key,x+dx*offset+rng.uniform(-7,7),y+dy*offset+rng.uniform(-5,5),rng.uniform(63,83),'boundary',False,protect=False)
   if (i+j)%2==0:add('stalagmite',x-dx*20,y-dy*20,rng.uniform(23,33),'boundary-spire',False,protect=False)
 # Interior groups trace ridge extents, with full-size rocks rather than stretched art.
 for name,cx,cy,rx,ry in GROUPS:
  count=max(6,round(rx*ry/300))
  for i in range(count):
   angle=rng.uniform(0,math.tau);rad=math.sqrt(rng.random())*.70
   xx=cx+math.cos(angle)*rx*rad;yy=cy+math.sin(angle)*ry*rad
   add('cliff-platform' if i%3 else 'boulder',xx,yy,rng.uniform(52,74),name,True)
  for i in range(4):
   xx=cx+rng.uniform(-rx*.65,rx*.65);yy=cy+rng.uniform(-ry*.3,ry*.4)
   add('stalagmite',xx,yy,rng.uniform(22,29),name+'-spire',True,foot=(8,5))
  for i in range(5):add('rubble',cx+rng.uniform(-rx,rx),cy+rng.uniform(-ry,ry),rng.uniform(10,18),name+'-edge',False,'rear')
 # Ponds have separate art and authored water footprints. Ground stays continuous.
 add('pond-west',291,382,137,'west-pond',False,'rear')
 add('pond-east',978,641,139,'east-pond',False,'rear')
 solids.extend([{'id':'water-west','key':'water','shape':'ellipse','cx':291,'cy':385,'rx':56,'ry':28},{'id':'water-east','key':'water','shape':'ellipse','cx':978,'cy':650,'rx':48,'ry':60}])
 # Exactly two arches, 3 independent fluted columns and discontinuous low walls.
 add('double-arch',884,362,136,'double-arch',False,pivot=[.5,.88])
 # Three masonry piers leave both arch openings traversable.
 for x,y in [(831,326),(881,355),(930,384)]:solids.append({'id':'arcade-pier-'+str(x),'key':'pier','shape':'ellipse','cx':x,'cy':y,'rx':6,'ry':5})
 for x,y,w in [(754,344,15),(779,300,13),(706,413,15)]:add('pillar',x,y,w,'ruin-column',True,foot=(5,4))
 for x,y,w,flip in [(631,377,72,False),(656,427,64,False),(855,445,67,False),(900,407,55,False)]:add('broken-wall',x,y,w,'ruin-wall',True,flip=flip,foot=(w*.36,7))
 for x,y in [(755,355),(804,388),(739,422)]:add('paving',x,y,77,'ruin-paving',False,'rear')
 # Mine entrance plus independent railway/cart. The full assembled footprint follows the sketch.
 add('mine-track',338,606,200,'mine-rails',False,'rear')
 add('paving',249,585,83,'mine-floor',False,'rear')
 add('mine-mouth',235,568,133,'mine-entrance',True,foot=(50,13))
 add('mine-cart',408,563,45,'mine-cart',True,foot=(13,7))
 add('timber-brace',908,499,74,'east-timber',True,foot=(23,6))
 add('ore-vein',792,628,140,'green-ore',True,foot=(50,18))
 # Nest bowl is painted floor plus low broken masonry, bones and a separate egg clutch.
 nest=add('nest-pit',865,819,215,'nest-hollow',False,'rear');nest['depth']=0
 for x,y,rx,ry in [(785,824,16,7),(811,777,18,8),(864,760,22,8),(944,784,12,11),(951,835,12,9)]:solids.append({'id':'nest-rim-'+str(x),'key':'nest-rim','shape':'ellipse','cx':x,'cy':y,'rx':rx,'ry':ry})
 for x,y,w,fl in [(971,149,133,False),(847,796,78,False),(787,866,90,False),(299,1066,83,True),(464,478,46,False),(616,1026,55,False)]:add('bones',x,y,w,'fossil',False,'rear',flip=fl)
 add('eggs',924,806,47,'nest-eggs',False,'rear')
 # Major scattered stones are mapped explicitly rather than uniform noise.
 for x,y,w in [(212,147,33),(533,178,38),(562,260,25),(698,240,37),(466,522,43),(589,527,28),(617,728,40),(647,832,41),(368,1043,30),(620,978,36),(841,950,38),(831,1104,36),(686,1146,35),(986,1050,36),(461,661,26),(181,745,28)]:add('boulder',x,y,w,'loose-rock',True,foot=(w*.28,w*.14))
 # Mushroom colonies match the concept's sparse recurring accent positions.
 mush=[(111,143),(110,235),(231,45),(371,74),(674,142),(805,229),(1191,216),(1181,367),(219,388),(429,274),(49,519),(1070,526),(1184,607),(249,700),(818,759),(1077,728),(1181,927),(91,1105),(219,1040),(496,1212),(1175,1149)]
 for x,y in mush:add('mushrooms',x,y,rng.uniform(25,35),'mushrooms',False,'rear')
 for i in range(230):
  x=rng.uniform(87,1169);y=rng.uniform(92,1168)
  if any(((x-cx)/(rx+18))**2+((y-cy)/(ry+12))**2<1 for _,cx,cy,rx,ry in GROUPS):continue
  if ((x-291)/90)**2+((y-382)/65)**2<1 or ((x-978)/90)**2+((y-641)/90)**2<1:continue
  add('rubble',x,y,rng.uniform(8,15),'floor-gravel',False,'rear')
 for x,y,w in [(271,681,52),(231,744,55),(266,943,54),(357,1019,51),(492,1090,57),(603,525,52),(665,489,56),(1070,830,50)]:add('paving',x,y,w,'worn-floor',False,'rear')
 write(A/'placements.json',props);write(A/'solids.json',solids);write(A/'outline.json',OUTLINE)
 write(Q/'layout-audit.json',{'placements':len(props),'solidFeet':len(solids),'world':[WORLD,WORLD],'relativeLandmarks':'measured approved image coordinates','actorAndCamera':'unchanged','scaleNote':'96 world from 42-reference-pixel rocks at 3.2 world; normal camera retained','nativeRockWidthWorld':[33/REF*WORLD,45/REF*WORLD]})
 print('Placed',len(props),'objects;',len(solids),'solid feet')

def collision():
 pending();im=Image.new('L',(N,N));d=ImageDraw.Draw(im);f=N/REF
 walk_outline=[(x+(627-x)*.027,y+(627-y)*.018) for x,y in OUTLINE]
 d.polygon([(x*f,y*f) for x,y in walk_outline],fill=1)
 for s in read(A/'solids.json'):
  x,y,rx,ry=s['cx'],s['cy'],s['rx'],s['ry'];d.ellipse(((x-rx)*f,(y-ry)*f,(x+rx)*f,(y+ry)*f),fill=0)
 arr=np.array(im,dtype=np.uint8);labels,n=ndimage.label(arr);sizes=np.bincount(labels.ravel());sizes[0]=0;arr=(labels==sizes.argmax()).astype(np.uint8)
 # Find and close radius-unsafe isolated pinholes, keeping the largest playable component.
 removed=0
 for _ in range(6):
  safe=ndimage.binary_erosion(arr,structure=np.ones((7,7)));lab,n=ndimage.label(safe);sizes=np.bincount(lab.ravel());sizes[0]=0;bad=safe&(lab!=sizes.argmax())
  if not bad.any():break
  cut=ndimage.binary_dilation(bad,structure=np.ones((7,7)));removed+=int((arr&cut).sum());arr[cut]=0
 # Published standard-grid audit found a single isolated sample in this rock toe.
 arr[316,152]=0
 write(A/'collision-grid.json',{'columns':N,'rows':N,'cellWidth':CELL,'cellHeight':CELL,'originX':-WORLD/2,'originY':WORLD/2,'passable':[''.join(map(str,row)) for row in arr]})
 Image.fromarray(arr*255).save(Q/'collision.png');Image.fromarray((1-arr)*255).save(A/'collision-materials.png');write(Q/'collision-cleanup.json',{'closedSliverCells':removed,'passableCells':int(arr.sum())});print('Collision',int(arr.sum()),'walkable cells')

def terrain():
 pending();out=A/'terrain';out.mkdir(exist_ok=True);raw=Image.open(A/'generated/earth.png').convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
 # Mirror only generated terrain edges to create a continuous repeat; no concept RGB.
 tile=Image.new('RGB',(1024,1024));tile.paste(raw,(0,0));tile.paste(ImageOps.mirror(raw),(512,0));tile.paste(ImageOps.flip(raw),(0,512));tile.paste(raw.transpose(Image.Transpose.ROTATE_180),(512,512))
 tile.save(out/'earth.png');chunks=[];preview=Image.new('RGB',(1536,1536));count=SIZE//1024
 # Semantic outside-cave region uses a darkened version of the new earth art.
 outer=Image.new('L',(1536,1536));draw=ImageDraw.Draw(outer);draw.polygon([(x*1536/REF,y*1536/REF) for x,y in OUTLINE],fill=255)
 outer=outer.filter(ImageFilter.GaussianBlur(10))
 for row in range(count):
  for col in range(count):
   mask=outer.crop((col*256,row*256,(col+1)*256,(row+1)*256)).resize((1024,1024),Image.Resampling.BILINEAR)
   if mask.getextrema()==(255,255):name='earth.png';im=tile
   else:
    im=Image.composite(tile,Image.new('RGB',(1024,1024),(54,37,27)),mask);name=f'edge-{col}-{row}.png';im.save(out/name)
   chunks.append({'file':'terrain/'+name,'x':col*1024,'y':row*1024,'width':1024,'height':1024,'sha256':sha(out/name)});preview.paste(im.resize((256,256),Image.Resampling.LANCZOS),(col*256,row*256))
 preview.save(A/'ground-overview.png');write(A/'terrain-chunks.json',chunks);print('Terrain',len(chunks),'native chunks')

def candidate():
 pending();old=read(A/'before/centipede-cave.json');m=copy.deepcopy(old);m.update(revision=REV,width=WORLD,height=WORLD,collisionGrid=read(A/'collision-grid.json'))
 grid=np.array([[int(c) for c in row] for row in m['collisionGrid']['passable']]);safe=ndimage.binary_erosion(grid,structure=np.ones((7,7)));pts=np.argwhere(safe);remaps=[]
 def clear(p):
  wanted={'x':p['x']*.5,'y':p['y']*.5};c=(wanted['x']+48)/CELL-.5;r=(48-wanted['y'])/CELL-.5
  idx=np.argmin((pts[:,0]-r)**2+(pts[:,1]-c)**2);rr,cc=pts[idx];new={'x':float(-48+(cc+.5)*CELL),'y':float(48-(rr+.5)*CELL)}
  remaps.append({'before':p,'scaled':wanted,'after':new});return new
 m['heroSpawn']=clear(old['heroSpawn'])
 for k,v in old.items():
  if k.endswith('Spawns'):m[k]=[clear(p) for p in v]
 assets=read(A/'individual-assets.json');chunks=read(A/'terrain-chunks.json');ps=read(A/'placements.json')
 m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':old['scene']['displayScale'],'background':[77,52,36],
 'floorChunks':[{'texture':f'maps/{REV}/'+Path(c['file']).stem,**{k:c[k] for k in ['x','y','width','height','sha256']}} for c in chunks],
 'assets':{k:{'texture':f'maps/{REV}/{k}',**{n:a[n] for n in ['width','height','sha256']}} for k,a in assets.items()},
 'props':[{k:v for k,v in p.items() if k not in ['reference','referenceWidth']} for p in ps],'sourceMapId':REV,'registrySha256':sha(A/'placements.json'),
 'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'revision':REV,'policy':'Independent new generated cave sprites; uniform aspect fits; 96-world composition follows reference; unchanged normal actor/camera.'}}
 write(A/'candidate-map.json',m);write(A/'spawn-remap.json',remaps)
 targets=[('south-entry',650,1100),('southwest-fossil',355,1070),('southwest-gap',165,922),('south-centre',657,922),('nest-approach',894,883),('nest-inside',881,833),('east-pool-west',884,664),('east-pool-east',1086,633),('ore-front',778,665),('mine-front',327,646),('mine-cart-front',430,593),('west-pool-south',301,445),('west-pool-north',302,330),('ruin-front',805,451),('ruin-court',793,374),('double-arch-west',844,348),('double-arch-east',899,378),('northeast-fossil',981,191),('north-loop',565,112),('northwest-loop',201,115),('west-loop',123,434),('east-loop',1124,922),('center',634,605)]
 landmarks=[]
 for name,x,y in targets:
  w=world(x,y);r=(48-w['y'])/CELL-.5;c=(w['x']+48)/CELL-.5;idx=np.argmin((pts[:,0]-r)**2+(pts[:,1]-c)**2);rr,cc=pts[idx];w={'x':float(-48+(cc+.5)*CELL),'y':float(48-(rr+.5)*CELL)};landmarks.append({'name':name,'reference':[x,y],'world':w})
 write(A/'landmarks.json',landmarks);print('Candidate',WORLD,'world;',len(landmarks),'landmarks')

@lru_cache(None)
def sprite(key):return Image.open(A/read(A/'individual-assets.json')[key]['file']).convert('RGBA')
def preview():
 im=Image.open(A/'ground-overview.png').convert('RGBA');s=im.width/SIZE
 for p in sorted(read(A/'placements.json'),key=lambda p:(p['layer']!='rear',p['depth'])):
  src=sprite(p['assetId']);w=max(1,round(src.width*p['scale']*s));h=max(1,round(src.height*p['scale']*s));src=src.resize((w,h),Image.Resampling.LANCZOS)
  if p.get('flipX'):src=ImageOps.mirror(src)
  im.alpha_composite(src,(round(p['x']*s-w*p['pivot'][0]),round(p['y']*s-h*p['pivot'][1])))
 im.save(Q/'map-overview.png');im.save(O/'map-overview.png')
 before=Image.open(A/'references/approved-design.png').convert('RGB').resize(im.size,Image.Resampling.LANCZOS);both=Image.new('RGB',(im.width*2,im.height));both.paste(before,(0,0));both.paste(im.convert('RGB'),(im.width,0));both.save(Q/'reference-comparison.jpg',quality=95);print('Composed overview')

def bundle():
 m=read(A/'candidate-map.json');assets=read(A/'individual-assets.json');size=1536;fac=SIZE/size;ppu=size/WORLD
 Image.open(A/'ground-overview.png').save(A/'ground-bundle.png')
 preview_assets={};(A/'bundle-props').mkdir(exist_ok=True)
 for k,a in assets.items():
  im=Image.open(A/a['file']);im.thumbnail((512,512),Image.Resampling.LANCZOS);dest=A/'bundle-props'/(k+'.png');im.save(dest)
  preview_assets[k]={**a,'file':'bundle-props/'+dest.name,'width':im.width,'height':im.height,'sha256':sha(dest)}
 objects=[]
 for p in read(A/'placements.json'):
  original=assets[p['assetId']];a=preview_assets[p['assetId']];objects.append({'id':p['id'],'prop':p['assetId'],'x':p['x']/fac,'y':p['y']/fac,'scale':p['scale']/fac*original['width']/a['width'],'anchor_px':[p['pivot'][0]*a['width'],p['pivot'][1]*a['height']],'sortY':p['depth']/fac,'layer':'props','solid':False,'flip_x':p.get('flipX',False),'occupant_policy':'static_back' if p['layer']=='rear' else 'y_sort'})
 write(A/'map-bundle.json',{'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'蜈蚣洞独立贴片','world':{'width':size,'height':size,'unit':'px'},'tile_size':4,
 'layers':[{'name':'ground','kind':'image','image':'ground-bundle.png','sha256':sha(A/'ground-bundle.png')},{'name':'props','kind':'objects'}],
 'props':{k:{'image':a['file'],'sha256':a['sha256'],'anchor_px':[a['pivot'][0]*a['width'],a['pivot'][1]*a['height']],'solid':False,'occupant_policy':'y_sort'} for k,a in preview_assets.items()},'objects':objects,
 'collision':{'actorRadius':RADIUS*ppu,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(A/'collision-materials.png'),'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
 'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+48)*ppu,'y':(48-m['heroSpawn']['y'])*ppu}],
 'anchors':{z['name']:{'point':[(z['world']['x']+48)*ppu,(48-z['world']['y'])*ppu],'slots':[[(z['world']['x']+48)*ppu,(48-z['world']['y'])*ppu]]} for z in read(A/'landmarks.json')},'portals':[],'interactions':[],'art_source':'host_image'})
 print('Saved standard bundle')

def install():
 pending();assert sha(MAP)==sha(A/'before/centipede-cave.json'),'Concurrent cave map change; inspect before installation'
 RUN.mkdir(exist_ok=True);meta(RUN)
 for a in read(A/'individual-assets.json').values():
  p=RUN/Path(a['file']).name;shutil.copy2(A/a['file'],p);meta(p)
 for c in {v['file'] for v in read(A/'terrain-chunks.json')}:
  p=RUN/Path(c).name;shutil.copy2(A/c,p);meta(p)
 write(MAP,read(A/'candidate-map.json'));active=read(ROOT/'art-source/maps/centipede-cave-active.json');write(A/'previous-active.json',active)
 reg={'revision':REV,'status':'installed; QA pending','runtimeMap':'assets/resources/data/maps/centipede-cave.json','worldSize':[WORLD,WORLD],'sourceSize':[SIZE,SIZE],'pixelsPerWorld':PPU,'art_source':'host_image','generationCalls':23,'successfulCalls':23,'apiCalls':0,'cliCalls':0,'independentMasters':23,'props':len(read(A/'placements.json')),'floorChunks':len(read(A/'terrain-chunks.json')),'runtimeTextures':{p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')},'runtimeSHA256':sha(MAP),'landmarks':read(A/'landmarks.json'),'normalActorCameraCodeChanges':0,'oldTextureReuse':0,'conceptRGBReuse':0,'spawnRemap':read(A/'spawn-remap.json'),'policy':'Current monster counts, IDs, stats, origin economy and roster chain preserved; remap coordinates only. New generated silhouettes differ in details; no pixel-identical claim.'}
 write(A/'registration.json',reg);write(ROOT/'art-source/maps/centipede-cave-active.json',{**active,'revision':REV,'source':f'art-source/maps/{REV}/registration.json','previousRuntimeRevision':active['revision'],'tool':'tools/centipede-replica.py','worldSize':[WORLD,WORLD]});print('Installed',len(reg['runtimeTextures']),'new PNG')

def verify():
 reg=read(A/'registration.json');assert sha(MAP)==reg['runtimeSHA256'];m=read(MAP);old=read(A/'before/centipede-cave.json');assert m['scene']['displayScale']==old['scene']['displayScale']
 for k,v in old.items():
  if k.endswith('Spawns'):assert len(m[k])==len(v),k
  elif k not in ['revision','width','height','heroSpawn','collisionGrid','scene']:assert m[k]==v,k
 for p,h in reg['runtimeTextures'].items():assert sha(ROOT/p)==h,p
 baseline=read(A/'baseline-assets.json');changed=[];missing=[]
 for p,h in baseline.items():
  f=ROOT/p
  if not f.exists():missing.append(p)
  elif sha(f)!=h:changed.append(p)
 assert not missing,missing
 own=['assets/resources/data/maps/centipede-cave.json'];other=[p for p in changed if p not in own]
 oldpng=[p for p in changed if p.lower().endswith('.png')];assert not oldpng,oldpng
 write(Q/'source-verification.json',{'passed':True,'existingFiles':len(baseline),'ownRuntimeChanges':own,'concurrentChanges':other,'missing':missing,'oldPNGChanges':oldpng,'newPNG':len(reg['runtimeTextures']),'generationOriginals':23,'sceneScalePreserved':True,'spawnCountsPreserved':True});print('PASS verify; unrelated concurrent changes',len(other))

def compiled():
 reg=read(A/'registration.json');build=Path(os.environ.get('CAVE_BUILD_ROOT',ROOT/'build/web-desktop'));native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
 for p,h in reg['runtimeTextures'].items():
  d=read(str(ROOT/p)+'.meta');ids=[d['uuid']]+[v['uuid'] for v in d['subMetas'].values()];assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),p
 uid=read(str(MAP)+'.meta')['uuid'];assert read(build/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]==read(MAP)
 maps=[read(p) for p in (build/'assets').rglob('*.js.map')];count=0
 for p in (ROOT/'assets/scripts').glob('*.ts'):
  txt=p.read_text('utf-8-sig').replace('\r\n','\n');assert any(n.endswith('/'+p.name) and c and c.replace('\r\n','\n').lstrip('\ufeff')==txt for d in maps for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[]))),p.name;count+=1
 write(Q/'compiled.json',{'passed':True,'build':str(build),'newPNG':len(reg['runtimeTextures']),'fullTS':count,'mapJSONExact':True});print('PASS compiled',count,'full TS')

def http_verify():
 from urllib.request import urlopen
 from concurrent.futures import ThreadPoolExecutor
 reg=read(A/'registration.json');build=Path(os.environ.get('CAVE_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('CAVE_QA_URL','http://127.0.0.1:9400/')
 native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')};files=[]
 for rel,h in reg['runtimeTextures'].items():
  d=read(str(ROOT/rel)+'.meta');ids=[d['uuid']]+[v['uuid'] for v in d['subMetas'].values()];p=next(native[uid+'.png'] for uid in ids if uid+'.png' in native);files.append(p)
 uid=read(str(MAP)+'.meta')['uuid'];files.append(build/'assets/resources/import'/uid[:2]/(uid+'.json'))
 files.extend((build/'assets/main').rglob('*.js'));files.extend((build/'assets/main').rglob('*.js.map'));files.append(build/'index.html')
 def one(p):
  rel=p.relative_to(build).as_posix();b=urlopen(base+rel,timeout=90).read();assert hashlib.sha256(b).hexdigest()==sha(p),rel;return rel
 with ThreadPoolExecutor(max_workers=5) as pool:rows=list(pool.map(one,files))
 alljson=0
 for src in (ROOT/'assets/resources/data').rglob('*.json'):
  uid=read(str(src)+'.meta')['uuid'];dst=build/'assets/resources/import'/uid[:2]/(uid+'.json');assert read(dst)[5][0][2]==read(src),str(src);alljson+=1
 write(Q/('http-primary.json' if ':9400/' in base else 'http-candidate.json'),{'passed':True,'base':base,'requests':len(rows),'newPNG':len(reg['runtimeTextures']),'allRuntimeDataJSON':alljson,'paths':rows});print('PASS HTTP',len(rows),'requests;',alljson,'complete JSON')

def scope():verify()

if __name__=='__main__':
 active=read(ROOT/'art-source/maps/centipede-cave-active.json')
 if active.get('revision')=='centipede-cave-natural-integration-20261115':
  if sys.argv[1] not in ['verify','compiled','http_verify','scope']:raise SystemExit('Refusing to overwrite the current natural cave integration with the earlier replica.')
  import runpy
  runpy.run_path(str(ROOT/'tools/centipede-natural2.py'),run_name='__main__')
 else:globals()[sys.argv[1]]()

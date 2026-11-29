"""Original modular cave, 384 world units. No commercial pixel sources."""
from pathlib import Path
import json,hashlib,math,random,shutil,uuid,sys,copy
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageOps
from scipy import ndimage
R=Path(__file__).resolve().parents[1];REV='centipede-natural-20261114';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;RUN=R/'assets/resources/maps'/REV
WORLD=384;PPU=32;SIZE=WORLD*PPU;REF=1254;F=SIZE/REF;CELL=.5
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def world(p):return {'x':p[0]/REF*WORLD-WORLD/2,'y':WORLD/2-p[1]/REF*WORLD}
def metadata(p):
 p=Path(p);dest=Path(str(p)+'.meta')
 if dest.exists():return
 ident=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(R).as_posix()))
 if p.suffix=='.png':
  d=read(R/'assets/resources/art/ground.png.meta');d=json.loads(json.dumps(d).replace(d['uuid'],ident));w,h=Image.open(p).size
  for sub in d['subMetas'].values():
   sub['displayName']=p.stem
   if sub['importer']=='sprite-frame':
    u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=32)
    u.pop('vertices',None)
 else:d={'ver':'1.2.0','importer':'directory','imported':True,'uuid':ident,'files':[],'subMetas':{},'userData':{}}
 write(dest,d)
 if p.parent!=R/'assets' and p.parent.is_relative_to(R/'assets'):metadata(p.parent)
OUTLINE=[(62,105),(130,74),(209,84),(276,61),(351,78),(410,64),(477,82),(547,66),(615,83),(682,66),(759,86),(830,64),(905,83),(975,67),(1050,83),(1130,71),(1191,112),(1180,188),(1201,263),(1181,337),(1203,411),(1183,493),(1204,574),(1185,657),(1203,737),(1184,821),(1203,904),(1182,980),(1202,1064),(1180,1144),(1121,1186),(1046,1172),(969,1191),(890,1174),(809,1193),(730,1175),(652,1194),(574,1175),(495,1194),(417,1174),(340,1192),(261,1173),(184,1192),(108,1172),(65,1118),(81,1040),(60,963),(80,883),(61,801),(81,720),(60,639),(81,561),(62,480),(81,402),(61,321),(80,244),(61,168)]
# Hand-authored semantic layout from the approved concept, not colour-based collision.
GROUPS=[('north-centre',630,122,40,20),('north-west',350,157,30,18),('north-east',825,197,38,23),('west-ridge',315,284,72,38),('east-ridge',1042,297,44,27),('central-spur',620,304,35,18),('west-low',449,414,31,18),('centre',559,493,30,21),('mine-backing',211,523,66,42),('east-mid',1022,482,54,36),('ore-ridge',787,593,45,25),('southwest-mid',390,729,49,26),('west-lower',257,844,44,23),('south-centre',514,901,44,28),('south-low',513,1018,52,29),('southeast-low',832,1077,43,23),('east-lower',1072,1007,37,22),('bottom-west',199,1000,30,20)]
PONDS=[('west',292,379,72,40),('east',979,641,72,41)]
def layout():
 rng=random.Random(141114);ps=[];solids=[]
 # Break regular crenellation rhythm with deterministic asymmetric offsets.
 outline=[(x+rng.uniform(-10,10),y+rng.uniform(-11,11)) for x,y in OUTLINE]
 def add(key,x,y,width,role='decor',solid=False,aspect=.50,layer='objects'):
  # width in world units; sprite native height determines its elevation.
  ident=f'{key}-{len(ps):04d}';ps.append({'id':ident,'assetId':key,'referenceFoot':[round(x,3),round(y,3)],'worldWidth':width,'role':role,'layer':layer,'flipX':bool(rng.randrange(2)) if key in ['rock-wall','rubble','stalagmite','mushrooms'] else False})
  if solid:solids.append({'id':ident,'kind':'ellipse','referenceCenter':[x,y-1.5],'rx':width/WORLD*REF*.44,'ry':width/WORLD*REF*aspect*.44,'role':role})
 # perimeter modules overlap but natural silhouettes vary; solid boundary is authored polygon.
 for a,b in zip(outline,outline[1:]+outline[:1]):
  dist=math.dist(a,b);n=math.ceil(dist/17)
  for i in range(n):
   t=i/n;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t
   add('rock-wall',x,y,rng.uniform(7,9),'boundary')
   if i%2==0:add('stalagmite',x+rng.uniform(-6,6),y+rng.uniform(-4,4),rng.uniform(2.8,4.2),'boundary')
 for name,x,y,rx,ry in GROUPS:
  add('rock-wall',x,y,9.5,name,True)
  count=max(9,round(rx*ry/100))
  for i in range(count):
   angle=rng.uniform(0,math.pi*2);r=math.sqrt(rng.random())*.86;px=x+math.cos(angle)*rx*r;py=y+math.sin(angle)*ry*r
   add('stalagmite' if i%4==0 else 'rock-wall',px,py,rng.uniform(6.5,9.2),name,True)
  for i in range(5):add('rubble',x+rng.uniform(-rx,rx),y+rng.uniform(-ry,ry),rng.uniform(1.3,2.3),name+'-rubble',False,layer='rear')
 for name,x,y,w,h in PONDS:
  add('pond',x,y,w/REF*WORLD,'pond-'+name,True,aspect=h/w,layer='rear')
 # ruined central-right courtyard with broad open lanes and disconnected broken walls.
 for x,y in [(786,281),(828,306),(870,331)]:add('ruin-arch',x,y,10,'ruin-arcade',True,aspect=.3)
 for x,y in [(752,317),(710,384),(773,423),(878,417)]:add('pillar',x,y,3.1,'ruin-pillar',True)
 for x,y in [(627,373),(664,350),(707,436),(866,463),(891,443)]:add('rubble',x,y,4.7,'ruin-fallen',True,aspect=.4)
 add('mine-frame',236,535,12,'abandoned-mine',True,aspect=.35)
 add('mine-frame',926,477,7,'abandoned-support',True,aspect=.35)
 for x,y,w in [(943,143,15),(850,826,13),(300,1061,11),(470,474,6)]:add('bones',x,y,w,'bones',False,layer='rear')
 for i in range(110):
  x=rng.uniform(105,1150);y=rng.uniform(100,1150)
  add('mushrooms' if i%3==0 else 'rubble',x,y,rng.uniform(.9,1.9),'scatter',False,layer='rear')
 # preserve economic spawn identity; remove only colliding local decoration, not positions.
 old=read(A/'before/assets/resources/data/maps/centipede-cave.json');protected=[old['heroSpawn']]+[p for k,v in old.items() if k.endswith('Spawns') for p in v]
 reject=set()
 for s in solids:
  c=world(s['referenceCenter']);rx=s['rx']/REF*WORLD+2.5;ry=s['ry']/REF*WORLD+2.5
  if any(((p['x']-c['x'])/rx)**2+((p['y']-c['y'])/ry)**2<1 for p in protected):reject.add(s['id'])
 ps=[p for p in ps if p['id'] not in reject];solids=[s for s in solids if s['id'] not in reject]
 write(A/'layout.json',{'outline':outline,'placements':ps,'solids':solids,'protectedSpawns':protected,'suppressedAtSpawns':sorted(reject),'landmarks':[{ 'name':n,'world':world(p)} for n,p in [('center',(627,627)),('north',(590,160)),('west',(137,400)),('east',(1100,570)),('south',(650,1090)),('mine-approach',(330,590)),('ruins',(805,386)),('nest',(922,858))]]})
 print('Authored',len(ps),'placements;',len(solids),'solid footprints')
def collision():
 d=read(A/'layout.json');N=int(WORLD/CELL);im=Image.new('L',(N,N));draw=ImageDraw.Draw(im);s=N/REF;draw.polygon([(x*s,y*s) for x,y in d['outline']],fill=1)
 for a in d['solids']:
  x,y=a['referenceCenter'];rx,ry=a['rx'],a['ry'];draw.ellipse(((x-rx)*s,(y-ry)*s,(x+rx)*s,(y+ry)*s),fill=0)
 arr=np.asarray(im).copy();labels,count=ndimage.label(arr);sizes=np.bincount(labels.ravel());sizes[0]=0;arr=(labels==sizes.argmax()).astype(np.uint8)
 # Radius-aware isolated sliver cleanup; keep only cells reachable by large actors.
 safe=ndimage.binary_erosion(arr,structure=np.ones((5,5)));labels,count=ndimage.label(safe);sizes=np.bincount(labels.ravel());sizes[0]=0;main=labels==sizes.argmax();isolated=safe&~main
 if isolated.any():arr[ndimage.binary_dilation(isolated,iterations=2)]=0
 write(A/'collision-grid.json',{'columns':N,'rows':N,'cellWidth':CELL,'cellHeight':CELL,'originX':-WORLD/2,'originY':WORLD/2,'passable':[''.join(map(str,row)) for row in arr]})
 Image.fromarray(arr*255).save(Q/'collision-preview.png');print('Passable',int(arr.sum()),'/',N*N)


def pack():
 src=read(A/'individual-assets.json');assets={};out=A/'packed';out.mkdir(exist_ok=True)
 for key,a in src.items():
  if key=='floor':continue
  p=A/a['file'];im=Image.open(p).convert('RGBA');box=im.getchannel('A').getbbox();assert box,key
  im=im.crop(box);dest=out/(key+'.png');im.save(dest)
  anchor=[.5,.86] if key not in ['pond','bones','rubble','mushrooms'] else [.5,.62]
  if key=='pond':anchor=[.5,.5]
  assets[key]={'file':'packed/'+key+'.png','width':im.width,'height':im.height,'pivot':anchor,'sha256':sha(dest),'master':a['file'],'masterSHA256':sha(p)}
 write(A/'packed-assets.json',assets);print('Packed',len(assets),'independent original sprites')
def terrain():
 assets=read(A/'individual-assets.json');raw=Image.open(A/assets['floor']['file']).convert('RGB');raw=ImageOps.fit(raw,(256,256),method=Image.Resampling.LANCZOS)
 tile=Image.new('RGB',(512,512));tile.paste(raw,(0,0));tile.paste(ImageOps.mirror(raw),(256,0));tile.paste(ImageOps.flip(raw),(0,256));tile.paste(raw.transpose(Image.Transpose.ROTATE_180),(256,256))
 folder=A/'terrain';folder.mkdir(exist_ok=True);tile.save(folder/'soil.png');chunks=[];overview=Image.new('RGB',(1536,1536),(42,33,30));outline=read(A/'layout.json')['outline'];nativeFactor=512/1024
 for cy in range(12):
  for cx in range(12):
   x=cx*1024;y=cy*1024;mask=Image.new('L',(512,512));dr=ImageDraw.Draw(mask);dr.polygon([((px*F-x)*nativeFactor,(py*F-y)*nativeFactor) for px,py in outline],fill=255)
   if mask.getextrema()==(255,255):name='soil.png';im=tile
   else:
    im=Image.new('RGB',(512,512),(42,33,30));im.paste(tile,(0,0),mask.filter(ImageFilter.GaussianBlur(2)));name=f'edge-{cx}-{cy}.png';im.save(folder/name)
   chunks.append({'file':'terrain/'+name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(folder/name)})
   overview.paste(im.resize((128,128),Image.Resampling.LANCZOS),(cx*128,cy*128))
 overview.save(A/'ground-overview.png');write(A/'terrain-chunks.json',chunks);print('144 floor placements;',len({c['file'] for c in chunks}),'unique 512px textures')
def placements():
 assets=read(A/'packed-assets.json');ps=[]
 for p in read(A/'layout.json')['placements']:
  a=assets[p['assetId']];x,y=p['referenceFoot'];scale=p['worldWidth']*PPU/a['width']
  ps.append({'id':p['id'],'assetId':p['assetId'],'x':x*F,'y':y*F,'scale':scale,'pivot':a['pivot'],'rotation':0,'layer':p['layer'],'depth':y*F,'flipX':p['flipX'],'role':p['role']})
 write(A/'placements.json',ps)
def preview():
 im=Image.open(A/'ground-overview.png').convert('RGBA');s=im.width/SIZE;assets=read(A/'packed-assets.json');ps=read(A/'placements.json')
 for p in sorted(ps,key=lambda p:(p['layer']!='rear',p['depth'])):
  a=assets[p['assetId']];src=Image.open(A/a['file']).convert('RGBA');w=max(1,round(a['width']*p['scale']*s));h=max(1,round(a['height']*p['scale']*s));src=src.resize((w,h),Image.Resampling.LANCZOS)
  if p['flipX']:src=ImageOps.mirror(src)
  im.alpha_composite(src,(round(p['x']*s-w*p['pivot'][0]),round(p['y']*s-h*p['pivot'][1])))
 im.save(Q/'map-overview.png');print('Composed modular overview')
def draft():
 old=read(A/'before/assets/resources/data/maps/centipede-cave.json');m=copy.deepcopy(old);m.update(revision=REV,width=WORLD,height=WORLD,collisionGrid=read(A/'collision-grid.json'))
 assets=read(A/'packed-assets.json');floors=read(A/'terrain-chunks.json');ps=read(A/'placements.json')
 m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/PPU,'background':[42,33,30],'floorChunks':[{'texture':f'maps/{REV}/'+Path(c['file']).stem,**{k:c[k] for k in ['x','y','width','height','sha256']}} for c in floors],'assets':{k:{'texture':f'maps/{REV}/'+k,'width':a['width'],'height':a['height'],'sha256':a['sha256']} for k,a in assets.items()},'props':[{k:v for k,v in p.items() if k!='id'} for p in ps],'sourceMapId':REV,'registrySha256':sha(A/'layout.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':PPU,'policy':'Original modular props, repeated low-memory ground; no commercial-source pixels; author-defined natural collision.'}}
 write(A/'runtime-map.json',m);print('Draft map ready, not installed')
def install():
 m=read(A/'runtime-map.json');mapPath=R/'assets/resources/data/maps/centipede-cave.json';before=A/'before/assets/resources/data/maps/centipede-cave.json'
 assert sha(mapPath)==sha(before),'Concurrent runtime map change; review before installation'
 RUN.mkdir(parents=True,exist_ok=True);metadata(RUN)
 for a in read(A/'packed-assets.json').values():
  dest=RUN/Path(a['file']).name;shutil.copyfile(A/a['file'],dest);metadata(dest)
 for file in {c['file'] for c in read(A/'terrain-chunks.json')}:
  dest=RUN/Path(file).name;shutil.copyfile(A/file,dest);metadata(dest)
 write(mapPath,m)
 write(R/'art-source/maps/centipede-cave-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','catalog':'assets/resources/data/map-catalog.json','tool':'tools/centipede-natural-map.py'})
 write(A/'registration.json',{'revision':REV,'runtimeMap':'assets/resources/data/maps/centipede-cave.json','worldSize':[WORLD,WORLD],'previousWorldSize':[192,192],'conceptLibraryId':'libfile_fde3_f-00e456d6b4cc8191b5909caf83840ed6_c3eb1d9e49c081918eb6e6fe9b0f4f91','conceptSHA256':sha(A/'approved-concept.png'),'runtimeSHA256':sha(mapPath),'commercialArtworkCopied':False,'savedGameWrites':False,'spawnIdentityPreserved':True,'restoreMap':str(before.relative_to(R)),'runtimeTextures':{p.name:sha(p) for p in RUN.glob('*.png')}})
 print('Installed map only; catalog, spawns, monster assets and saves unchanged')
if __name__=='__main__':globals()[sys.argv[1]]()

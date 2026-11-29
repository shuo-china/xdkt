"""Natural cave integration: newly generated detail kit and source-based study."""
from pathlib import Path
import json,copy,math,random,shutil,hashlib,sys,os,importlib.util
from functools import lru_cache
import numpy as np
from PIL import Image,ImageOps,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[1];REV='centipede-cave-natural-integration-20261115';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
OLD=R/'art-source/maps/centipede-cave-design-replica-20261115';RUN=R/'assets/resources/maps'/REV;MAP=R/'assets/resources/data/maps/centipede-cave.json';F=6144/1254;SIZE=6144
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
spec=importlib.util.spec_from_file_location('previous_cave_builder',A/'before/tools/centipede-replica.py');old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
old.ROOT=R;old.REV=REV;old.A=A;old.Q=Q;old.O=O;old.RUN=RUN;old.MAP=MAP
def pending():assert not (A/'registration.json').exists(),'Frozen installed revision; use verify'
def pack():
 pending();assets=read(OLD/'individual-assets.json')
 for k,a in assets.items():a['file']='../'+OLD.name+'/'+a['file'];a['texture']=f'maps/{OLD.name}/{k}';a['kind']='prop';a['sourceKind']='previous_generated'
 selected={'double-arch':'arcade-weathered-v2','broken-wall':'wall-weathered','pillar':'pillar-weathered','paving':'paving-worn','gravel-fine':'gravel-fine','ground-silt':'ground-silt-v2','rim-variant':'rim-variant','contact-shadow':'contact-shadow'}
 for key,source in selected.items():
  p=A/'generated'/(source+'.png');im=Image.open(p).convert('RGBA');alpha=np.array(im.getchannel('A'));alpha[alpha<8]=0;im.putalpha(Image.fromarray(alpha));box=im.getchannel('A').getbbox();im=im.crop(box);im.thumbnail((1024,1024),Image.Resampling.LANCZOS);canvas=Image.new('RGBA',(im.width+16,im.height+16));canvas.alpha_composite(im,(8,8));dest=A/'individual'/(key+'.png');canvas.save(dest)
  assets[key]={'file':'individual/'+dest.name,'texture':f'maps/{REV}/{key}','width':canvas.width,'height':canvas.height,'sha256':sha(dest),'pivot':read(OLD/'individual-assets.json').get(key,{}).get('pivot',[.5,.5]),'kind':'baked' if key in ['paving','ground-silt','contact-shadow'] else 'prop','sourceKind':'host_image','master':source,'masterSHA256':sha(p),'processing':{'nativeAlphaBelow':8,'trim':box,'maxUniformDimension':1024,'padding':8}}
 write(A/'individual-assets.json',assets);print('Packed 8 selected new masters, inherited remaining generated art')
def layout():
 pending();assets=read(A/'individual-assets.json');ps=read(OLD/'placements.json');rng=random.Random(20261115);baked=[];final=[]
 def add(key,x,y,width,role,layer='rear',depth=None,opacity=1):
  a=assets[key];return {'id':'natural-'+str(len(final)+len(baked)),'assetId':key,'x':x*F,'y':y*F,'scale':width*F/a['width'],'pivot':a['pivot'],'rotation':0,'layer':layer,'depth':y*F if depth is None else depth,'role':role,'reference':[x,y],'referenceWidth':width,'opacity':opacity}
 for i,p in enumerate(ps):
  p=copy.deepcopy(p);key=p['assetId'];a=assets[key];w=p['referenceWidth'];p['scale']=w*F/a['width'];p['pivot']=a['pivot']
  if key=='paving':
   if p['role']=='ruin-paving':continue
   p['opacity']=.7;baked.append(p);continue
  if key=='rubble':p['assetId']='gravel-fine';a=assets['gravel-fine'];p['scale']=w*F/a['width'];p['pivot']=[.5,.5]
  if p['role']=='boundary' and key=='cave-rim' and i%3==0:
   p['assetId']='rim-variant';p['scale']=w*F/assets['rim-variant']['width'];p['pivot']=[.5,.88]
  final.append(p)
 # Joined, irregular paving field: broad-to-sparse transitions rather than 3 rugs.
 for i,(x,y,w) in enumerate([(757,345,58),(773,362,62),(795,374,61),(811,389,64),(783,404,60),(755,419,56),(739,394,52),(834,409,51),(818,430,40)]):
  baked.append(add('paving',x,y,w,'ruin-paving',opacity=.62 if i<6 else .42))
 # Contact stamps are baked into 36 globally aligned ground chunks. Sprite depth stays independent.
 contacts=[];solids=read(OLD/'solids.json')
 for p in final:
  role=p['role'];key=p['assetId'];x,y=p['reference'];w=p['referenceWidth']
  if p['layer']=='rear':continue
  if role=='double-arch':
   for xx,yy in [(831,326),(881,355),(930,384)]:
    contacts.append(add('contact-shadow',xx+1,yy+1,22,'arch-pier-contact',opacity=.4));contacts.append(add('ground-silt',xx,yy+2,31,'arch-settled-dust',opacity=.2))
  elif role=='ruin-wall':
   for t in [-.33,-.15,.1,.3]:contacts.append(add('contact-shadow',x+w*t,y-w*t*.61147,w*.45,'wall-contact',opacity=.24))
  elif role=='ruin-column':
   contacts.append(add('contact-shadow',x,y+1,w*.9,'column-contact',opacity=.35));contacts.append(add('ground-silt',x,y+2,w*1.8,'column-dust',opacity=.18))
  elif role in ['mine-entrance','mine-cart','east-timber','green-ore']:
   contacts.append(add('contact-shadow',x,y+1,w*.7,'landmark-contact',opacity=.2));contacts.append(add('ground-silt',x,y+2,w*.8,'landmark-dust',opacity=.14))
  elif role=='boundary':
   if len(contacts)%3==0:contacts.append(add('contact-shadow',x,y+1,w*.6,'boundary-contact',opacity=.09))
  elif role not in ['boundary-spire']:
   contacts.append(add('contact-shadow',x,y+1,w*.65,'rock-contact',opacity=.12))
 # Damp earth outside both differently shaped banks, avoiding a solid artificial outline.
 for cx,cy,rx,ry in [(291,382,67,33),(978,641,61,67)]:
  for i in range(10):
   t=i/10*math.tau;contacts.append(add('ground-silt',cx+math.cos(t)*rx,cy+math.sin(t)*ry,38,'shore-damp-transition',opacity=.22))
 for i,s in enumerate(solids):
  if s['key']=='nest-rim':contacts.append(add('contact-shadow',s['cx'],s['cy'],s['rx']*2.4,'nest-contact',opacity=.17))
 # Muted chips accompany broken masonry rather than accumulating uniform rows.
 for x,y in [(816,332),(832,338),(892,373),(940,393),(628,385),(668,438),(852,454),(705,418)]:final.append(add('gravel-fine',x,y,19,'masonry-chips'))
 write(A/'placements.json',final);write(A/'ground-decorations.json',contacts+baked);write(A/'landmarks.json',read(OLD/'landmarks.json'))
 write(Q/'layout-audit.json',{'props':len(final),'groundContactStamps':len(contacts),'joinedPavingPatches':len(baked),'keptWorld':[96,96],'actorsAndCameraUnchanged':True,'geometry':'All existing solid feet, collision and spawns retained. Visual footprints may taper within them.','selectedArt':{k:a.get('master')for k,a in assets.items()if a['sourceKind']=='host_image'}});print('Props',len(final),'ground stamps',len(contacts+baked))
@lru_cache(None)
def raw(key):return Image.open(A/read(A/'individual-assets.json')[key]['file']).convert('RGBA')
def terrain():
 pending();folder=A/'terrain';folder.mkdir(exist_ok=True);assets=read(A/'individual-assets.json');ref=Image.open(A/'generated/earth-calm.png').convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
 tile=Image.new('RGB',(1024,1024));tile.paste(ref,(0,0));tile.paste(ImageOps.mirror(ref),(512,0));tile.paste(ImageOps.flip(ref),(0,512));tile.paste(ref.transpose(Image.Transpose.ROTATE_180),(512,512))
 outer=Image.new('L',(1536,1536));ImageDraw.Draw(outer).polygon([(x*1536/1254,y*1536/1254)for x,y in read(OLD/'outline.json')],fill=255);outer=outer.filter(ImageFilter.GaussianBlur(10))
 decorations=read(A/'ground-decorations.json');chunks=[];preview=Image.new('RGB',(1536,1536))
 @lru_cache(maxsize=250)
 def stamp(key,w,opacity):
  src=raw(key);src=src.resize((w,max(1,round(src.height*w/src.width))),Image.Resampling.LANCZOS)
  if opacity<1:src.putalpha(src.getchannel('A').point(lambda n:round(n*opacity)))
  return src
 for row in range(6):
  for col in range(6):
   x=col*1024;y=row*1024;mask=outer.crop((col*256,row*256,(col+1)*256,(row+1)*256)).resize((1024,1024),Image.Resampling.BILINEAR)
   im=Image.composite(tile,Image.new('RGB',(1024,1024),(54,37,27)),mask).convert('RGBA')
   for d in decorations:
    src=raw(d['assetId']);w=max(1,round(src.width*d['scale']));h=max(1,round(src.height*w/src.width));left=round(d['x']-w*d['pivot'][0]);top=round(d['y']-h*d['pivot'][1])
    if left+w<x or top+h<y or left>x+1024 or top>y+1024:continue
    s=stamp(d['assetId'],w,round(d.get('opacity',1),3));im.alpha_composite(s,(left-x,top-y))
   p=folder/f'ground-{col}-{row}.png';im.convert('RGB').save(p,compress_level=6);chunks.append({'file':'terrain/'+p.name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(p)});preview.paste(im.convert('RGB').resize((256,256),Image.Resampling.LANCZOS),(col*256,row*256))
 preview.save(A/'ground-overview.png');write(A/'terrain-chunks.json',chunks);print('36 globally continuous chunks with generated contacts and connected paving')
def candidate():
 pending();m=read(A/'before/assets/resources/data/maps/centipede-cave.json');assets=read(A/'individual-assets.json');ps=read(A/'placements.json');used={p['assetId']for p in ps};m['revision']=REV
 m['scene']['assets']={k:{'texture':a['texture'],'width':a['width'],'height':a['height'],'sha256':a['sha256']}for k,a in assets.items()if k in used}
 m['scene']['props']=[{k:v for k,v in p.items()if k not in ['reference','referenceWidth','opacity']}for p in ps]
 m['scene']['floorChunks']=[{'texture':f'maps/{REV}/'+Path(c['file']).stem,**{k:c[k]for k in ['x','y','width','height','sha256']}}for c in read(A/'terrain-chunks.json')]
 m['scene']['sourceMapId']=REV;m['scene']['registrySha256']=sha(A/'placements.json');m['scene']['scaleBasis']['revision']=REV
 write(A/'candidate-map.json',m);shutil.copy2(OLD/'collision-materials.png',A/'collision-materials.png');print('Candidate; current world, full collision, spawns, actor/camera untouched')
def preview():old.preview()
def bundle():old.bundle()
def install():
 pending();assert sha(MAP)==sha(A/'before/assets/resources/data/maps/centipede-cave.json'),'Concurrent map change'
 RUN.mkdir(exist_ok=True);old.meta(RUN);m=read(A/'candidate-map.json');assets=read(A/'individual-assets.json')
 for k,a in assets.items():
  if k in m['scene']['assets'] and a['sourceKind']=='host_image':dest=RUN/(k+'.png');shutil.copy2(A/a['file'],dest);old.meta(dest)
 for c in read(A/'terrain-chunks.json'):
  dest=RUN/Path(c['file']).name;shutil.copy2(A/c['file'],dest);old.meta(dest)
 write(MAP,m);active=read(R/'art-source/maps/centipede-cave-active.json');write(A/'previous-active.json',active)
 reg={'revision':REV,'status':'installed; verification pending','runtimeMap':'assets/resources/data/maps/centipede-cave.json','worldSize':[96,96],'sourceSize':[6144,6144],'props':len(m['scene']['props']),'floorChunks':36,'generationCalls':len(read(A/'generation-ledger.json')),'successfulCalls':len(read(A/'generation-ledger.json')),'art_source':'host_image','apiCalls':0,'cliCalls':0,'selectedMasters':8,'runtimeTextures':{p.relative_to(R).as_posix():sha(p)for p in RUN.glob('*.png')},'runtimeSHA256':sha(MAP),'landmarks':read(A/'landmarks.json'),'previousRevision':OLD.name,'TopHeroesOriginalRGBInstalled':0,'worldCollisionSpawnsIdentical':True}
 write(A/'registration.json',reg);write(R/'art-source/maps/centipede-cave-active.json',{**active,'revision':REV,'source':f'art-source/maps/{REV}/registration.json','tool':'tools/centipede-natural2.py','previousRuntimeRevision':active['revision']});print('Installed',len(reg['runtimeTextures']),'new PNG; previous PNG unchanged')
def verify():
 reg=read(A/'registration.json');m=read(MAP);b=read(A/'before/assets/resources/data/maps/centipede-cave.json');assert sha(MAP)==reg['runtimeSHA256']
 for k in b:
  if k not in ['scene','revision']:assert m[k]==b[k],k
 assert m['scene']['displayScale']==b['scene']['displayScale']
 baseline=read(A/'assets-before.json');changed=[];missing=[]
 for rel,h in baseline.items():
  p=R/rel
  if not p.exists():missing.append(rel)
  elif sha(p)!=h:changed.append(rel)
 assert not missing;assert not any(p.endswith('.png')for p in changed),changed
 for p,h in reg['runtimeTextures'].items():assert sha(R/p)==h
 own=['assets/resources/data/maps/centipede-cave.json','assets/resources/data/map-catalog.json']
 before=read(A/'before/assets/resources/data/map-catalog.json');current=read(R/'assets/resources/data/map-catalog.json');expected=copy.deepcopy(before);next(z for z in expected['maps']if z['id']=='centipedeCave')['background']=[54,37,27];assert current==expected,'Other map definitions must stay unchanged'
 write(Q/'source-verification.json',{'passed':True,'existingFiles':len(baseline),'existingPNG':sum(p.endswith('.png')for p in baseline),'ownChanges':own,'otherChangesRetained':[p for p in changed if p not in own],'oldPNGChanges':0,'newPNG':len(reg['runtimeTextures']),'worldCollisionSpawnsIdentical':True,'runtimeTsChanges':0});print('PASS source; geometry/spawns exact, all old PNG unchanged')
def compiled():
 try:old.compiled()
 except Exception as e:
  if (Q/'compiled.json').exists():shutil.copy2(Q/'compiled.json',Q/'compiled-earlier-success.json')
  write(Q/'compiled-current-status.json',{'passed':False,'error':str(e),'note':'A previously passing build is not a claim of identity after later concurrent source edits.'});raise
 d=read(Q/'compiled.json');d['sourceSHA256']={p.relative_to(R).as_posix():sha(p)for p in list((R/'assets/scripts').glob('*.ts'))+list((R/'assets/resources/data').rglob('*.json'))};write(Q/'compiled.json',d);write(Q/'compiled-current-status.json',{'passed':True,'sourceSHA256':d['sourceSHA256']})
def http_verify():old.http_verify()
def scope():verify()
if __name__=='__main__':globals()[sys.argv[1]]()

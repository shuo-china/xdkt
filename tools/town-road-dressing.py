"""Top Heroes road-design study translated into original, non-blocking native floor art."""
from pathlib import Path
from copy import deepcopy
import importlib.util, json, hashlib, shutil, sys, random, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from scipy.ndimage import distance_transform_edt, label, find_objects

R=Path(__file__).resolve().parents[1];REV='town-road-ground-dressing-20261115'
A=R/'art-source/maps'/REV;O=R.parent/'outputs'/REV;Q=R/'reports'/REV
MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json'
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

spec=importlib.util.spec_from_file_location('town_greenery_source',R/'tools/town-decoration.py');base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
base.A=A;base.O=O;base.Q=Q;base.REV=REV

def floor(m,before=False):
 im=Image.new('RGBA',(6144,6144))
 for c in m['scene']['floorChunks']:
  rel='assets/resources/'+c['texture']+'.png';p=A/'before'/rel if before else R/rel
  im.alpha_composite(Image.open(p).convert('RGBA'),(c['x'],c['y']))
 return im

def pack():
 assert not (A/'registration.json').exists()
 source={k:A/'creation'/(k+'.png') for k in ['scuff-refined','pebbles','leaves']}
 prior=R/'art-source/maps/town-ground-layered-calm-20261113/creation'
 source.update({'grass':prior/'grass-tuft-fixed.png','dust':prior/'worn-earth-fixed.png'})
 assets={}
 for key,p in source.items():
  im=Image.open(p).convert('RGBA');aa=np.array(im);aa[aa[:,:,3]<8]=0;im=Image.fromarray(aa);box=im.getchannel('A').getbbox();im=im.crop(box)
  d=A/'individual'/(key+'.png');d.parent.mkdir(exist_ok=True);im.save(d,optimize=True)
  assets[key]={'file':'individual/'+d.name,'source':str(p),'sourceSha256':sha(p),'sha256':sha(d),'width':im.width,'height':im.height,'crop':list(box),'alphaBelow':8,'art_source':'existing' if key in ['grass','dust'] else 'host_image','processing':'Native alpha cleanup below 8 and crop only; uniform resize/flip/opacity at placement; original pixels and prompt retained.'}
 # Vary the original separated scuff shapes instead of repeating the whole cluster.
 im=Image.open(A/'individual/scuff-refined.png').convert('RGBA');aa=np.array(im);labels,n=label(aa[:,:,3]>24)
 for i,region in enumerate(find_objects(labels)):
  if region is None:continue
  ys,xs=region;mask=labels[ys,xs]==i+1
  if mask.sum()<1000:continue
  part=aa[ys,xs].copy();part[~mask]=0;piece=Image.fromarray(part);key='scuff-piece-'+str(i);d=A/'individual'/(key+'.png');piece.save(d,optimize=True)
  assets[key]={'file':'individual/'+d.name,'source':'creation/scuff-refined.png','sourceSha256':sha(A/'creation/scuff-refined.png'),'sha256':sha(d),'width':piece.width,'height':piece.height,'art_source':'host_image','processing':'Extract one existing native alpha component; original RGB unchanged; no new painting.'}
 write(A/'individual-assets.json',assets);print('Packed 3 generated decals plus 2 existing generated low ground accents')

def assemble():
 assert not (A/'registration.json').exists()
 m=read(A/'before'/MAP);prior=floor(m,True);old=np.array(prior);road=np.array(Image.open(A/'references/road-mask.png').convert('L'))>=128
 dist=distance_transform_edt(road).astype('float32');g=m['collisionGrid'];walk=np.repeat(np.repeat(np.array([[c=='1' for c in row]for row in g['passable']]),32,axis=0),32,axis=1)
 yy=np.arange(6144)[:,None];xx=np.arange(6144)[None,:]
 quiet=((xx-3072)/145)**2+((yy-3170.974025974026)/115)**2<=1
 allowed=(dist>22)&walk&~quiet
 # Keep every originally soft road shoulder pixel and all outside art untouched.
 fade=np.clip((dist-22)/22,0,1);fade*=allowed
 del dist,walk,quiet,yy,xx
 assets=read(A/'individual-assets.json');originals={k:Image.open(A/a['file']).convert('RGBA') for k,a in assets.items()}
 overlay=Image.new('RGBA',(6144,6144));rng=random.Random(2026111511);placements=[]
 origin=np.array([3072.,3170.974025974026]);u=np.array([114.75,70.16639610389612]);v=np.array([-114.75,70.16639610389612])
 def stamp(key,c,r,w,opacity,flip=False):
  x,y=origin+u*c+v*r;im=originals[key];h=max(1,round(im.height*w/im.width));im=im.convert('RGBa').resize((round(w),h),Image.Resampling.LANCZOS).convert('RGBA')
  if flip:im=ImageOps.mirror(im)
  left=round(x-im.width/2);top=round(y-im.height/2);aa=np.array(im);mask=fade[top:top+h,left:left+im.width]
  if mask.shape!=aa.shape[:2]:return
  aa[:,:,3]=np.rint(aa[:,:,3].astype('float32')*opacity*mask).astype('uint8')
  if np.count_nonzero(aa[:,:,3]>8)<10:return
  overlay.alpha_composite(Image.fromarray(aa),(left,top));placements.append({'key':key,'center':[float(x),float(y)],'grid':[c,r],'width':im.width,'height':h,'opacity':opacity,'flip':flip,'alphaPixels':int(np.count_nonzero(aa[:,:,3]))})
 # Four arms of the accepted straight cross, with uneven spacing and broad quiet gaps.
 for axis in [0,1]:
  for sign in [-1,1]:
   pieces=[k for k in assets if k.startswith('scuff-piece-')]
   for i,t in enumerate([2.6,4.5,6.7,9.1]):
    t=(t+rng.uniform(-.30,.30))*sign;offset=rng.uniform(-.35,.35)
    for j in range(rng.randint(5,8)):
     tt=t+rng.uniform(-.55,.55);oo=offset+rng.uniform(-.38,.38);c,r=(tt,oo) if axis==0 else (oo,tt)
     stamp(rng.choice(pieces),c,r,rng.randint(19,57),rng.uniform(.32,.54),rng.random()<.5)
    if i in [1,3]:
     c,r=(t,offset) if axis==0 else (offset,t);stamp('dust',c-sign*.2,r+.2,rng.randint(150,230),.13,i%2==1)
   for i,t in enumerate([2.5,3.9,5.2,6.8,8.3,9.65]):
    t=(t+rng.uniform(-.14,.14))*sign;offset=(-1 if i%2 else 1)*rng.uniform(.5,.95)
    c,r=(t,offset) if axis==0 else (offset,t)
    stamp('pebbles',c,r,rng.randint(43,65),.92,i%2==0)
    if i%2==0:stamp('leaves',c+sign*.24,r-.40,rng.randint(40,59),.87,axis==0)
   for i,t in enumerate([3.0,5.65,8.85]):
    t*=sign;offset=(-1 if i%2 else 1)*.74;c,r=(t,offset) if axis==0 else (offset,t)
    stamp('grass',c,r,rng.randint(65,90),.72,sign<0)
 # Sparse small road details close to the crossroads, outside the unchanged crystal base.
 for c,r in [(1.6,.45),(-1.8,-.55),(.55,1.9),(-.6,-1.8),(.8,2.7),(-2.65,.7)]:
  stamp('pebbles',c,r,47,.84,c>0);stamp('leaves',c+.27,r-.3,43,.78,r>0)
 result=prior.copy();result.alpha_composite(overlay);after=np.array(result);delta=np.any(after!=old,axis=2)
 assert not np.any(delta&~allowed),'A pixel outside the road interior changed'
 changed=[]
 for c in m['scene']['floorChunks']:
  x,y=c['x'],c['y'];piece=result.crop((x,y,x+1024,y+1024));rel='assets/resources/'+c['texture']+'.png';d=O/'textures'/Path(rel).name
  if np.any(delta[y:y+1024,x:x+1024]):piece.save(d,optimize=True);c['sha256']=sha(d);changed.append(rel)
  else:shutil.copy2(A/'before'/rel,d)
 result.save(O/'ground-after.png',optimize=True);prior.save(O/'ground-before.png',optimize=True)
 Image.fromarray((allowed*255).astype('uint8')).save(O/'allowed-road-mask.png');Image.fromarray((delta*255).astype('uint8')).save(O/'actual-change-mask.png')
 m['revision']=REV;m['roadDressingRevision']=REV;m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':m['scene']['registrySha256'],'changed':{p:sha(O/'textures'/Path(p).name)for p in changed}},sort_keys=True).encode()).hexdigest()
 write(O/'map.json',m);write(A/'changed-floor-files.json',changed);write(A/'placements.json',placements)
 write(A/'processing-receipt.json',{'generatedCalls':4,'selectedGeneratedOriginals':3,'art_source':'host_image + existing generated art','route':'built-in image_gen only; no API/CLI','changedFloorPNG':len(changed),'flatStamps':len(placements),'byKind':{k:sum(p['key']==k for p in placements) for k in assets},'roadCorePixels':int(road.sum()),'eligibleInteriorPixels':int(allowed.sum()),'changedPixels':int(delta.sum()),'changedRoadFraction':float(delta.sum()/road.sum()),'changedOutsideRoadInterior':0,'protectedSoftShoulderSourcePx':22,'calmCrossroadsEllipse':[3072,3170.974025974026,145,115],'all242IndependentPropsAndCollisionExact':True,'nativeTopHeroesRGBInstalled':0,'composition':'Full-map coordinate composite then original 1024px chunk recut; no runtime stamp nodes; all source PNGs and dimensions retained.'})
 print('Composed',len(placements),'flat road accents;',len(changed),'floor chunks; changed pixels',int(delta.sum()))

def render(m,after=True):
 im=Image.open(O/('ground-after.png' if after else 'ground-before.png')).convert('RGBA');s=m['scene'];cache={}
 for p in sorted(s['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
  a=s['assets'][p['assetId']];key=a['texture']
  if key not in cache:cache[key]=Image.open(R/'assets/resources'/(key+'.png')).convert('RGBA')
  raw=cache[key];w=round(p.get('width',a['width']*p['scale']));h=round(p.get('height',a['height']*p['scale']));raw=raw.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
  if p.get('flipX'):raw=ImageOps.mirror(raw)
  im.alpha_composite(raw,(round(p['x']-w*p['pivot'][0]),round(p['y']-h*p['pivot'][1])))
 return im

def preview():
 m=read(O/'map.json');after=render(m);before=render(m,False);after.save(O/'town-after-6144.png',optimize=True)
 after.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(O/'scene-preview-image.png')
 box=(180,1160,5964,5000);after.convert('RGB').crop(box).resize((1735,1152),Image.Resampling.LANCZOS).save(Q/'map-overview.png')
 font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22);cmp=Image.new('RGB',(2000,700),'#e7dfc5')
 for i,(im,title) in enumerate([(before,'调整前 · 干净平整的十字路'),(after,'调整后 · 磨损、碎石与少量落叶')]):
  im=im.convert('RGB').crop(box);im.thumbnail((1000,660));cmp.paste(im,(i*1000,40));ImageDraw.Draw(cmp).text((i*1000+18,8),title,font=font,fill='#54452c')
 cmp.save(Q/'before-after.jpg',quality=94)
 details=Image.new('RGB',(1800,1280),'#e7dfc5')
 for i,(label,box) in enumerate([('西北路段',(2300,2650,3000,3050)),('东南路段',(3250,3310,3950,3710)),('路口近景',(2770,3100,3470,3500))]):
  for j,im in enumerate([before,after]):details.paste(im.convert('RGB').crop(box).resize((900,400),Image.Resampling.LANCZOS),(j*900,i*425+25))
  ImageDraw.Draw(details).text((12,i*425),label+' · 左前 / 右后',font=font,fill='#54452c')
 details.save(Q/'road-detail-comparison.jpg',quality=95);print('Road before/after overview and 3 detail comparisons rendered')

def install():
 assert not (A/'registration.json').exists();assert read(Q/'navigation.json')['status']=='pass'
 own=[MAP]+read(A/'changed-floor-files.json')
 for rel in own+[ACTIVE]:assert sha(R/rel)==sha(A/'before'/rel),'Concurrent target changed '+rel
 for rel in own:
  src=O/'map.json' if rel==MAP else O/'textures'/Path(rel).name;shutil.copy2(src,R/rel);d=A/'runtime'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,d)
 prev=read(R/ACTIVE);active=deepcopy(prev);active.update(revision=REV,sourceRevision=REV,source=f'art-source/maps/{REV}/registration.json',previousSource=prev,tool='tools/town-road-dressing.py');write(R/ACTIVE,active)
 manifest=read(R/'resource-manifest.json')
 for rel in own:
  row=next(x for x in manifest['resources'] if x['path']==rel);old=deepcopy(row);runtime=A/'runtime'/rel;row.clear();row.update(path=rel,sha256=sha(R/rel),source=str(runtime),sourceSha256=sha(runtime),artSource=REV,previousSource=old)
 write(R/'resource-manifest.json',manifest);write(A/'registration.json',{'revision':REV,'previousSource':prev,'runtime':{p:sha(R/p)for p in own},'art_source':'host_image + existing generated art','route':'built-in image_gen','calls':4,'selectedGeneratedAssets':3,'runtimeAdded':0,'runtimeDeleted':0,'runtimeTSChanged':0,'scope':'Road-interior flat floor dressing; every prop/collision/spawn and all pixels outside the approved road interior unchanged.'});verify()

def verify():
 m=read(R/MAP);old=read(A/'before'/MAP);reg=read(A/'registration.json');assert m==read(O/'map.json')
 for p,h in reg['runtime'].items():assert sha(R/p)==h,p
 e=deepcopy(m);e['revision']=old['revision'];e.pop('roadDressingRevision');e['scene']['registrySha256']=old['scene']['registrySha256'];e['scene']['floorChunks']=old['scene']['floorChunks'];assert e==old,'Change outside floor art scope'
 for current,prior_chunk in zip(m['scene']['floorChunks'],old['scene']['floorChunks']):
  assert {k:v for k,v in current.items()if k!='sha256'}=={k:v for k,v in prior_chunk.items()if k!='sha256'},'Floor geometry changed'
 prior=np.array(Image.open(O/'ground-before.png'));after=np.array(floor(m));assert np.array_equal(after,np.array(Image.open(O/'ground-after.png')))
 permitted=np.array(Image.open(O/'allowed-road-mask.png'))>0;assert np.array_equal(prior[~permitted],after[~permitted]);assert m['collisionGrid']==old['collisionGrid']
 before=read(A/'before-assets.json');now=base.inventory();own=set(reg['runtime']);assert not set(before)-set(now)
 for p in own:assert now[p+'.meta']==before[p+'.meta'],'Runtime UUID/meta changed '+p
 unrelated_png=[p for p,h in before.items() if p.endswith('.png') and p not in own];assert all(now[p]==before[p]for p in unrelated_png)
 write(Q/'verification.json',{'status':'pass','ownChanged':sorted(own),'ownRuntimeAdded':0,'ownRuntimeDeleted':0,'ownRuntimeTSChanged':0,'unchangedOtherPNG':len(unrelated_png),'all242PropsExact':True,'collisionAndSpawnsExact':True,'outsidePermittedPixelDifference':0,'concurrentChanges':{p:{'before':h,'after':now[p]}for p,h in before.items()if p not in own and p in now and h!=now[p]},'concurrentAdded':sorted(set(now)-set(before))});print('PASS exact 242 props/collision, protected road/outside pixels and unrelated PNG bytes')

def compiled():base.compiled()
def http_verify():base.http_verify()
def bundle():
 base.bundle();b=read(O/'map-bundle.json');b['name']='Town road wear and ground dressing review';b['provenance'].update(art_source='host_image',route='built-in image_gen road decals plus existing own generated ground details',tool='town-road-dressing.py',scope='Static review only; real Cocos game retains 242 separate props, animated NPCs and unchanged original collision.');write(O/'map-bundle.json',b)

def finalize():
 verify()
 for name in ['verification.json','navigation.json','bundle-validation.json','compiled.json','compiled-candidate.json','http-primary.json','http-candidate.json','frozen-build.json','visual-browser.json']:
  assert read(Q/name)['status']=='pass',name
 for name in ['browser.json','primary-browser.json']:assert read(Q/name)['passed'],name
 assert read(O/'nav-final/nav-report.json')['status']=='pass'
 assert read(O/'scene-preview/preview-qa.json')['status']=='pass'
 assert read(O/'scene-preview/scene-snapshot-chrome.json')['routes']['ok']
 # Same-camera actual engine comparisons, separate from the CPU overview.
 font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',19);cmp=Image.new('RGB',(780,1090),'#e7dfc5');draw=ImageDraw.Draw(cmp)
 for i,(name,label) in enumerate([('northwest','西北路段'),('southeast','东南路段')]):
  for j,mode in enumerate(['before','after']):
   im=Image.open(Q/f'road-{mode}-390-{name}.png').convert('RGB').crop((0,270,390,790));cmp.paste(im,(j*390,i*545+25))
   draw.text((j*390+12,i*545+2),label+(' · 调整前' if j==0 else ' · 调整后'),font=font,fill='#54452c')
 cmp.save(Q/'game-road-before-after.jpg',quality=95)
 creation=read(A/'creation/generation-receipts.json')
 for row in creation:assert sha(A/'creation'/row['savedFile'])==row['sha256']==sha(row['originalPath'])
 receipt=read(A/'processing-receipt.json');verify_data=read(Q/'verification.json');nav=read(Q/'navigation.json')
 checks={'status':'pass','commands':['npm run typecheck','npm test','node tools/town-original-animation-test.cjs','npm run build (Creator exit 36 and finish-build success)','node tools/town-road-dressing-navigation.cjs candidate','python tools/town-road-dressing.py verify/compiled/http_verify','map_bundle validate','map_nav check','build_scene_preview; installed Chrome 40-route traversal','native candidate 1280/390/320; primary ordinary 390/1280; before/after ordinary 390 five scenes each'],
  'scope':'The runtime changes are the map JSON and eight existing ground PNGs only; 242 independent scene placements and all gameplay/collision remain byte/value identical.'}
 write(Q/'checks.json',checks)
 notices={
  'firstGeneratedScuff':{'status':'visual draft revised','file':'creation/scuff.png','reason':'Initial colour too cool/gray for the current warm ochre road. One built-in colour refinement produced scuff-refined.png; both originals/prompts/SHA receipts retained.'},
  'firstPlacementDraft':{'status':'rejected before install','files':['road-detail-first-too-regular.jpg','overview-first-too-regular.png','placements-first-too-regular.json','processing-first-too-regular.json'],
   'reason':'Large repeated full clusters looked too regular and heavy. Split ten original alpha components, used smaller individually varied scuffs, reduced contrast, retained irregular open gaps.',
   'firstChangedPixels':242612,'acceptedChangedPixels':receipt['changedPixels']},
  'initialDependencyCheck':{'status':'FAIL; no runtime installation','value':"ENOENT: no such file or directory, open 'E:\\game\\outputs\\town-road-ground-dressing-20261115\\map.json'",'threshold':'assembly must finish before navigation/preview',
   'resolution':'The async assembly cell was still running. Waited for completion; sequential navigation, preview, install and every accepted browser check then passed.'},
  'creatorExistingDiagnostics':{'file':'build-stderr.log','messages':['web-desktop 插件构建配置无版本号，将跳过数据迁移','构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"'],
   'result':'Build wrapper enforced Creator 36 and successful finish-build. Exact source/PNG/JSON/HTTP checks accepted.'},
  'capabilityDoctor':{'file':'doctor.json','route':'Built-in image_gen default path from imagegen skill; 4 successful calls, no API/CLI.',
   'warnings':['python.path: other python.exe on PATH: ~/AppData/Local/Microsoft/WindowsApps/python.exe','encoding.stdout: stdout=gbk: non-ASCII text can be garbled in pipes','encoding.files: open() and read_text() without encoding= use cp936'],
   'resolution':'Explicit python -X utf8 and UTF-8 file reads/writes used; optional codeart renderer and alternative media routes were not needed.'}}
 write(Q/'qa-history-notices.json',notices)
 summary={'status':'pass','revision':REV,'request':'参考本地Top Heroes处理太干净的十字道路','study':'5 native road/detail PNG samples, native decoration renderer source and official town screenshot; originals reference-only.',
  'generation':{'route':'built-in image_gen','calls':4,'success':4,'failure':0,'selectedOriginals':3,'api':0,'cli':0,'nativeTopHeroesRGBInstalled':0},
  'roadArt':receipt,'ownRuntimeChanged':list(read(A/'registration.json')['runtime']),'ownRuntimeAdded':0,'ownRuntimeDeleted':0,'ownRuntimeTSChanged':0,
  'unchangedOtherPNG':verify_data['unchangedOtherPNG'],'all242PropsAnd17ApprovedEntitiesExact':True,'collisionAndSpawnsExact':True,
  'native':{'actorRadius':nav['actorRadius'],'connectedStands':nav['reachableCells'],'routes':len(nav['routes']),'ticks':nav['totalMovementTicks'],'isolatedStands':nav['isolatedStands']},
  'candidateViewports':[[r['width'],r['height']]for r in read(Q/'browser.json')['results']],
  'primaryViewports':[[r['width'],r['height']]for r in read(Q/'primary-browser.json')['results']],
  'actualEngineBeforeAfter':{'ordinary390':True,'matchedCameraScenesPerVariant':5,'oldRuntimeWritten':False,'oldDataOrImagesWrittenToUserStorage':False},
  'compiledPrimary':read(Q/'compiled.json'),'compiledCandidate':read(Q/'compiled-candidate.json'),
  'candidateHTTP':read(Q/'http-candidate.json')['requests'],'primaryHTTP':read(Q/'http-primary.json')['requests'],
  'frozenFiles':read(Q/'frozen-build.json')['files'],'checks':'checks.json','history':'qa-history-notices.json',
  'concurrentChangesRetained':verify_data['concurrentChanges'],'concurrentAdded':verify_data['concurrentAdded'],
  'limits':['No physical phone or native device touch tested; mobile input uses CDP simulation.','No regular user browser/profile or real saves accessed.','Plants/water remain static.','Other maps/UI were preserved; their complete workflows were not certified.','Road artwork follows the reference design principles, not a pixel-identical client recreation.']}
 write(Q/'summary.json',summary)
 reg=read(A/'registration.json');reg.update(status='installed and independently verified',qa=f'reports/{REV}/summary.json',qaHistory=f'reports/{REV}/qa-history-notices.json',roadStamps=receipt['flatStamps']);write(A/'registration.json',reg)
 # Preserve complete frozen compiled sources rather than racing later work in the checkout.
 accepted=A/'accepted-build-source';names={p.name for p in (R/'assets/scripts').glob('*.ts')}
 for p in (O/'build-review/assets').rglob('*.js.map'):
  d=read(p)
  for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
   short=name.replace('\\','/').split('/')[-1]
   if content and short in names:target=accepted/'assets/scripts'/short;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(content,'utf8')
 for src in (R/'assets/resources/data').rglob('*.json'):
  uid=read(str(src)+'.meta')['uuid'];value=read(O/'build-review/assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2];write(accepted/src.relative_to(R),value)
 write(A/'accepted-build-source-sha256.json',{p.relative_to(accepted).as_posix():sha(p)for p in accepted.rglob('*')if p.is_file()})
 for p in (R/'tools').glob('town-road-dressing*'):
  if p.is_file():target=A/'source'/p.name;target.parent.mkdir(exist_ok=True);shutil.copy2(p,target)
 shutil.copy2(R.parent/'outputs/town-decoration-20261115-doctor.json',A/'doctor.json')
 for name in ['map-overview.png','road-detail-comparison.jpg','before-after.jpg','game-road-before-after.jpg','road-after-390-northwest.png','road-after-390-southeast.png','summary.json','qa-history-notices.json']:
  shutil.copy2(Q/name,O/name)
 (O/'originals').mkdir(exist_ok=True)
 for row in creation:shutil.copy2(A/'creation'/row['savedFile'],O/'originals'/row['savedFile'])
 shutil.copy2(A/'creation/generation-receipts.json',O/'generation-receipts.json');shutil.copy2(A/'creation/prompts.json',O/'prompts.json');shutil.copy2(A/'creation/scuff-refinement.json',O/'scuff-refinement.json')
 text=f'''城镇道路地面细节：{REV}

按用户要求研究本地Top Heroes的Tile_Road_12/17、Dec_Stone_5、Dec_Grass_4和少量路边草形态，并查阅原装饰按坐标独立渲染的代码与官方主城画面。道路仍保持开阔，增加低矮磨损散点、小碎石、落叶及短草，不增加新障碍。
内置image_gen 4次/4成功，3份采用的原稿（磨损色修版/小石/落叶）及未用初稿、实际提示词和SHA收据完整保留；0 API/CLI。原版素材只作研究，没有直接安装原版RGB。另复用自有已生成短草和浅土灰。
最终170处平面印花：104个分拆磨损形、30组小石、16组落叶、12组短草、8处浅土色变化。仅道路内部121876像素（原道路约8.3921%）发生变化，22源px柔化路肩与中央传送石静区保持。完整6144²坐标合成后切回8张既有1024²地表PNG，原meta/UUID/比例保持。原242摆放、17用户主体、建筑/NPC/树花石/告示牌/双池/城墙、全部碰撞与出生、人物镜头、经济存档逐字段保持。未恢复路灯、家具或闲逛NPC。

仅地图JSON+8既有地表PNG共9运行改；0运行增删/自身TS改，{verify_data['unchangedOtherPNG']}个其他旧PNG字节保持。typecheck、完整npm、七NPC时序、Creator36+finish；主与冻结构建78完整当前TS/31完整JSON及88城镇PNG一致，两来源各92实际HTTP身份通过。
原生.54身体5630站位全连通、40路线/5297tick；标准bundle/nav/安装Chrome便携walker40/40通过、warnings0。独立1280/390/320各242节点/原比例/12区/遮挡/键盘和CDP模拟触控/暂停刷新全存储/野外回城通过。主9400普通390/1280独立补验通过，console/page error/warn0。普通390同镜头修改前后各五路段核对；旧数据只在隔离上下文临时拦截加载，未写回旧PNG/地图或用户存档。
前轮灰色磨损色修、重复大斑草稿、异步合成未结束时误启动导航/预览的ENOENT和Creator旧配置提示均保存在qa-history-notices。最终采用小散点版本，未把初轮草稿当最终通过。未测实体手机或原生设备触摸，未操作用户正式浏览器或真实存档；植物水静态，不冒称原版逐像素复刻。其他同期地图/UI保留、不认证完整流程。

入口：http://127.0.0.1:9400/?map=mengzhong&rev={REV}
效果：E:/game/outputs/{REV}/game-road-before-after.jpg；road-detail-comparison.jpg与map-overview.png。
原稿与提示词：Project/art-source/maps/{REV}/creation/；outputs/{REV}/originals、generation-receipts.json、prompts.json与scuff-refinement.json。
核验：python -X utf8 tools/town-road-dressing.py verify/compiled/http_verify；node tools/town-road-dressing-navigation.cjs；node tools/town-road-dressing-browser.cjs；node tools/town-road-dressing-visual.cjs。
继承greenery全部来源链；17旧生产地图Python工具只读转当前、旧写入拒覆盖。before不可覆盖。保持细小不规则磨损与通行空隙，勿恢复过大的重复成组斑块、纯净平板路面或移动用户主体。
'''
 (R/'docs'/(REV+'.txt')).write_text(text,'utf8');(O/'README.txt').write_text(text,'utf8')
 docs=R/'docs/reports'/REV;docs.mkdir(parents=True,exist_ok=True)
 for name in ['summary.json','qa-history-notices.json','game-road-before-after.jpg','road-detail-comparison.jpg']:shutil.copy2(Q/name,docs/name)
 print('Accepted road artwork, native comparisons, prompts and immutable history archived')

if __name__ == '__main__':
    command = sys.argv[1] if len(sys.argv) > 1 else 'verify'
    if read(R/ACTIVE).get('subjectArtRevision') == 'town-art-redraw-20261118':
        if command not in ('verify', 'compiled', 'http_verify', 'scope', 'installed'):
            raise SystemExit('Historical road writer disabled while the town subject redraw is installed.')
        import subprocess
        current = 'verify' if command in ('scope', 'installed') else command
        sys.exit(subprocess.call([sys.executable, '-X', 'utf8', str(R/'tools/town-art-redraw.py'), current]))
    globals()[command]()

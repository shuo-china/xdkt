"""Install and verify the approved fire dragon, preserving current map/economy state."""
from pathlib import Path
from PIL import Image
import json,hashlib,shutil,uuid,sys
R=Path(__file__).resolve().parents[1];V='fire-dragon-god-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V;S=R.parent/'outputs/fire-dragon-god-20261105'
DATA=['monster-catalog','monster-pixels','map-catalog','maps/scorching-canyon']
OWN=['assets/scripts/'+n for n in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']]+['assets/resources/data/'+n+'.json' for n in DATA]
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'First snapshot only'
 for n,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(n+'-before-assets.json'),inventory(r))
 for rel in OWN+['art-source/maps/scorching-canyon-active.json','tools/monster-actions-preview.cjs','tools/verify-resources.py','tools/dragon-plague-rosters.py','tools/dragon-plague-rosters-test.cjs','tools/scorching-canyon.py']:
  copy(R/rel,P/'before'/rel)
 hashes={}
 for p in S.rglob('*'):
  rel=p.relative_to(S)
  if not p.is_file() or rel.parts[0] in ['animation-frames','qa','animations'] or p.suffix in ['.gif','.zip']:continue
  copy(p,A/'approved-source'/rel);hashes[rel.as_posix()]=sha(p)
 write(A/'source-sha256.json',hashes);print('Frozen current Project/Demo baselines and approved source')
def build():
 m=read(A/'sampled-meshes.json');regions={};x=y=4;row=0;parts=list(dict.fromkeys(v['part'] for v in m['meshes'].values()))+['flame-1','flame-2','flame-3']
 for name in parts:
  w,h=Image.open(A/'approved-source/parts'/(name+'.png')).size
  if x+w+4>4096:x=4;y+=row+8;row=0
  regions[name]=[x,y,w,h];x+=w+8;row=max(row,h)
 height=2**(y+row+3).bit_length();atlas=Image.new('RGBA',(4096,height));lines=['FireDragonGod.png',f'size: 4096,{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
 for name,(x,y,w,h) in regions.items():
  atlas.paste(Image.open(A/'approved-source/parts'/(name+'.png')).convert('RGBA'),(x,y))
  lines += [name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
 masters=A/'masters';masters.mkdir(exist_ok=True);atlas.save(masters/'FireDragonGod.png');(masters/'FireDragonGodPixels.atlas').write_text('\n'.join(lines)+'\n')
 parents={'coil':'root','neckBase':'coil','neckUpper':'neckBase','head':'neckUpper','jaw':'head','near':'neckBase','far':'neckBase','mouth':'head'};bones=[{'name':'root'}]
 for n,par in parents.items():
  p=m['setupJoints'][n];base=m['setupJoints'][par] if par!='root' else [0,0];bones.append({'name':n,'parent':par,'x':p[0]-base[0],'y':p[1]-base[1]})
 skin={}
 for n in m['order']:
  mesh=m['meshes'][n];names=[n] if n!='flame' else ['flame-'+str(i) for i in range(4)]
  skin[n]={k:{'type':'mesh','path':mesh['part'] if n!='flame' else k,'uvs':mesh['uvs'],'triangles':mesh['triangles'],'vertices':m['setup'][n],'width':mesh['size'][0],'height':mesh['size'][1]} for k in names}
 anim={};mapping={'Idle':'idle','Move':'walk','Attack':'attack','Hit':'hurt','Die':'die'}
 for name,a in m['actions'].items():
  deform={n:{k:[{'time':f['time'],'vertices':[round(v-s,5) for v,s in zip(f['meshes'][n],m['setup'][n])]} for f in a['frames']] for k in skin[n]} for n in m['order']}
  tracks={}
  for b in bones[1:]:
   tracks[b['name']]={'translate':[{'time':f['time'],'x':round(f['joints'][b['name']][0]-(f['joints'][b['parent']][0] if b['parent']!='root' else 0)-b['x'],5),'y':round(f['joints'][b['name']][1]-(f['joints'][b['parent']][1] if b['parent']!='root' else 0)-b['y'],5)} for f in a['frames']]}
  anim[mapping[name]]={'deform':{'default':deform},'bones':tracks,'slots':{'flame':{'color':[{'time':f['time'],'color':'ffffff'+format(round(f['flame']*255),'02x')} for f in a['frames']],'attachment':[{'time':f['time'],'name':'flame-'+str(f['flameFrame'])} for f in a['frames']]}}}
 doc={'skeleton':{'spine':'3.8.99','width':995,'height':1119,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n if n!='flame' else 'flame-0',**({'color':'ffffff00'} if n=='flame' else {})} for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':anim}
 (masters/'FireDragonGodPixels.json').write_text(json.dumps(doc,separators=(',',':')),encoding='utf8');write(A/'atlas-regions.json',regions);print('Built atlas',atlas.size,'10 unchanged RGBA parts, 9 slots, 9 bones, five clips')
def meta(dst,template,atlas=None):
 v=read(template);v=json.loads(json.dumps(v).replace(v['uuid'],str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))).replace('Centipede','FireDragonGod'))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def edit(rel,fn):
 p=R/rel;old=p.read_bytes().decode('utf8');new=fn(old);assert old!=new,rel+' no change';p.write_bytes(new.encode('utf8'))
def install():
 assert not (A/'registration.json').exists(),'Install once; verify afterwards'
 for rel in OWN:assert sha(R/rel)==sha(P/'before'/rel),'Concurrent change: '+rel
 dest=R/'assets/resources/spine/fire-dragon-god';assert not dest.exists();dest.mkdir(parents=True);t=R/'assets/resources/spine/centipede';meta(dest,Path(str(t)+'.meta'));receipts=[]
 for name in ['FireDragonGod.png','FireDragonGodPixels.atlas','FireDragonGodPixels.json']:
  p=dest/name;copy(A/'masters'/name,p);meta(p,t/(name.replace('FireDragonGod','Centipede')+'.meta'),dest/'FireDragonGodPixels.atlas' if p.suffix=='.json' else None);receipts.append({'runtime':p.relative_to(R).as_posix(),'master':(A/'masters'/name).relative_to(R).as_posix(),'sha256':sha(p)})
 cat=read(R/'assets/resources/data/monster-catalog.json');assert not any(x['id']=='fireDragonGod' for x in cat['monsters']);cat['monsters'].append({'id':'fireDragonGod','name':'火龙神','skeleton':'spine/fire-dragon-god/FireDragonGod','spawnKey':'fireDragonGodSpawns'});write(R/'assets/resources/data/monster-catalog.json',cat)
 m=read(A/'sampled-meshes.json');vs=[v for a in m['actions'].values() for f in a['frames'] for v in f['meshes'].values()];xs=[x for v in vs for x in v[::2]];ys=[y for v in vs for y in v[1::2]]
 pixels=read(R/'assets/resources/data/monster-pixels.json');pixels['monsters']['fireDragonGod']={'height':1119,'width':995,'shadowX':0,'shadowWidth':650,'previewBounds':[min(xs),min(ys),max(xs),max(ys)]};write(R/'assets/resources/data/monster-pixels.json',pixels)
 p=R/'assets/resources/data/maps/scorching-canyon.json';mapdata=read(p);spawn={'x':-118.25,'y':6.25};mapdata['fireDragonGodSpawns']=[spawn];mapdata['safeZone']=False;write(p,mapdata)
 p=R/'assets/resources/data/map-catalog.json';cat=read(p);entry=next(e for e in cat['maps'] if e['id']=='scorchingCanyon');entry.update(mode='field',description='熔岩尖岩环绕暗红峡谷，火龙神盘踞其中。');write(p,cat)
 edit('assets/scripts/MonsterConfig.ts',lambda s:s.replace('export const MONSTERS={',"/** Approved fire dragon integration; common combat baseline, map economy remains authoritative. */\nexport const FIRE_DRAGON_GOD = {unitId:610800,hp:150,attack:8,speed:1.55,radius:.52,hurtRadius:.56,skill:{id:610800,range:110,delayTime:400,reloadTime:800,bullets:[61080001]},bullet:{id:61080001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0}} as const;\nexport const MONSTERS={fireDragonGod:FIRE_DRAGON_GOD,").replace('export const MONSTER_MOVE={',"export const MONSTER_MOVE={fireDragonGod:'walk',"))
 edit('assets/scripts/Battle.ts',lambda s:s.replace('export interface MapConfig {','export interface MapConfig { fireDragonGodSpawns?: Point[];',1).replace('export type UnitKind = ',"export type UnitKind = 'fireDragonGod' | ").replace("for(const kind of ['zumaGuardian'","for(const kind of ['fireDragonGod','zumaGuardian'"))
 finish_install()
def finish_install():
 assert not (A/'registration.json').exists()
 receipts=[];spawn={'x':-118.25,'y':6.25}
 for name in ['FireDragonGod.png','FireDragonGodPixels.atlas','FireDragonGodPixels.json']:
  p=R/'assets/resources/spine/fire-dragon-god'/name;assert sha(p)==sha(A/'masters'/name);receipts.append({'runtime':p.relative_to(R).as_posix(),'master':(A/'masters'/name).relative_to(R).as_posix(),'sha256':sha(p)})
 def game(s):
  for a,b in [("const generated=u.kind===","const generated=u.kind==='fireDragonGod'||u.kind==="),("root,u.kind==='demonDragonBladesman'?'魔龙刀兵'","root,u.kind==='fireDragonGod'?'火龙神':u.kind==='demonDragonBladesman'?'魔龙刀兵'"),("const forward=(u.kind===","const forward=(u.kind==='fireDragonGod'||u.kind==="),("if((target.kind===","if((target.kind==='fireDragonGod'||target.kind==="),("tv.hitAge=target.kind===","tv.hitAge=target.kind==='fireDragonGod'?.65:target.kind==="),("(u.kind==='demonDragonBladesman'?437:","(u.kind==='fireDragonGod'?1119:u.kind==='demonDragonBladesman'?437:"),("(u.kind==='demonDragonBladesman'?210:","(u.kind==='fireDragonGod'?500:u.kind==='demonDragonBladesman'?210:"),("255*clamp(((u.kind===","255*clamp(((u.kind==='fireDragonGod'?3:u.kind==="),("if(u.kind==='zumaStatue'||u.kind==='womaLeader'||","if(u.kind==='fireDragonGod'||u.kind==='zumaStatue'||u.kind==='womaLeader'||")]:
   assert a in s,a;s=s.replace(a,b)
  anchor="if(u.kind==='magicDragonLord'&&name==='attack')";assert anchor in s
  return s.replace(anchor,"// Authored fire impact .8s / 2 = existing 400ms damage event.\n        if(u.kind==='fireDragonGod'&&name==='attack'){entry.timeScale=2;v.skeleton.addAnimation(0,'idle',true,0);}\n\n        "+anchor)
 edit('assets/scripts/DemoGame.ts',game)
 edit('tools/monster-actions-preview.cjs',lambda s:s.replace('const monsters=[...specs,',"const monsters=[...specs,{id:'fireDragonGod',label:'火龙神',dir:'fire-dragon-god',base:'FireDragonGod'},"))
 edit('tools/verify-resources.py',lambda s:s.replace('owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nfire_active=R/'art-source/monsters/fire-dragon-god-active.json'\nif fire_active.exists():\n for item in read(R/read(fire_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])"))
 reg={'revision':V,'receipts':receipts,'source':str(S),'body':[995,1119],'trainerHeight':320,'parts':6,'flameFrames':4,'bones':9,'slots':9,'conversion':'Original Canvas geometry sampled at40fps into Spine3.8 unweighted deform meshes; eight hierarchical anatomical markers, not native M bones. Original source RGBA retained.','map':'scorchingCanyon','spawns':[spawn],'attackPlayback':2,'death':'2s authored pose, hold until2.3s then fade to3s','economy':'Current scorchingCanyon normal reward/respawn plan; no boss economy binding added. Common combat HP150/attack8/speed1.55/400ms contact.','newImageGeneration':0,'paidApiCalls':0}
 write(A/'registration.json',reg);write(R/'art-source/monsters/fire-dragon-god-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 p=R/'art-source/maps/scorching-canyon-active.json';active=read(p);active.update(mode='field',rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(p,active)
 # Preserve previous multi-map checks while making the newly approved fire roster authoritative.
 edit('tools/dragon-plague-rosters.py',lambda s:s.replace("assert {k:v for k,v in new.items() if k.endswith('Spawns') and v}==reg['placements'][name]","expected_placements=reg['placements'][name]\n  fire_active=R/'art-source/monsters/fire-dragon-god-active.json'\n  if name=='scorching-canyon' and fire_active.exists():\n   fire_reg=read(R/read(fire_active)['source']);expected_placements={'fireDragonGodSpawns':fire_reg['spawns']}\n  assert {k:v for k,v in new.items() if k.endswith('Spawns') and v}==expected_placements").replace("assert not (A/'registration.json').exists(),'Installation is one-time; use verify for current state'","assert not (R/'art-source/monsters/fire-dragon-god-active.json').exists(),'Newer fire dragon roster installed; obsolete installation refused'\n assert not (A/'registration.json').exists(),'Installation is one-time; use verify for current state'"))
 edit('tools/dragon-plague-rosters-test.cjs',lambda s:s.replace('scorchingCanyon:[],',"scorchingCanyon:['fireDragonGod'],"))
 guard="\n# The latest fire map roster is authoritative.\nif __name__=='__main__':\n from pathlib import Path as _Path\n import subprocess as _sp,sys as _sys\n if (_Path(__file__).resolve().parents[1]/'art-source/monsters/fire-dragon-god-active.json').exists():\n  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'\n  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sp.call([_sys.executable,'-X','utf8',str(_Path(__file__).with_name('fire-dragon-god.py')),_cmd]))\n  raise SystemExit('Newer fire dragon roster installed; obsolete empty map mutation refused')\n"
 edit('tools/scorching-canyon.py',lambda s:guard+s)
 print('Installed fireDragonGod at',spawn)
def verify():
 reg=read(A/'registration.json')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 for rel,h in read(A/'source-sha256.json').items():assert sha(A/'approved-source'/rel)==h
 atlas=Image.open(A/'masters/FireDragonGod.png').convert('RGBA')
 for n,(x,y,w,h) in read(A/'atlas-regions.json').items():assert atlas.crop((x,y,x+w,y+h)).tobytes()==Image.open(A/'approved-source/parts'/(n+'.png')).convert('RGBA').tobytes()
 before=read(P/'before/assets/resources/data/maps/scorching-canyon.json');after=read(R/'assets/resources/data/maps/scorching-canyon.json');assert after.pop('fireDragonGodSpawns')==reg['spawns'];assert not after['safeZone'];after['safeZone']=before['safeZone'];assert after==before
 baseline=read(P/'Project-before-assets.json');keep=[k for k in baseline if k.startswith('assets/resources/maps/') or k.startswith('assets/resources/data/maps/') and k!='assets/resources/data/maps/scorching-canyon.json' or k=='assets/resources/data/economy-config.json']
 concurrent_maps=[];external_changes=[];nine=R/'art-source/monsters/nine-map-rosters-active.json';nr=read(R/read(nine)['source']) if nine.exists() else None
 for k in keep:
  if sha(R/k)==baseline[k]:continue
  slug=Path(k).stem
  external_changes.append({'path':k,'before':baseline[k],'current':sha(R/k)})
  if k=='assets/resources/data/economy-config.json':continue
  assert nr and k.startswith('assets/resources/data/maps/') and slug in nr['placements'],k
  prior=read(R/'reports'/nr['revision']/'before'/k);now=read(R/k)
  assert hashlib.sha256((R/'reports'/nr['revision']/'before'/k).read_bytes()).hexdigest()==baseline[k],k
  strip=lambda v:{a:b for a,b in v.items() if not a.endswith('Spawns') and a!='safeZone'}
  assert strip(prior)==strip(now),k
  concurrent_maps.append(slug)
 old=read(P/'before/assets/resources/data/map-catalog.json');new=read(R/'assets/resources/data/map-catalog.json')
 for e in new['maps']:
  prior=next(x for x in old['maps'] if x['id']==e['id'])
  if e['id']=='scorchingCanyon':assert e['mode']=='field';e.update(mode=prior['mode'],description=prior['description'])
  elif e['resource'].split('/')[-1] in concurrent_maps:e.update(mode=prior['mode'],description=prior['description'])
 assert new==old
 seen={}
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
 write(P/'import-validation.json',{'passed':True,'rgbaParts':10,'mapGeometryPreserved':True,'mapAndEconomyFilesChecked':len(keep),'concurrentMapGeometryPreserved':concurrent_maps,'externalChangesRecordedNotAuthoredHere':external_changes,'uniqueUUIDs':len(seen),'newImageGeneration':0});print('PASS exact RGBA, preserved fire map geometry, external changes recorded, unique UUIDs')
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()};entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in DATA]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in list(nested(read(f))),p
  else:assert sha(f)==sha(p),p
 maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];verified=[]
 for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
  text=(R/'assets/scripts'/name).read_text(encoding='utf8');found=False
  for m in maps:
   for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
    if src.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==text,name;found=True
  assert found,name;verified.append(name)
 write(P/'compiled-validation.json',{'passed':True,'resources':len(entries),'completeCompiledSources':verified});print('PASS compiled resources and exact full source mappings')
def scope():
 result={}
 for n,r in [('Project',R),('Demo',R.parent/'Demo')]:
  old=read(P/(n+'-before-assets.json'));new=inventory(r);changed=[k for k in old if k in new and old[k]!=new[k]];added=sorted(new.keys()-old.keys());result[n]={'ownChanged':[k for k in changed if n=='Project' and k in OWN],'ownAdded':[k for k in added if n=='Project' and k.startswith('assets/resources/spine/fire-dragon-god')],'otherChangedPreserved':[k for k in changed if n!='Project' or k not in OWN],'otherAddedPreserved':[k for k in added if n!='Project' or not k.startswith('assets/resources/spine/fire-dragon-god')],'removed':sorted(old.keys()-new.keys()),'preserved':sum(new.get(k)==v for k,v in old.items())}
 write(P/'scope-validation.json',result);print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in d.items()} for n,d in result.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

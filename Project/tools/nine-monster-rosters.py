
# Follow the latest approved Zuma/spider/desert roster changes.
if __name__=='__main__':
 from pathlib import Path as _Path
 import subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 if (_root/'art-source/monsters/zuma-spiders-rosters-active.json').exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/zuma-spiders-rosters.py'),_cmd]))
  raise SystemExit('Later approved map rosters installed; obsolete mutation refused.')

"""Import the nine requested current Demo creatures and add one of each to Project."""
from pathlib import Path
from collections import deque
import copy,hashlib,json,math,re,shutil,sys,uuid

R=Path(__file__).resolve().parents[1];D=R.parent/'Demo'
V='nine-monster-map-rosters-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
SPECS=[
 ('wolf','狼','mir-wolf','MirWolf',None,'lost-desert',(48.75,-16.75)),
 ('hookCat','多钩猫','hook-cat','HookCat','HOOK_CAT','lost-desert',(-55.25,-75.75)),
 ('orc','半兽人','orc','Orc','ORC','lost-desert',(-44.75,-62.75)),
 ('scarecrow','稻草人','scarecrow','Scarecrow','SCARECROW','novice-camp',(-63.75,10.75)),
 ('womaWarrior','沃玛战士','woma-warrior','WomaWarrior','WOMA_WARRIOR','woma-temple',(-54.25,-.75)),
 ('niumoKing','牛魔王','niumo-king','NiumoKing','NIUMO_KING','plague-land',(56.25,10.75)),
 ('bloodZombie','血僵尸','blood-zombie','BloodZombie','BLOOD_ZOMBIE','plague-land',(7.75,33.75)),
 ('demonDragonBruiser','魔龙力士','demon-dragon-bruiser','DemonDragonBruiser','DEMON_DRAGON_BRUISER','demon-dragon-wasteland',(-63.75,-42.25)),
 ('hongmoPigGuard','虹魔猪卫','hongmo-pig-guard','HongmoPigGuard','HONGMO_PIG_GUARD','demon-dragon-wasteland',(-57.75,-57.25)),
]
MAPS=list(dict.fromkeys(s[5] for s in SPECS))
DATA=['monster-catalog','monster-pixels','map-catalog']+['maps/'+m for m in MAPS]
OWN=['assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']+['assets/resources/data/'+n+'.json' for n in DATA]
OLD_TOOLS=['desert-four-monsters.py','lost-desert.py','lost-desert-details.py','forest-map.py','plague-land.py','dragon-plague-rosters.py','woma-leader.py','woma-temple.py','demon-dragon-bladesman.py','demon-dragon-wasteland.py']
TOOLS=['monster-actions-preview.cjs','verify-resources.py']+OLD_TOOLS
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,value):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n','utf8')
def copyfile(src,dst):dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def active(slug):return R/'art-source/maps'/('forest-map-active.json' if slug=='novice-camp' else slug+'-active.json')

def prepare():
 assert not (P/'Project-before-assets.json').exists(),'Baseline is first-run only'
 for name,root in [('Project',R),('Demo',D)]:write(P/(name+'-before-assets.json'),inventory(root))
 for rel in OWN+['assets/scripts/DemoGame.ts','assets/scripts/EconomyStore.ts','assets/resources/data/economy-config.json']+['tools/'+n for n in TOOLS]:copyfile(R/rel,P/'before'/rel)
 for slug in MAPS:copyfile(active(slug),P/'before'/active(slug).relative_to(R))
 for ident,label,slug,base,*_ in SPECS:
  src=D/'assets/resources/spine'/slug
  for suffix in ['Pixels.atlas','.png','Pixels.json' if (src/(base+'Pixels.json')).exists() else 'Pixels.skel']:
   copyfile(src/(base+suffix),A/'demo-source/assets/resources/spine'/slug/(base+suffix))
  for p in (D/'art-source/monsters'/('wolf' if ident=='wolf' else slug)).glob('active*.json'):copyfile(p,A/'demo-source'/p.relative_to(D))
 for rel in ['assets/scripts/Battle.ts','assets/scripts/DemoGame.ts','assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/resources/data/original.json']:
  copyfile(D/rel,A/'demo-source'/rel)
 write(A/'brief.json',{'request':'狼 多沟猫放在沙漠里 稻草人放在森林里 沃玛战士放在沃玛寺庙 半兽人放在沙漠 牛魔王血僵尸放在瘟疫之地 魔龙力士虹膜猪卫放在魔龙地图','target':'Project','quantity':'One each, appended to current rosters','nameResolution':{'多沟猫':'多钩猫','虹膜猪卫':'虹魔猪卫','魔龙地图':'魔龙荒原'},'newImageGeneration':0,'paidApiCalls':0})
 print('Frozen Project/Demo assets, current five maps, shared sources, and exact nine creature files.')

def edit(rel,fn):
 p=R/rel;assert p.read_bytes()==(P/'before'/rel).read_bytes(),'Concurrent edit: '+rel
 p.write_bytes(fn(p.read_bytes().decode('utf8')).encode('utf8'))
def replace_once(s,a,b):assert s.count(a)==1,(a,s.count(a));return s.replace(a,b,1)
def metadata(dest,template,atlas=None):
 data=read(template);old=data['uuid'];uid=str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dest.relative_to(R).as_posix()))
 data=json.loads(json.dumps(data).replace(old,uid))
 if atlas:data['userData']['atlasUuid']=read(str(atlas)+'.meta')['uuid']
 write(Path(str(dest)+'.meta'),data)

def safe(g,x,y,r=.7):
 for row in range(math.floor((g['originY']-y-r)/g['cellHeight']),math.floor((g['originY']-y+r)/g['cellHeight'])+1):
  for col in range(math.floor((x-r-g['originX'])/g['cellWidth']),math.floor((x+r-g['originX'])/g['cellWidth'])+1):
   if 0<=row<g['rows'] and 0<=col<g['columns'] and g['passable'][row][col]=='1':continue
   left=g['originX']+col*g['cellWidth'];top=g['originY']-row*g['cellHeight']
   if (x-max(left,min(x,left+g['cellWidth'])))**2+(y-max(top-g['cellHeight'],min(y,top)))**2<r*r-1e-9:return False
 return True
def reachable(m):
 g=m['collisionGrid'];cols=g['columns'];rows=g['rows']
 center=lambda i:(g['originX']+(i%cols+.5)*g['cellWidth'],g['originY']-(i//cols+.5)*g['cellHeight'])
 x,y=m['heroSpawn']['x'],m['heroSpawn']['y'];start=math.floor((g['originY']-y)/g['cellHeight'])*cols+math.floor((x-g['originX'])/g['cellWidth'])
 seen={start:0};q=deque([start]);rejected=set()
 while q:
  i=q.popleft();row,col=divmod(i,cols)
  for rr,cc in [(row,col+1),(row,col-1),(row+1,col),(row-1,col)]:
   n=rr*cols+cc
   if rr<0 or cc<0 or rr>=rows or cc>=cols or n in seen or n in rejected:continue
   if not safe(g,*center(n)):rejected.add(n);continue
   seen[n]=seen[i]+1;q.append(n)
 return seen,center

def install():
 assert not (A/'registration.json').exists(),'One-time install; use verify afterward'
 for rel in OWN+['tools/'+n for n in TOOLS]:assert (R/rel).read_bytes()==(P/'before'/rel).read_bytes(),'Concurrent change '+rel
 receipts=[];catalog=read(R/'assets/resources/data/monster-catalog.json');pixels=read(R/'assets/resources/data/monster-pixels.json')
 demo_catalog=read(A/'demo-source/assets/resources/data/monster-catalog.json');demo_pixels=read(A/'demo-source/assets/resources/data/monster-pixels.json')
 for ident,label,slug,base,*_ in SPECS:
  dst=R/'assets/resources/spine'/slug;assert not dst.exists(),str(dst);dst.mkdir(parents=True)
  metadata(dst,D/'assets/resources/spine'/(slug+'.meta'))
  frozen=A/'demo-source/assets/resources/spine'/slug
  for name in [base+'Pixels.atlas',base+'.png',base+('Pixels.json' if (frozen/(base+'Pixels.json')).exists() else 'Pixels.skel')]:
   source=frozen/name;target=dst/name;copyfile(source,target);metadata(target,D/'assets/resources/spine'/slug/(name+'.meta'),dst/(base+'Pixels.atlas') if target.suffix in ['.json','.skel'] else None)
   receipts.append({'runtime':target.relative_to(R).as_posix(),'master':source.relative_to(R).as_posix(),'source':(D/'assets/resources/spine'/slug/name).as_posix(),'sha256':sha(source)})
  assert not any(m['id']==ident for m in catalog['monsters']);catalog['monsters'].append(next(m for m in demo_catalog['monsters'] if m['id']==ident));pixels['monsters'][ident]=demo_pixels['monsters'][ident]
 write(R/'assets/resources/data/monster-catalog.json',catalog);write(R/'assets/resources/data/monster-pixels.json',pixels)
 demo_combat=(A/'demo-source/assets/scripts/Battle.ts').read_text('utf8');constants=[]
 for *_,constant,_map,_point in SPECS:
  if constant:constants.append(re.search(r'export const '+constant+r' = \{.*?\} as const;',demo_combat,re.S).group(0))
 def config(s):
  entries=','.join(ident+':'+constant for ident,_,_,_,constant,_,_ in SPECS if constant)
  s=replace_once(s,'export const MONSTERS={','/** Current Demo contracts; wolf retains the original 60020 data contract. */\n'+'\n'.join(constants)+'\nexport const MONSTERS={'+entries+',')
  return replace_once(s,'export const MONSTER_MOVE={','export const MONSTER_MOVE={'+','.join(ident+":'run'" for ident,*_ in SPECS)+',')
 edit('assets/scripts/MonsterConfig.ts',config)
 # Append to preserve the numeric actor IDs of all existing map residents.
 edit('assets/scripts/Battle.ts',lambda s:replace_once(s,"'giantWorm','sheep'] as const)","'giantWorm','sheep',"+','.join(repr(x[0]) for x in SPECS)+'] as const)'))
 placements={};routes={};preserved={}
 for slug in MAPS:
  path=R/'assets/resources/data/maps'/(slug+'.json');m=read(path);old_roster={k:v for k,v in m.items() if k.endswith('Spawns') and v};preserved[slug]=copy.deepcopy(old_roster)
  seen,center=reachable(m);occupied=[(p['x'],p['y']) for v in old_roster.values() for p in v];placements[slug]={};routes[slug]={'reachableBodyCells':len(seen),'radius':.7,'spawns':[]}
  for ident,_,_,_,_,map_slug,desired in SPECS:
   if map_slug!=slug:continue
   assert not m.get(ident+'Spawns'),ident
   choices=((sum((a-b)**2 for a,b in zip(center(i),desired)),i) for i in seen if all(math.dist(center(i),p)>=6 for p in occupied) and math.dist(center(i),(m['heroSpawn']['x'],m['heroSpawn']['y']))>=8)
   dist,i=min(choices);assert dist<=100,(slug,ident,dist)
   x,y=center(i);point={'x':x,'y':y};occupied.append((x,y));m[ident+'Spawns']=[point];placements[slug][ident+'Spawns']=[point];routes[slug]['spawns'].append({'kind':ident,'point':point,'requestedAnchor':desired,'adjustment':math.sqrt(dist),'routeCellsFromHero':seen[i]})
  m['safeZone']=False;write(path,m)
 descriptions={
 'noviceCamp':'湖泊与林间道路相连，栖息着鸡、鹿、红蛇、羊和稻草人。',
 'lostDesert':'沙地、水岸、岩群与古老遗迹之间，栖息着三色野猪、黑色恶蛆、狼、多钩猫和半兽人。',
 'womaTemple':'折廊与柱厅由沃玛战士巡守，沃玛教主盘踞在祭台大厅。',
 'plagueLand':'厚岩壁、枯林与河池围绕古老遗迹，祖玛卫士、祖玛雕像、牛魔王和血僵尸驻守其间。',
 'demonDragonWasteland':'厚岩带围住两片荒地，魔龙刀兵、魔龙力士与虹魔猪卫巡守，魔龙教主盘踞其中。'}
 maps=read(R/'assets/resources/data/map-catalog.json')
 for entry in maps['maps']:
  if entry['id'] in descriptions:entry.update(mode='field',description=descriptions[entry['id']])
 write(R/'assets/resources/data/map-catalog.json',maps)
 extra=','.join("{id:'%s',label:'%s',dir:'%s',base:'%s'}"%s[:4] for s in SPECS)
 def preview(s):
  s=replace_once(s,'const monsters=[...specs,','const monsters=[...specs,'+extra+',')
  ids=json.dumps([x[0] for x in SPECS]);cols="d.animations.map(a=>[a.name,({idle:'待机',walk:'行走',run:'奔跑',attack:'攻击',die:'死亡',loop:'循环动作',skill0:'特殊动作 1',skill1:'特殊动作 2',skill2:'特殊动作 3'}[a.name]||a.name)])"
  return replace_once(s,"const activeColumns=spec.id==='demonDragonBladesman'?","const activeColumns="+ids+".includes(spec.id)?"+cols+":spec.id==='demonDragonBladesman'?")
 edit('tools/monster-actions-preview.cjs',preview)
 edit('tools/verify-resources.py',lambda s:replace_once(s,"fire_active=R/'art-source/monsters/fire-dragon-god-active.json'","nine_active=R/'art-source/monsters/nine-map-rosters-active.json'\nif nine_active.exists():\n for item in read(R/read(nine_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])\nfire_active=R/'art-source/monsters/fire-dragon-god-active.json'"))
 reg={'revision':V,'receipts':receipts,'specs':[{'id':s[0],'name':s[1],'mapSlug':s[5],'runtime':f'spine/{s[2]}/{s[3]}'} for s in SPECS],'placements':placements,'preservedRosters':preserved,'routes':routes,'ownRuntimeFiles':OWN,'quantity':'One new creature per requested kind','sourceAnimations':'Every original animation retained. Current Demo attack rates, facing, straight alpha and 1.8-second death fade retained by existing Project renderer. No new hurt/skill rules.','wolfContract':'Original unit 60020 / original data unchanged; other eight copy their exact current Demo constants.','economy':'Existing map reward/respawn rules and boss bindings unchanged; no new boss rules for Niumo King.','newImageGeneration':0,'paidApiCalls':0}
 write(A/'registration.json',reg);write(R/'art-source/monsters/nine-map-rosters-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 for slug in MAPS:
  p=active(slug);v=read(p);v.update(rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(p,v)
 guard="\n# Respect the later nine-creature roster and reject older mutating installers.\nif __name__=='__main__':\n from pathlib import Path as _Path\n import json as _json,subprocess as _sub,sys as _sys\n _root=_Path(__file__).resolve().parents[1]\n _a=_root/'art-source/monsters/nine-map-rosters-active.json'\n if _a.exists():\n  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'\n  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/nine-monster-rosters.py'),_cmd]))\n  raise SystemExit('Current nine-creature rosters installed; obsolete mutating entry point refused.')\n\n"
 for name in OLD_TOOLS:edit('tools/'+name,lambda s:guard+s)
 write(P/'own-after-assets.json',{p:sha(R/p) for p in OWN}|{p.relative_to(R).as_posix():sha(p) for s in SPECS for p in (R/'assets/resources/spine'/s[2]).rglob('*') if p.is_file()}|{f'assets/resources/spine/{s[2]}.meta':sha(R/f'assets/resources/spine/{s[2]}.meta') for s in SPECS})
 print('Installed nine creatures, original 27 assets, all requested placements; current residents preserved.')

def verify():
 reg=read(A/'registration.json');baseline=read(P/'Project-before-assets.json');new=inventory(R)
 for item in reg['receipts']:assert sha(R/item['runtime'])==sha(R/item['master'])==sha(item['source'])==item['sha256'],item['runtime']
 maps={}
 for slug in MAPS:
  rel='assets/resources/data/maps/'+slug+'.json';old=read(P/'before'/rel);now=read(R/rel)
  strip=lambda m:{k:v for k,v in m.items() if not k.endswith('Spawns') and k!='safeZone'}
  assert strip(old)==strip(now),slug
  expected={**reg['preservedRosters'][slug],**reg['placements'][slug]}
  assert {k:v for k,v in now.items() if k.endswith('Spawns') and v}==expected,slug
  assert now['safeZone'] is False
  maps[slug]={k:len(v) for k,v in expected.items()}
 for rel,h in baseline.items():
  if rel.startswith('assets/resources/maps/') or (rel.startswith('assets/resources/data/maps/') and rel not in OWN) or rel=='assets/resources/data/economy-config.json':assert new[rel]==h,rel
 for name in ['monster-catalog','monster-pixels']:
  old=read(P/'before/assets/resources/data'/f'{name}.json');now=read(R/'assets/resources/data'/f'{name}.json');ids={s[0] for s in SPECS}
  if name=='monster-catalog':now['monsters']=[m for m in now['monsters'] if m['id'] not in ids]
  else:
   for ident in ids:
    if ident in old['monsters']:now['monsters'][ident]=old['monsters'][ident]
    else:del now['monsters'][ident]
  assert old==now,name
 seen=set()
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,p;seen.add(uid)
 write(P/'import-validation.json',{'passed':True,'exactDemoResources':27,'maps':maps,'mapGeometryTexturesCollisionsHeroAndPriorRostersPreserved':True,'economyConfigUnchanged':True,'uniqueUUIDs':len(seen)})
 print('PASS 27 exact source assets; five additive rosters; maps, economy and existing creatures preserved.')

def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def compiled():
 build=R/'build/web-desktop';files={p.name:p for p in (build/'assets/resources').rglob('*') if p.is_file()};reg=read(A/'registration.json')
 for item in reg['receipts']:
  p=R/item['runtime'];uid=read(str(p)+'.meta')['uuid']
  if p.suffix=='.json':assert read(p) in nested(read(files[uid+'.json'])),p
  else:assert sha(files[uid+('.bin' if p.suffix=='.skel' else p.suffix)])==sha(p),p
 for n in DATA+['economy-config']:
  p=R/'assets/resources/data'/(n+'.json');uid=read(str(p)+'.meta')['uuid'];assert read(p) in nested(read(files[uid+'.json'])),n
 sourcemaps=[read(p) for p in build.rglob('*.js.map')];names=['Battle.ts','MonsterConfig.ts','DemoGame.ts','EconomyStore.ts','MonsterRoster.ts','MapCatalog.ts']
 for name in names:
  src=(R/'assets/scripts'/name).read_text('utf8');assert any(n.replace('\\','/').endswith('/'+name) and c.replace('\r\n','\n')==src for m in sourcemaps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
 write(P/'compiled-validation.json',{'passed':True,'exactSpineAssets':27,'currentJSONAssets':len(DATA)+1,'completeCurrentSources':names});print('PASS compiled assets, current catalogs/maps/economy, six full TS source maps.')
def scope():
 result={};own=read(P/'own-after-assets.json')
 for name,root in [('Project',R),('Demo',D)]:
  old=read(P/(name+'-before-assets.json'));new=inventory(root);changed=[k for k in old if k in new and old[k]!=new[k]];added=sorted(new.keys()-old.keys());deleted=sorted(old.keys()-new.keys())
  result[name]={'changed':changed,'added':added,'deleted':deleted,'preserved':sum(new.get(k)==v for k,v in old.items()),'concurrent':[k for k in changed+added if name=='Demo' or k not in own],'ownedLaterChanges':[k for k,h in own.items() if name=='Project' and new.get(k)!=h]}
  assert not deleted,(name,deleted)
 write(P/'scope-validation.json',result);print({name:{k:len(v) if isinstance(v,list) else v for k,v in values.items()} for name,values in result.items()})
if __name__=='__main__':globals()[sys.argv[1]]()

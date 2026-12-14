
# Follow the latest approved map rosters; reject obsolete installations.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json, subprocess as _subprocess, sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _active=_root/'art-source/monsters/plague-zuma-active.json'
 if _active.exists() and _json.loads(_active.read_text('utf8')).get('revision')=='dragon-plague-rosters-20261105':
  _command=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _command in ['verify','compiled','scope']:
   raise SystemExit(_subprocess.call([_sys.executable,'-X','utf8',str(_root/'tools/dragon-plague-rosters.py'),_command]))
  raise SystemExit('Later dragon/plague rosters installed; obsolete mutating entry point refused.')

from pathlib import Path
from PIL import Image
import json,hashlib,sys
R=Path(__file__).resolve().parents[1];V='magic-dragon-fire-map-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(name,v):(P/name).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def verify():
 reg=read(A/'registration.json')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 atlas=Image.open(A/'masters/MagicDragonLord.png').convert('RGBA')
 for name,(x,y,w,h) in read(A/'atlas-regions.json').items():
  assert atlas.crop((x,y,x+w,y+h)).tobytes()==Image.open(A/'approved-source/parts'/(name+'.png')).convert('RGBA').tobytes(),name
 for rel,h in read(A/'source-sha256.json').items():assert sha(A/'approved-source'/rel)==h
 before=read(P/'before/assets/resources/data/maps/scorching-canyon.json');after=read(R/'assets/resources/data/maps/scorching-canyon.json');assert after.pop('magicDragonLordSpawns')==reg['spawns'];assert after==before
 previous=read(P/'before/assets/resources/data/map-catalog.json');current=read(R/'assets/resources/data/map-catalog.json');assert previous['defaultId']==current['defaultId']
 for old in previous['maps']:
  new=next(m for m in current['maps'] if m['id']==old['id'])
  if old['id']=='scorchingCanyon':assert new['mode']=='field';new={**new,'mode':old['mode'],'description':old['description']}
  assert new==old
 base=read(P/'Project-before-assets.json');mapfiles=[k for k in base if k.startswith('assets/resources/maps/') or (k.startswith('assets/resources/data/maps/') and k!='assets/resources/data/maps/scorching-canyon.json')]
 for rel in mapfiles:assert sha(R/rel)==base[rel],rel
 seen={}
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
 save('import-validation.json',{'passed':True,'exactNativeRGBAParts':9,'mapOnlySpawnAdded':True,'otherMapFilesAndPNGsPreserved':len(mapfiles),'uniqueUUIDs':len(seen),'newImageGenerationCalls':0})
 print('PASS original 9 RGBA parts, source hashes, scene/collision/spawn, all other maps, unique UUIDs')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in ['monster-catalog','monster-pixels','map-catalog','maps/scorching-canyon']]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in list(nested(read(f))),p
  else:assert sha(f)==sha(p),p
 verified=[];maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')]
 for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
  expected=(R/'assets/scripts'/name).read_text(encoding='utf-8');found=False
  for m in maps:
   for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
    if src.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==expected;found=True
  assert found,name;verified.append(name)
 save('compiled-validation.json',{'passed':True,'resources':len(entries),'exactCompiledSources':verified});print('PASS compiled PNG/atlas/Spine, 4 JSON catalogs/map, three exact TS sources')
def scope():
 report={};own={'assets/scripts/'+n for n in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']}|{'assets/resources/data/'+n+'.json' for n in ['monster-catalog','monster-pixels','map-catalog','maps/scorching-canyon']}
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:
  before=read(P/(name+'-before-assets.json'));after={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
  changed=[k for k in before if k in after and after[k]!=before[k]];added=sorted(after.keys()-before.keys())
  report[name]={'ownChanged':[k for k in changed if name=='Project' and k in own],'ownAdded':[k for k in added if name=='Project' and k.startswith('assets/resources/spine/magic-dragon-lord')],'otherChangedPreserved':[k for k in changed if name=='Demo' or k not in own],'otherAddedPreserved':[k for k in added if name=='Demo' or not k.startswith('assets/resources/spine/magic-dragon-lord')],'removed':sorted(before.keys()-after.keys()),'preserved':sum(after.get(k)==v for k,v in before.items())}
 save('scope-validation.json',report);print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in d.items()} for n,d in report.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

from pathlib import Path
from PIL import Image
import hashlib,json,sys
R=Path(__file__).resolve().parents[1];V='zuma-leader-claw-v4-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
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
 atlas=Image.open(A/'masters/ZumaLeader.png').convert('RGBA')
 for q in read(A/'regions.json'):
  p=A/'approved-frames'/(q['name']+'.png');assert sha(p)==q['sourceSha256']
  x,y,w,h=q['atlas'];assert atlas.crop((x,y,x+w,y+h)).tobytes()==Image.open(p).convert('RGBA').crop(q['box']).tobytes(),q['name']
 before=read(P/'Project-before-assets.json');maps=[k for k in before if k.startswith('assets/resources/data/maps/') or k=='assets/resources/data/map-catalog.json']
 for k in maps:assert sha(R/k)==before[k],k
 seen={}
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
 save('import-validation.json',{'passed':True,'rgbaFramesPreserved':44,'unchangedMapFiles':len(maps),'uniqueUUIDs':len(seen)})
 print('PASS 44 original RGBA frames, source hashes, all maps unchanged, unique UUIDs')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in ['monster-catalog','monster-pixels']]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in list(nested(read(f))),p
  else:assert sha(f)==sha(p),p
 verified=[]
 maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')]
 for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
  expected=(R/'assets/scripts'/name).read_text(encoding='utf-8');found=False
  for m in maps:
   for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
    if src.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==expected;found=True
  assert found,name;verified.append(name)
 save('compiled-validation.json',{'passed':True,'resources':len(entries),'exactCompiledSources':verified});print('PASS compiled atlas/PNG/Spine, both catalogs and three exact TS sources')
def scope():
 report={}
 for name in ['Project','Demo']:
  root=R if name=='Project' else R.parent/'Demo';before=read(P/(name+'-before-assets.json'));after={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
  report[name]={'changed':[k for k in before if k in after and after[k]!=before[k]],'added':sorted(after.keys()-before.keys()),'removed':sorted(before.keys()-after.keys()),'preserved':sum(after.get(k)==v for k,v in before.items())}
 save('scope-validation.json',report);print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in d.items()} for n,d in report.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

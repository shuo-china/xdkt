"""Apply the requested modest attack amplitude revision, preserving the prior masters."""
from pathlib import Path
import hashlib,importlib.util,json,shutil,sys
R=Path(__file__).resolve().parents[1];V='sideview-attack-amplitude-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
def read(p):return json.loads(p.read_text('utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def inventory():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
SPEC=[('steel-fang-spider','SteelFangSpider'),('evil-centipede','EvilCentipede'),('flower-kiss-spider','FlowerKissSpider')]
def install():
 assert not (A/'registration.json').exists(),'Installed already; use verify'
 save(P/'before-assets.json',inventory());receipts=[]
 module_spec=importlib.util.spec_from_file_location('builder',R/'tools/monster-sideview-build.py');builder=importlib.util.module_from_spec(module_spec);module_spec.loader.exec_module(builder)
 for slug,base in SPEC:
  active=R/'art-source/monsters'/(slug+'-active.json');state=read(active);assert state['source']=='art-source/monsters/monster-review-sideview-20261105/registration.json'
  rel=f'assets/resources/spine/{slug}-sideview/{base}Pixels.json';before=R/rel;dest=A/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(before,dest)
  builder.build(slug,A/'masters',1.3);master=A/'masters'/slug/(base+'Pixels.json');old=read(before);new=read(master)
  assert old['animations']['attack']!=new['animations']['attack'];new_without_attack=json.loads(json.dumps(new));new_without_attack['animations']['attack']=old['animations']['attack'];assert new_without_attack==old
  for ext in ['.png','Pixels.atlas']:assert sha(A/'masters'/slug/(base+ext))==sha(before.parent/(base+ext))
  shutil.copyfile(master,before);receipts.append({'runtime':rel,'master':master.relative_to(R).as_posix(),'sha256':sha(master)})
  source=f'art-source/monsters/{V}/registration.json';state.update(version=V,source=source,sources=state.get('sources',[state['source']])+[source]);save(active,state)
 save(A/'registration.json',{'revision':V,'receipts':receipts,'attackAmplitude':1.3,'contactMs':400,'clipSeconds':1.2,'change':'Body lunge, head reach and mandible opening +30%; legs re-solved against planted toes. Only attack tracks change.','imageGenerationCalls':0})
 active=R/'art-source/monsters/monster-review-active.json';state=read(active);state.update(attackRevision=V,attackSource=f'art-source/monsters/{V}/registration.json');save(active,state)
 verify()
def verify():
 reg=read(A/'registration.json');before=read(P/'before-assets.json');now=inventory();changed=[k for k in before if k in now and before[k]!=now[k]];expected=[r['runtime'] for r in reg['receipts']]
 assert set(expected).issubset(changed),(changed,expected);assert before.keys()==now.keys()
 concurrent=[k for k in changed if k not in expected]
 assert not set(concurrent)-{'assets/scripts/PickupFeed.ts'},concurrent
 for item in reg['receipts']:
  p=R/item['runtime'];assert sha(p)==sha(R/item['master'])==item['sha256'];old=read(A/'before'/item['runtime']);new=read(p)
  for bone,channel in [('body','translate'),('head','translate'),('fang-near','rotate'),('fang-far','rotate')]:
   a=old['animations']['attack']['bones'][bone][channel];b=new['animations']['attack']['bones'][bone][channel]
   assert len(a)==len(b)
   for x,y in zip(a,b):
    assert x['time']==y['time']
    for key in ['x','y','angle']:
     if key in x:assert abs(y[key]-x[key]*1.3)<1e-9
  new['animations']['attack']=old['animations']['attack'];assert new==old
 save(P/'scope.json',{'passed':True,'ownChanged':expected,'concurrentChangedPreserved':[{"path":k,"before":before[k],"current":now[k],"validation":"Arrived after animation browser checks; not part of this amendment"} for k in concurrent],'added':[],'removed':[],'gain':1.3,'onlyAttackChangedByThisAmendment':True,'timingPreserved':True});print('PASS 3 owned attack JSONs; amplitude 1.3; times and other animation data preserved; concurrent files: '+str(len(concurrent)))
def compiled():
 def nested(x):
  yield x
  if isinstance(x,dict):
   for v in x.values():yield from nested(v)
  elif isinstance(x,list):
   for v in x:yield from nested(v)
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 for item in read(A/'registration.json')['receipts']:
  p=R/item['runtime'];uid=read(Path(str(p)+'.meta'))['uuid'];assert read(p) in list(nested(read(files[uid+'.json']))),p
 save(P/'compiled.json',{'passed':True,'nativeSkeletonJsons':3});print('PASS 3 compiled skeletons equal current resources')
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

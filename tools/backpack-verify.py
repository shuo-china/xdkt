import hashlib,json,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
REPORT=ROOT/'reports/backpack-panel-20261105'
SOURCE=ROOT/'art-source/ui/backpack-panel-20261105'
CHANGED=['assets/scripts/'+n+'.ts' for n in ['BottomNavigation','ProjectUIState','PopupManager','DemoGame']]
NEW=['assets/scripts/InventoryStore.ts','assets/scripts/BackpackPanel.ts','assets/resources/data/inventory-catalog.json','assets/resources/art/backpack-navigation-20261105.png']
NEW=NEW+[p+'.meta' for p in NEW]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

before=json.loads((REPORT/'baseline.json').read_text())
after={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
scope={'baseline':len(before),'current':len(after),'changed':[p for p in before if p in after and before[p]!=after[p]],'added':[p for p in after if p not in before],'deleted':[p for p in before if p not in after]}
scope['owned']={'changed':CHANGED,'added':NEW,'deleted':[]}
scope['concurrent']={k:[p for p in scope[k] if p not in CHANGED+NEW] for k in ['changed','added','deleted']}
write(REPORT/'scope.json',scope)
build=ROOT/'build/web-desktop';png=ROOT/'assets/resources/art/backpack-navigation-20261105.png'
assert sha(png)==sha(SOURCE/'navigation-original.png')
png_matches=[p.relative_to(build).as_posix() for p in build.rglob('*.png') if sha(p)==sha(png)]
assert png_matches,'Compiled icon missing'
wanted=CHANGED+[p for p in NEW if p.endswith('.ts')];matches={}
for p in build.rglob('*.js.map'):
 d=json.loads(p.read_text(encoding='utf-8'))
 for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
  if content is None:continue
  for rel in wanted:
   if name.replace('\\','/').endswith('/'+Path(rel).name) and content.replace('\r\n','\n')==(ROOT/rel).read_text(encoding='utf-8'):
    matches[rel]=p.relative_to(build).as_posix()
assert set(matches)==set(wanted),matches
assert json.loads((ROOT/'assets/resources/data/inventory-catalog.json').read_text())['items']==[]
write(REPORT/'compiled.json',{'png':png_matches,'sources':matches,'iconSha256':sha(png)})
for rel in CHANGED+NEW:
 target=SOURCE/'runtime'/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,target)
write(SOURCE/'source.json',{'revision':'backpack-panel-20261105','ownership':'Only actually owned non-equipment items; user explicitly confirmed.','catalogInitiallyEmpty':True,'generation':{'tool':'built-in image_gen','calls':1,'paidApiCalls':0,'prompt':'prompt.txt','original':'navigation-original.png','runtime':png.relative_to(ROOT).as_posix(),'sha256':sha(png)},'runtimeChanged':CHANGED,'runtimeAdded':NEW})
write(ROOT/'art-source/ui/backpack-active.json',{'revision':'backpack-panel-20261105','source':'art-source/ui/backpack-panel-20261105/source.json'})
print(json.dumps({'compiledTs':len(matches),'compiledPng':len(png_matches),'scope':scope},ensure_ascii=False))

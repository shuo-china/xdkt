"""Record/verify the layout-only correction without rewriting approved image assets."""
from pathlib import Path
import json,hashlib,sys
ROOT=Path(__file__).resolve().parents[1];REV='character-panel-layout-fixed-20261104';ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def register():
 active=ROOT/'art-source/ui/character-panel-active.json';assert read(active)['revision'] in [REV,'character-panel-faithful-20261104'],'Protect a later revision'
 files={f'assets/scripts/{n}.ts':sha(ROOT/'assets/scripts'/f'{n}.ts') for n in ['CharacterPanelFaithful','BottomNavigation','PopupManager']}
 if (ART/'source.json').exists():assert read(ART/'source.json')['runtimeSourceSha256']==files,'Refuse to overwrite a later layout edit'
 original=read(ROOT/'art-source/ui/character-panel-faithful-20261104/source.json')
 write(ART/'source.json',{'revision':REV,'assetRevision':'character-panel-faithful-20261104','receipts':original['receipts'],'runtimeSourceSha256':files,'generation':{'builtInCalls':0,'separatelyBilledApiCalls':0},'layout':{'popupWidth':704,'navigationVisualHeight':96,'navigationTouchHeight':104,'policy':'Keep shared navbar geometry and skin; selected first bay changes to its ordinary close icon only. Full-width popup uses uniformly scaled source art and fixed source border strips; short screens scroll the interior instead of shrinking the whole popup.'},'artSource':'art-source/ui/character-panel-faithful-20261104/source.json','limitations':['IAB mouse/wheel verification; simulated touch, physical phone and separate Chrome/Edge sessions not tested this round.']})
 write(active,{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/character-panel-layout.py'})
 verify()
def verify():
 source=read(ART/'source.json')
 for r in source['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r['runtime']
 for rel,h in source['runtimeSourceSha256'].items():assert sha(ROOT/rel)==h,rel
 print('PASS: fixed layout sources registered; approved atlas/manifest unchanged; 0 image generation/API')
def compiled():
 for r in read(ART/'source.json')['receipts']:
  p=ROOT/r['runtime']
  if p.suffix=='.png':
   uid=read(Path(str(p)+'.meta'))['uuid'];files=list((ROOT/'build/web-desktop/assets').rglob(uid+'.png'));assert files and all(sha(f)==r['sha256'] for f in files)
 print('PASS: reused source PNG remains byte-identical in compiled build')
def scope():
 for name in ['Project','Demo']:
  r=ROOT if name=='Project' else ROOT.parent/name;b=read(REPORT/(name.lower()+'-before.json'));a={p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
  d={'baseline':len(b),'unchanged':sum(a.get(k)==v for k,v in b.items()),'changed':[k for k,v in b.items() if k in a and a[k]!=v],'added':[k for k in a if k not in b],'deleted':[k for k in b if k not in a]};write(REPORT/(name.lower()+'-scope.json'),d);print(name,json.dumps({k:len(v) if isinstance(v,list) else v for k,v in d.items()}))
def visual():
 from PIL import Image
 results=[]
 for r in read(REPORT/'browser-validation.json'):
  p=r['character']['paperSample'];xy=(round(p['x']),round(p['y']))
  for suffix in ['character','character-scrolled'] if r['scrolled'] else ['character']:
   path=REPORT/f"iab-{r['width']}x{r['height']}-{suffix}.png";rgb=Image.open(path).convert('RGB').getpixel(xy)
   assert rgb[0]>rgb[1]>rgb[2],f'Paper backing exposes world/background: {path.name} {xy} {rgb}'
   results.append({'image':path.name,'sample':xy,'rgb':rgb,'opaqueParchment':True})
 write(REPORT/'paper-coverage-validation.json',results);print('PASS: opaque warm parchment at every viewport bottom, before/after scroll')
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 active=read(ROOT/'art-source/ui/character-panel-active.json')
 if active.get('appearanceRevision')=='character-detail-public-modal-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the public character design'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-detail-public.py'))['verify' if command=='scope' else command]();sys.exit(0)
 if active.get('appearanceRevision')=='character-detail-first-installed-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the selected first character design'
  import runpy
  target=runpy.run_path(str(ROOT/'tools/character-detail-first.py'))
  target['verify' if command=='scope' else command]();sys.exit(0)
 if active['revision'] in ['character-eight-attributes-20261104','warrior-formulas-trial-20261104']:
  assert command in ['verify','compiled','scope'],'Do not overwrite the eight-attribute revision'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-attributes.py'))[command]()
 else:globals()[command]()

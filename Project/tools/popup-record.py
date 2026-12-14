"""Audit the current runtime delta and original/compiled artwork without changing assets."""
from pathlib import Path
import json,hashlib,shutil
R=Path(__file__).resolve().parents[1];P=R/'reports/backpack-common-popups-20261101'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
before={v['path']:v['sha256'] for v in read(P/'before-sha256.json')}
after={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
changed=[k for k in before if after.get(k)!=before[k]];new=[k for k in after if k not in before]
owned=['assets/scripts/DemoGame.ts','assets/scripts/ProjectDebug.ts','assets/scripts/BottomNavigation.ts']
# A separately authorized chat adjusted only catalog display metadata during integration.
concurrent=[k for k in changed if k not in owned]
assert set(concurrent)<= {'assets/resources/data/backpack-catalog.json'},changed
assert all(k in changed for k in owned)
compiled=[]
mapdata=read(R/'build/web-desktop/assets/main/index.js.map');script_checks={}
normalize=lambda s:s.lstrip('\ufeff').replace('\r\n','\n')
for name in ['DemoGame','ProjectDebug','BottomNavigation','PopupManager','PopupSkin','EquipmentViews','ProjectUIState']:
 contents=[t for f,t in zip(mapdata['sources'],mapdata['sourcesContent']) if f.endswith('/'+name+'.ts')]
 script_checks[name]=len(contents)==1 and normalize(contents[0])==normalize((R/'assets/scripts'/(name+'.ts')).read_text(encoding='utf-8'))
 assert script_checks[name],'Compiled script is stale: '+name
for p in (R/'assets/resources').rglob('*.png'):
 uid=read(Path(str(p)+'.meta'))['uuid'];q=R/'build/web-desktop/assets/resources/native'/uid[:2]/(uid+'.png')
 assert q.exists(),q
 assert sha(p)==sha(q),'Compiled PNG changed: '+str(p)
 compiled.append({'source':p.relative_to(R).as_posix(),'compiled':q.relative_to(R).as_posix(),'sha256':sha(p)})
source=read(R/'art-source/ui/backpack-common-popups-20261101/source.json')
for v in source['receipts']:assert sha(R/v['runtime'])==sha(R/v['master'])==sha(Path(v['original']))==v['sha256']
for filename in ['browser-validation.json','skill-browser-validation.json','release-direction-validation.json']:
 p=R/'reports'/filename
 if p.exists():shutil.copyfile(p,P/filename)
for dirname,filename in [('top-hud-coin-yuanbao-20261101','top-hud-browser-validation.json'),('bottom-navigation-topheroes-20261101','navigation-browser-validation.json')]:
 p=R/'reports'/dirname/filename
 if p.exists():shutil.copyfile(p,P/filename)
data={'baselineCount':len(before),'unchangedCount':len(before)-len(changed),'changed':changed,'popupIntegrationFiles':owned,'concurrentCatalogChanges':concurrent,'concurrentWork':'equipment-actual-size-20261101 adjusts catalog/EquipmentViews/PopupSkin; cisha-hitline-20261101 shares DemoGame.ts. Preserved, not attributed to this popup task.','new':new,'compiledPngCount':len(compiled),'compiledPngs':compiled,'compiledScripts':script_checks,'uiOriginalBytesPreserved':True,'buildExitContract':'build.ps1 requires Creator exit 36 before finish-build'}
(P/'runtime-audit.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
(P/'after-sha256.json').write_text(json.dumps(after,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in data.items() if k not in ['compiledPngs','new']},ensure_ascii=False));print('New runtime files:',len(new))

from pathlib import Path
import json,hashlib,shutil,urllib.request
R=Path('E:/game/Project');S=R/'art-source/wargod-ragged-approved';B=S/'before';read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
before=read(B/'asset-hashes.json');after={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
changed=[k for k in before if before[k]!=after.get(k)];added=[k for k in after if k not in before];expected='assets/resources/art/backpack/redesign-20261110/outfit-war-god-armor-male-8x-20261030.png';assert changed==[expected] and not added,(changed,added)
restored=[];checks=read(B/'compiled-monster-hashes.json')
uid=read(R/(expected+'.meta'))['uuid'];target=f'assets/resources/native/{uid[:2]}/{uid}.png'
checks={k:v for k,v in checks.items() if k.replace(chr(92),'/')!=target}
shutil.copy2(R/expected,R/'build/web-desktop'/target)
for rel,h in checks.items():
 p=R/'build/web-desktop'/rel
 if not p.exists() or sha(p)!=h:shutil.copy2(B/'compiled-monsters'/rel,p);restored.append(rel)
 assert sha(p)==h
 with urllib.request.urlopen('http://127.0.0.1:9400/'+rel.replace('\\','/')) as response:assert hashlib.sha256(response.read()).hexdigest()==h,rel
report={'passed':True,'changed':changed,'added':added,'other62IconsAndAllOtherAssetsUnchanged':True,'compiledMonsterChecks':len(checks),'restoredPriorApprovedCompiledFiles':restored,'httpVerified':True}
(S/'scope-validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(json.dumps(report,indent=2))

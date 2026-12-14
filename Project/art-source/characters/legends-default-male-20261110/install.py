from pathlib import Path
import json,hashlib,shutil,sys
R=Path('E:/game/Project');A=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
target=R/'assets/resources/spine/outfits/cloth-male-r2-20261028'
active=R/'art-source/characters/default-appearance-active.json'
rel=lambda p:p.relative_to(R).as_posix()
def save(p,j):p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if len(sys.argv)>1 and sys.argv[1]=='restore':
 reg=read(A/'registration.json')
 for x in reg['receipts']:assert sha(R/x['runtime'])==x['sha256'],'Concurrent appearance change'
 for x in reg['receipts']:shutil.copyfile(A/'before'/x['runtime'],R/x['runtime'])
 save(active,{'enabled':False,'source':rel(A/'registration.json'),'reason':'Restored retained original default male'})
 print('Restored original default appearance. Rebuild required.');sys.exit()
checks=read(A/'baseline-hashes.json')
for x in checks:assert sha(R/x['path']).upper()==x['sha256'].upper(),x['path']
assert read(A/'preview-results.json')['passed']
protection={rel(p):sha(p) for p in (R/'assets/resources').rglob('*') if p.is_file() and p.suffix!='.meta'}
save(A/'before-resource-hashes.json',protection)
receipts=[]
for name in ['human.png','human.skel']:
 source=A/'candidate'/name;dest=target/name;before=A/'before'/rel(dest)
 assert before.exists() and sha(dest)==sha(before)
 shutil.copyfile(source,dest);receipts.append({'runtime':rel(dest),'master':rel(source),'sha256':sha(source),'beforeSha256':sha(before)})
save(A/'registration.json',{'revision':'legends-default-male-20261110','scope':'Default cloth male only','approvedReferenceLibraryId':'libfile_fde3_f-f7cc0b85f5cc81919e6e557929706b5e_c3eb1d9e49c081918eb6e6fe9b0f4f91','receipts':receipts,'animationsByteIdentical':True,'limitations':['Head has no independent blinking or mouth swaps.','Existing bare upper-arm artwork remains.'],'restore':'python art-source/characters/legends-default-male-20261110/install.py restore; npm run build'})
save(active,{'enabled':True,'source':rel(A/'registration.json')})
changed=[p for p,h in protection.items() if sha(R/p)!=h];assert set(changed)=={x['runtime'] for x in receipts},changed
save(A/'installed-scope.json',{'runtimeChanged':changed,'allOtherResourceFilesUnchanged':True,'checkedResourceFiles':len(protection),'npcAndOtherOutfitsUnchanged':True})
print('Installed only default human.png and human.skel; all other runtime resource files unchanged.')

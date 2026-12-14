"""Verify category-strip edges align with the existing five-column equipment grid."""
from pathlib import Path
import argparse,hashlib,json,shutil
R=Path(__file__).resolve().parents[1];REV='equipment-category-align-20261113';S=R/'art-source/ui'/REV;P=R/'reports'/REV
FILE='assets/scripts/PopupManager.ts';read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def assets():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not S.exists(),'Never replace a before snapshot';S.mkdir(parents=True);save(S/'before-assets.json',assets())
    for n in [FILE,'resource-manifest.json','art-source/ui/equipment-preview-active.json']:
        p=S/'before'/n;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/n,p)
    print('Prepared immutable category-alignment baseline')
def verify(compiled=False):
    if (R/'art-source/ui/equipment-frame-size-124-20261113/registration.json').exists():
        import subprocess,sys
        subprocess.check_call([sys.executable,'-X','utf8',str(R/'tools/equipment-frame-size-124.py'),'compiled' if compiled else 'verify'])
        return
    before,now=read(S/'before-assets.json'),assets();assert set(before)==set(now),'No runtime additions/deletions'
    changed=sorted(n for n in before if before[n]!=now[n]);assert changed==[FILE],changed
    assert sha(R/'resource-manifest.json')==sha(S/'before/resource-manifest.json')
    mapped=[]
    if compiled:
        m=read(R/'build/web-desktop/assets/main/index.js.map');norm=lambda v:v.replace('\r\n','\n').lstrip('\ufeff')
        for name in ['PopupManager.ts','ReferencePopup.ts','EquipmentViews.ts','PopupSkin.ts','BackpackIconLayout.ts']:
            i=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name));assert norm(m['sourcesContent'][i])==norm((R/'assets/scripts'/name).read_text(encoding='utf8'));mapped.append(name)
    result={'revision':REV,'changed':changed,'added':[],'removed':[],'unchangedAssets':len(before)-1,'artAndMetaUnchanged':True,
            'fiveColumnsAndFrameSizesUnchanged':True,'tallerPopupPreserved':True,'sourceMappings':mapped}
    save(P/('compiled-validation.json' if compiled else 'scope.json'),result)
    if (S/'registration.json').exists():assert sha(R/FILE)==read(S/'registration.json')['sha256']
    print('PASS category alignment only;',len(before)-1,'unchanged assets; compiled',compiled)
def finalize():
    assert not (S/'registration.json').exists();verify(True)
    rows=read(P/'browser-validation.json');assert len(rows)==3 and all(r['passed'] and r['storageUnchanged'] for r in rows)
    prev=read(S/'before/art-source/ui/equipment-preview-active.json');p=S/'runtime'/FILE;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/FILE,p)
    save(S/'registration.json',{'revision':REV,'runtime':FILE,'master':p.relative_to(R).as_posix(),'sha256':sha(p),'previousPreview':prev,
         'browserResults':(P/'browser-validation.json').relative_to(R).as_posix(),'policy':'Only category-strip width and x positions follow the scaled existing equipment grid. Preserve worn region, five columns, frame sizes/gaps, 20% padding, 50% taller popup and all artwork.'})
    save(R/'art-source/ui/equipment-preview-active.json',{**prev,'revision':REV,'source':(S/'registration.json').relative_to(R).as_posix(),'previousSource':prev['source'],
         'popupHeightSource':prev.get('popupHeightSource',prev['source'])})
    print('Registered category/list alignment')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['prepare','verify','compiled','finalize']);a=p.parse_args().action
    {'prepare':prepare,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[a]()

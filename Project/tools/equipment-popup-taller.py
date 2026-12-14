"""Record the equipment-only popup height change; preserve original art and frame sizing."""
from pathlib import Path
import argparse, hashlib, json, shutil
R=Path(__file__).resolve().parents[1];REV='equipment-popup-taller-20261113'
S=R/'art-source/ui'/REV;P=R/'reports'/REV;FILE='assets/scripts/ReferencePopup.ts'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def assets():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not S.exists(),'Never overwrite a before snapshot'
    S.mkdir(parents=True);save(S/'before-assets.json',assets())
    for name in [FILE,'resource-manifest.json','art-source/ui/equipment-preview-active.json',
                 'art-source/ui/shared-popup-active.json','art-source/ui/bottom-navigation-active.json',
                 'art-source/ui/equipment-frames-active.json','art-source/ui/backpack-icon-layout-active.json',
                 'art-source/ui/equipment-icon-layout-active.json']:
        q=S/'before'/name;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/name,q)
    print('Prepared immutable height baseline')
def verify(compiled=False):
    if (R/'art-source/ui/equipment-category-align-20261113/registration.json').exists():
        import subprocess,sys
        subprocess.check_call([sys.executable,'-X','utf8',str(R/'tools/equipment-category-align.py'),'compiled' if compiled else 'verify'])
        return
    before,now=read(S/'before-assets.json'),assets();assert set(before)==set(now),'No runtime additions/deletions'
    changed=sorted(n for n in before if before[n]!=now[n]);assert changed==[FILE],changed
    for name in ['resource-manifest.json','art-source/ui/shared-popup-active.json','art-source/ui/bottom-navigation-active.json',
                 'art-source/ui/equipment-frames-active.json','art-source/ui/backpack-icon-layout-active.json',
                 'art-source/ui/equipment-icon-layout-active.json']:
        assert sha(R/name)==sha(S/'before'/name),name
    mapped=[]
    if compiled:
        m=read(R/'build/web-desktop/assets/main/index.js.map');norm=lambda v:v.replace('\r\n','\n').lstrip('\ufeff')
        for name in ['ReferencePopup.ts','PopupManager.ts','EquipmentViews.ts','PopupSkin.ts','BackpackPanel.ts','BackpackIconLayout.ts']:
            i=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name))
            assert norm(m['sourcesContent'][i])==norm((R/'assets/scripts'/name).read_text(encoding='utf8')),name
            mapped.append(name)
    result={'revision':REV,'changed':changed,'added':[],'removed':[],'unchangedAssets':len(before)-1,
            'heightMultiplier':1.5,'artAndMetaUnchanged':True,'equipmentSizingAndFiveColumnsUnchanged':True,'sourceMappings':mapped}
    save(P/('compiled-validation.json' if compiled else 'scope.json'),result)
    if (S/'registration.json').exists():assert sha(R/FILE)==read(S/'registration.json')['sha256']
    print('PASS one height-only runtime script;',len(before)-1,'unchanged assets; compiled',compiled)
def finalize():
    assert not (S/'registration.json').exists();verify(True)
    rows=read(P/'browser-validation.json');assert len(rows)==3 and all(r['passed'] and r['storageUnchanged'] for r in rows)
    previous=read(S/'before/art-source/ui/equipment-preview-active.json');q=S/'runtime'/FILE;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/FILE,q)
    save(S/'registration.json',{'revision':REV,'runtime':FILE,'master':q.relative_to(R).as_posix(),'sha256':sha(q),
        'previousPreview':previous,'heightMultiplier':1.5,'browserResults':(P/'browser-validation.json').relative_to(R).as_posix(),
        'policy':'Equipment popup 50% taller, top/bottom art preserved by vertical nine-slicing; extra height goes to scrolling list. All other pages retain their original shell height. Equipment frame size, five columns, spacing and artwork unchanged.'})
    save(R/'art-source/ui/equipment-preview-active.json',{**previous,'revision':REV,
        'source':(S/'registration.json').relative_to(R).as_posix(),'previousSource':previous['source'],
        'equipmentFrameLayoutSource':previous.get('equipmentFrameLayoutSource',previous['source'])})
    print('Registered taller equipment popup')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['prepare','verify','compiled','finalize']);a=p.parse_args().action
    {'prepare':prepare,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[a]()

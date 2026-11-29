"""Verify backpack-only visible-subject fitting without changing source PNGs or other views."""
from pathlib import Path
import argparse,hashlib,json,shutil
from PIL import Image

R=Path(__file__).resolve().parents[1]
REV='backpack-subject-unified-20261113'
S=R/'art-source/ui'/REV
P=R/'reports'/REV
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rel=lambda p:p.relative_to(R).as_posix()
def save(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def verify(compiled=False):
    before=read(S/'before-assets.json')
    current={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[p for p in before if current.get(p)!=before[p]]
    added=sorted(set(current)-set(before))
    assert changed==['assets/scripts/BackpackPanel.ts'],changed
    assert set(added)<=set(['assets/scripts/BackpackIconLayout.ts','assets/scripts/BackpackIconLayout.ts.meta']),added
    assert 'assets/scripts/BackpackIconLayout.ts' in added
    assert not set(before)-set(current),'Runtime deletions'
    catalog=read(R/'assets/resources/data/backpack-catalog.json')
    bounds=read(S/'icon-bounds.json');assert set(bounds)=={i['id'] for i in catalog['items']}
    pngs={}
    for item in catalog['items']:
        p=R/'assets/resources'/(item['texture']+'.png');b=bounds[item['id']]
        assert sha(p)==b['sha256']==before[rel(p)],item['id']
        im=Image.open(p).convert('RGBA')
        actual=im.getchannel('A').point(lambda a:255 if a>3 else 0).getbbox()
        assert list(actual)==b['alphaBounds'],item['id']
        if compiled:
            ident=read(Path(str(p)+'.meta'))['uuid'];native=R/'build/web-desktop/assets/resources/native'/ident[:2]/(ident+'.png')
            assert sha(native)==sha(p),item['id']+' compiled PNG'
            pngs[item['id']]=rel(native)
    for name in ['shared-popup-active.json','equipment-frames-active.json','equipment-preview-active.json','inventory-icons-active.json','bottom-navigation-active.json']:
        assert sha(R/'art-source/ui'/name)==sha(S/'before/art-source/ui'/name),name
    assert sha(R/'assets/scripts/EquipmentPresentation.ts')==sha(S/'before/assets/scripts/EquipmentPresentation.ts')
    assert sha(R/'resource-manifest.json')==sha(S/'before/resource-manifest.json')
    mapped={}
    if compiled:
        assert Path(R/'assets/scripts/BackpackIconLayout.ts.meta').exists()
        m=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in ['BackpackPanel','BackpackIconLayout','EquipmentPresentation','EquipmentViews','PopupManager','DisplaySettings']:
            index=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name+'.ts'))
            norm=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
            assert norm(m['sourcesContent'][index])==norm((R/'assets/scripts'/f'{name}.ts').read_text(encoding='utf8'))
            mapped[name]=True
    result={'revision':REV,'changed':changed,'added':added,'removed':[],
            'unchangedExistingAssets':len(before)-len(changed),'originalPngCount':len(bounds),'allOriginalPngsUnchanged':True,
            'subjectRatio':.76,'safetyMarginRatio':.12,'sourceMappings':mapped,'compiledPngs':pngs,'compiled':compiled}
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print('PASS backpack-only source scope;',len(bounds),'PNG originals/meta/catalog/drop parameters unchanged;',len(before)-1,'existing assets preserved; compiled',compiled)

def finalize():
    assert not (S/'registration.json').exists(),'Already registered; verify instead'
    verify(True)
    browser=read(P/'browser-validation.json')
    assert len(browser)==3 and all(len(r['rows'])==63 and not r['errors'] and not r['warnings'] for r in browser)
    receipts=[]
    for name in ['assets/scripts/BackpackPanel.ts','assets/scripts/BackpackIconLayout.ts','assets/scripts/BackpackIconLayout.ts.meta']:
        p=R/name;q=S/'runtime'/name;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
        receipts.append({'runtime':name,'master':rel(q),'sha256':sha(p)})
    save(S/'registration.json',{'revision':REV,'scope':read(P/'compiled-validation.json'),'receipts':receipts,
         'iconBounds':rel(S/'icon-bounds.json'),'visibleSubjectPolicy':'Same 76% longest visible side, original aspect, visible-bounds center, 12% safety margin. All five kinds; backpack list and its item detail only.',
         'originalBackpack':read(S/'before/art-source/ui/backpack-active.json'),
         'browserResults':rel(P/'browser-validation.json'),'unitTest':'tools/backpack-subject-layout-test.cjs',
         'notes':'No art generation, PNG edits, source-canvas size changes, catalog/drop/equipment rule changes. Shared equipment views keep their original geometry function.'})
    active=R/'art-source/ui/backpack-icon-layout-active.json'
    save(active,{'revision':REV,'source':rel(S/'registration.json'),'tool':'tools/backpack-subject-unified.py'})
    backpack=read(R/'art-source/ui/backpack-active.json')
    backpack['equipmentIconLayoutSource']=rel(S/'registration.json');save(R/'art-source/ui/backpack-active.json',backpack)
    print('Registered uniform backpack presentation and retained existing backpack art/source chain')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','compiled','finalize']);args=p.parse_args()
    active=R/'art-source/ui/backpack-icon-layout-active.json'
    if args.action in ['verify','compiled'] and active.exists() and read(active).get('revision') in ['inventory-worn-padding-20261113','inventory-worn-padding-20pct-20261113']:
        import subprocess,sys
        sys.exit(subprocess.call([sys.executable,'-X','utf8',str(R/'tools/inventory-worn-padding.py'),args.action]))
    {'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[args.action]()

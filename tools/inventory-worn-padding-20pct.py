"""Verify the user's 20% backpack/worn-slot safety margin refinement."""
from pathlib import Path
import argparse,hashlib,json,shutil
from PIL import Image

R=Path(__file__).resolve().parents[1];REV='inventory-worn-padding-20pct-20261113'
S=R/'art-source/ui'/REV;P=R/'reports'/REV
FILE='assets/scripts/BackpackIconLayout.ts'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rel=lambda p:p.relative_to(R).as_posix()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def verify(compiled=False):
    if (R/'art-source/ui/equipment-fluid-width-20261113/registration.json').exists():
        import subprocess,sys
        subprocess.check_call([sys.executable,'-X','utf8',str(R/'tools/equipment-fluid-width.py'),'compiled' if compiled else 'verify'])
        return
    before=read(S/'before-assets.json');now={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    assert set(before)==set(now),'No runtime additions/deletions'
    changed=[n for n in before if now[n]!=before[n]];assert changed==[FILE],changed
    norm=lambda v:v.replace('\r\n','\n').lstrip('\ufeff')
    current=norm((R/FILE).read_text(encoding='utf8'))
    old=norm((S/'before'/FILE).read_text(encoding='utf8'))
    assert current==old.replace('BACKPACK_SUBJECT_RATIO=0.68','BACKPACK_SUBJECT_RATIO=0.60'),'Only ratio changes'
    assert sha(R/'resource-manifest.json')==sha(S/'before/resource-manifest.json')
    for name in ['equipment-frames-active','shared-popup-active','bottom-navigation-active','inventory-icons-active']:
        assert sha(R/f'art-source/ui/{name}.json')==sha(S/f'before/art-source/ui/{name}.json'),name
    panel=(R/'assets/scripts/BackpackPanel.ts').read_text(encoding='utf8')
    assert '未拥有' not in panel and "stack.quantity?'已拥有':''" in panel
    pngs={};bounds=read(S/'icon-bounds.json');assert len(bounds)==71
    for key,row in bounds.items():
        p=R/'assets/resources'/(row['texture']+'.png');assert sha(p)==row['sha256']==before[rel(p)]
        im=Image.open(p).convert('RGBA');actual=im.getchannel('A').point(lambda a:255 if a>3 else 0).getbbox()
        assert list(actual)==row['alphaBounds'],key
        if compiled:
            ident=read(Path(str(p)+'.meta'))['uuid'];native=R/'build/web-desktop/assets/resources/native'/ident[:2]/(ident+'.png')
            assert sha(native)==sha(p),key;pngs[key]=rel(native)
    mapped={}
    if compiled:
        m=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in ['BackpackIconLayout.ts','BackpackPanel.ts','EquipmentViews.ts','PopupManager.ts','EquipmentPresentation.ts','DisplaySettings.ts']:
            i=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name))
            assert norm(m['sourcesContent'][i])==norm((R/'assets/scripts'/name).read_text(encoding='utf8'));mapped[name]=True
    result={'revision':REV,'changed':changed,'added':[],'removed':[],'unchangedAssets':len(before)-1,
            'subjectRatio':.60,'minimumSafetyRatio':.20,'originalPngCount':71,'allPngsUnchanged':True,
            'unownedLabelRemoved':True,'sourceMappings':mapped,'compiledPngs':pngs,'compiled':compiled}
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print('PASS 60% visible extent / 20% minimum margin; 71 unchanged PNGs; one ratio-only runtime change;',len(before)-1,'other assets; compiled',compiled)

def finalize():
    assert not (S/'registration.json').exists(),'Already registered; verify instead';verify(True)
    browser=read(P/'browser-validation.json')
    assert len(browser)==3 and all(len(r['rows'])==63 and len(r['wornRows'])==97 and not r['errors'] and not r['warnings'] for r in browser)
    q=S/'runtime'/FILE;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/FILE,q)
    previous=read(S/'before/art-source/ui/backpack-icon-layout-active.json')
    previousWorn=read(S/'before/art-source/ui/equipment-icon-layout-active.json')
    save(S/'registration.json',{'revision':REV,'receipts':[{'runtime':FILE,'master':rel(q),'sha256':sha(q)}],
         'scope':read(P/'compiled-validation.json'),'previousBackpackIconLayout':previous,'previousWornIconLayout':previousWorn,
         'iconBounds':rel(S/'icon-bounds.json'),'browserResults':rel(P/'browser-validation.json'),
         'policy':'60% longest visible side, original aspect and visible center, at least 20% margin on every side. Backpack/list/detail and actual worn-slot items including bloodstones. Prior unowned-label removal, compact layout and all original artwork retained.'})
    source=rel(S/'registration.json')
    for name,prev in [('backpack-icon-layout-active',previous),('equipment-icon-layout-active',previousWorn)]:
        save(R/f'art-source/ui/{name}.json',{'revision':REV,'source':source,'previousSource':prev['source'],'tool':'tools/inventory-worn-padding-20pct.py'})
    for name in ['backpack-active','equipment-preview-active']:
        p=R/f'art-source/ui/{name}.json';current=read(p);current['equipmentIconLayoutSource']=source;save(p,current)
    print('Registered 20% safety margin for both backpack and worn-slot equipment')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','compiled','finalize']);args=p.parse_args()
    {'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[args.action]()

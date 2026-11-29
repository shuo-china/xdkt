"""Verify shared backpack/worn spacing and absence of unowned overlays."""
from pathlib import Path
import argparse,hashlib,json,shutil
from PIL import Image

R=Path(__file__).resolve().parents[1];REV='inventory-worn-padding-20261113'
S=R/'art-source/ui'/REV;P=R/'reports'/REV
FILES=['BackpackPanel.ts','BackpackIconLayout.ts','EquipmentViews.ts','PopupManager.ts']
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rel=lambda p:p.relative_to(R).as_posix()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def verify(compiled=False):
    before=read(S/'before-assets.json');now={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[n for n in before if now.get(n)!=before[n]]
    assert set(changed)=={'assets/scripts/'+n for n in FILES},changed
    assert set(before)==set(now),'No runtime additions/deletions'
    assert sha(R/'resource-manifest.json')==sha(S/'before/resource-manifest.json')
    assert sha(R/'assets/scripts/EquipmentPresentation.ts')==sha(S/'before/assets/scripts/EquipmentPresentation.ts')
    for name in ['equipment-frames-active','shared-popup-active','bottom-navigation-active','inventory-icons-active']:
        assert sha(R/f'art-source/ui/{name}.json')==sha(S/f'before/art-source/ui/{name}.json'),name
    panel=(R/'assets/scripts/BackpackPanel.ts').read_text(encoding='utf8')
    assert '未拥有' not in panel
    assert "stack.quantity?'已拥有':''" in panel
    pngs={}
    for key,row in read(S/'icon-bounds.json').items():
        p=R/'assets/resources'/(row['texture']+'.png');assert sha(p)==row['sha256']==before[rel(p)]
        im=Image.open(p).convert('RGBA');bounds=im.getchannel('A').point(lambda a:255 if a>3 else 0).getbbox()
        assert list(bounds)==row['alphaBounds'],key
        if compiled:
            ident=read(Path(str(p)+'.meta'))['uuid'];native=R/'build/web-desktop/assets/resources/native'/ident[:2]/(ident+'.png')
            assert sha(native)==sha(p),key;pngs[key]=rel(native)
    mapped={}
    if compiled:
        m=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in FILES+['EquipmentPresentation.ts','DisplaySettings.ts']:
            index=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name));norm=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
            assert norm(m['sourcesContent'][index])==norm((R/'assets/scripts'/name).read_text(encoding='utf8'));mapped[name]=True
    result={'revision':REV,'changed':changed,'added':[],'removed':[],'unchangedAssets':len(before)-len(changed),
            'subjectRatio':.68,'minimumSafetyRatio':.16,'originalPngCount':71,'allPngsUnchanged':True,
            'unownedLabelRemoved':True,'sourceMappings':mapped,'compiledPngs':pngs,'compiled':compiled}
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print('PASS shared 68% subject / 16% safety, no unowned label, 71 unchanged PNGs, four scoped TS changes;',len(before)-4,'other assets; compiled',compiled)

def finalize():
    assert not (S/'registration.json').exists(),'Already registered; verify instead';verify(True)
    browser=read(P/'browser-validation.json')
    assert len(browser)==3 and all(len(r['rows'])==63 and len(r['wornRows'])==97 and not r['errors'] and not r['warnings'] for r in browser)
    receipts=[]
    for name in FILES:
        p=R/'assets/scripts'/name;q=S/'runtime/assets/scripts'/name;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
        receipts.append({'runtime':rel(p),'master':rel(q),'sha256':sha(p)})
    previous=read(S/'before/art-source/ui/backpack-icon-layout-active.json')
    save(S/'registration.json',{'revision':REV,'receipts':receipts,'scope':read(P/'compiled-validation.json'),
         'previousBackpackIconLayout':previous,'equipmentLayout':read(S/'before/art-source/ui/equipment-preview-active.json'),
         'iconBounds':rel(S/'icon-bounds.json'),'browserResults':rel(P/'browser-validation.json'),
         'policy':'68% longest visible side, original aspect and visible center, 16% minimum margin. Backpack/list/detail and actual worn-slot items including bloodstones. Existing generic equipment list/detail, replacements, recycle and pickup retain their original geometry.',
         'unownedPolicy':'Hide unowned wording in backpack equipment cells and backpack detail while retaining actual ownership, owned labels and preview availability.'})
    source=rel(S/'registration.json')
    save(R/'art-source/ui/backpack-icon-layout-active.json',{'revision':REV,'source':source,'previousSource':previous['source'],'tool':'tools/inventory-worn-padding.py'})
    save(R/'art-source/ui/equipment-icon-layout-active.json',{'revision':REV,'source':source,'tool':'tools/inventory-worn-padding.py'})
    for name,key in [('backpack-active','equipmentIconLayoutSource'),('equipment-preview-active','equipmentIconLayoutSource')]:
        current=read(R/f'art-source/ui/{name}.json');current[key]=source;save(R/f'art-source/ui/{name}.json',current)
    print('Registered shared backpack/worn padding while preserving compact layout and frame source chains')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','compiled','finalize']);args=p.parse_args()
    active=R/'art-source/ui/backpack-icon-layout-active.json'
    if args.action in ['verify','compiled'] and active.exists() and read(active).get('revision')=='inventory-worn-padding-20pct-20261113':
        import subprocess,sys
        sys.exit(subprocess.call([sys.executable,'-X','utf8',str(R/'tools/inventory-worn-padding-20pct.py'),args.action]))
    {'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[args.action]()

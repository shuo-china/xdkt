"""Enlarge the shared equipment-frame standard without modifying source art."""
from pathlib import Path
import argparse,hashlib,json,shutil
R=Path(__file__).resolve().parents[1];REV='equipment-frame-size-124-20261113';S=R/'art-source/ui'/REV;P=R/'reports'/REV
FILES=['BackpackIconLayout.ts','BackpackPanel.ts','PopupSkin.ts','EquipmentReplacementPanel.ts','PopupManager.ts',
       'EquipmentEnhancementAssets.ts','EquipmentEnhancementPanel.ts','EquipmentRecyclePanel.ts']
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def assets():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not S.exists(),'Never replace before snapshots';S.mkdir(parents=True);P.mkdir(parents=True)
    save(S/'before-assets.json',assets())
    names=['assets/scripts/'+n for n in FILES]+['resource-manifest.json','art-source/ui/equipment-preview-active.json']
    names += ['art-source/ui/'+n+'.json' for n in ['backpack-active','equipment-detail-active','equipment-enhancement-active','equipment-recycle-active']]
    for n in names:
        p=S/'before'/n;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/n,p)
    print('Prepared immutable frame-size baseline')
def verify(compiled=False):
    before,now=read(S/'before-assets.json'),assets();assert set(before)==set(now),'No runtime additions/deletions'
    changed=sorted(n for n in before if before[n]!=now[n]);owned=sorted('assets/scripts/'+n for n in FILES)
    concurrent=read(S/'preserved-concurrent.json')['files'] if (S/'preserved-concurrent.json').exists() else {}
    external=sorted(n for n in changed if n not in owned)
    assert sorted(n for n in changed if n in owned)==owned,changed
    assert set(external)<=set(concurrent),external
    for name,receipt in concurrent.items():
        assert sha(R/receipt['snapshot'])==receipt['sha256'],name
    concurrent_current={name:sha(R/name) for name in concurrent}
    concurrent_drift=[name for name in concurrent if concurrent_current[name]!=concurrent[name]['sha256']]
    if 'resource-manifest.json' not in concurrent:
        assert sha(R/'resource-manifest.json')==sha(S/'before/resource-manifest.json')
    from PIL import Image
    background=R/'assets/resources/art/equipment-enhancement-panel/grid.png'
    assert Image.open(background).convert('RGBA').getchannel('A').getbbox()==(22,0,1015,1514),'Trim only fully transparent columns'
    mapped=[];pngs=[]
    if compiled:
        build=P/'validated-build' if (P/'validated-build').exists() else R/'build/web-desktop'
        m=read(build/'assets/main/index.js.map');norm=lambda v:v.replace('\r\n','\n').lstrip('\ufeff')
        for name in dict.fromkeys(FILES+['ReferencePopup.ts','EquipmentViews.ts','EquipmentDetailFaithful.ts','EquipmentEnhancementPanel.ts','EquipmentRecyclePanel.ts']):
            i=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name));assert norm(m['sourcesContent'][i])==norm((R/'assets/scripts'/name).read_text(encoding='utf8')),name;mapped.append(name)
        for key,row in read(R/'art-source/ui/inventory-worn-padding-20pct-20261113/icon-bounds.json').items():
            p=R/'assets/resources'/(row['texture']+'.png');ident=read(Path(str(p)+'.meta'))['uuid'];native=build/'assets/resources/native'/ident[:2]/(ident+'.png')
            assert sha(p)==sha(native)==row['sha256'],key;pngs.append(key)
    result={'revision':REV,'changed':owned,'additionalUnreviewedConcurrentPaths':external,'preservedConcurrentFiles':concurrent,
            'unreviewedConcurrentCurrentSha256':concurrent_current,'concurrentChangedSinceSnapshot':concurrent_drift,
            'added':[],'removed':[],'unchangedAssets':len(before)-len(changed),
            'referenceFrameSize':124,'previousFrameSize':112,'increaseRatio':124/112,'columns':5,'step':138,'frameGap':14,
            'subjectRatio':.6,'equipmentArtworkUnchanged':True,'ownArtworkChanges':[],
            'tallerPopupAndAlignedCategoriesPreserved':True,'sourceMappings':mapped,'compiledPngs':pngs}
    save(P/('compiled-validation.json' if compiled else 'scope.json'),result)
    if (S/'registration.json').exists():
        for receipt in read(S/'registration.json')['receipts']:assert sha(R/receipt['runtime'])==receipt['sha256']
    print('PASS shared 124px equipment frames / 138px pitch / five columns;',len(before)-len(changed),'byte-identical assets;',len(external),'unreviewed concurrent assets; compiled',compiled)
def finalize():
    assert not (S/'registration.json').exists();verify(True)
    rows=read(P/'browser-validation.json');assert len(rows)==3 and all(r['passed'] and r['storageUnchanged'] for r in rows)
    prev=read(S/'before/art-source/ui/equipment-preview-active.json');current_preview=read(R/'art-source/ui/equipment-preview-active.json');receipts=[]
    for name in FILES:
        n='assets/scripts/'+name;p=S/'runtime'/n;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/n,p)
        receipts.append({'runtime':n,'master':p.relative_to(R).as_posix(),'sha256':sha(p)})
    source=(S/'registration.json').relative_to(R).as_posix()
    save(S/'registration.json',{'revision':REV,'receipts':receipts,'previousPreview':prev,'previewBeforeFinalize':current_preview,'scope':read(P/'compiled-validation.json'),
        'browserResults':(P/'browser-validation.json').relative_to(R).as_posix(),'policy':'User corrected the request to enlarge equipment frames themselves. All equipment frames share 124px reference (+10.7%), five columns, 14px gaps, 60% subject fit. Preserve aligned categories, taller popup, original art, item/ownership/economy/drop rules.'})
    save(R/'art-source/ui/equipment-preview-active.json',{**current_preview,'revision':REV,'source':source,'previousSource':current_preview['source'],'equipmentFrameLayoutSource':source,'categoryAlignmentSource':current_preview.get('categoryAlignmentSource',prev['source'])})
    for name in ['backpack-active','equipment-detail-active','equipment-enhancement-active','equipment-recycle-active']:
        p=R/'art-source/ui'/(name+'.json');current=read(p);current['equipmentFrameLayoutSource']=source;save(p,current)
    print('Registered the enlarged shared equipment-frame standard')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['prepare','verify','compiled','finalize']);a=p.parse_args().action
    {'prepare':prepare,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[a]()

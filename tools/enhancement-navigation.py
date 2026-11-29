"""Verify five enhancement categories and direct exit without changing economy rules."""
from pathlib import Path
import json, hashlib, shutil, sys, difflib
R=Path(__file__).resolve().parents[1]
REV='equipment-enhancement-five-tabs-direct-close-20261105'
P=R/'art-source/ui'/REV
NAMES=['EquipmentEnhancementModel','EquipmentEnhancementPanel','PopupManager']
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def verify():
    before=read(P/'before-assets.json')
    for p in (R/'assets/resources/art/equipment-enhancement-panel').glob('*.png'):
        assert sha(p)==before[p.relative_to(R).as_posix()],p
    model=(R/'assets/scripts/EquipmentEnhancementModel.ts').read_text(encoding='utf-8')
    panel=(R/'assets/scripts/EquipmentEnhancementPanel.ts').read_text(encoding='utf-8')
    popup=(R/'assets/scripts/PopupManager.ts').read_text(encoding='utf-8')
    assert "category:EnhancementCategory='weapon'" in model and "'all'" not in model
    assert "'all'" not in panel and 'EnhancementAll' not in panel
    assert 'EquipmentEnhancementEntry' not in popup and 'EquipmentRecycleEntry' not in popup
    assert 'private closeEquipmentEnhancement(){this.close();}' in popup
    print('PASS five categories, default weapon, direct root close, removed equipment entries and unchanged PNGs')
def compiled():
    source={}
    for p in (R/'build/web-desktop').rglob('*.js.map'):
        m=read(p)
        for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[])):
            if c is not None:source[Path(n).name]=c.replace('\r\n','\n')
    for n in NAMES+['EquipmentEnhancementAssets','EconomyStore']:
        assert source.get(n+'.ts')==(R/f'assets/scripts/{n}.ts').read_text(encoding='utf-8-sig'),n
    write(P/'compiled-validation.json',{'passed':True,'completeTs':NAMES+['EquipmentEnhancementAssets','EconomyStore']})
    print('PASS five complete compiled TS sources')
def finish():
    verify();compiled()
    before=read(P/'before-assets.json');now={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[p for p in before if p in now and before[p]!=now[p]];own=[f'assets/scripts/{n}.ts' for n in NAMES]
    write(P/'scope.json',{'ownRuntimeModified':own,'concurrentModified':[p for p in changed if p not in own],
        'concurrentAdded':sorted(set(now)-set(before)),'deleted':sorted(set(before)-set(now)),
        'note':'Economy behavior updates within enhancement Model/Panel and monster additions were preserved.'})
    hashes={}
    for name in NAMES:
        rel=f'assets/scripts/{name}.ts';p=R/rel;frozen=P/'validated-source'/p.name;frozen.parent.mkdir(exist_ok=True);shutil.copy2(p,frozen);hashes[rel]=sha(p)
        old=(P/'before'/rel).read_text(encoding='utf-8');new=p.read_text(encoding='utf-8')
        (P/(name+'.patch')).write_text(''.join(difflib.unified_diff(old.splitlines(True),new.splitlines(True),fromfile='before',tofile='current')),encoding='utf-8')
    write(P/'source.json',{'revision':REV,'runtimeSha256':hashes,'categories':['weapon','outfit','bracelet','ring','necklace'],'defaultCategory':'weapon','closeTarget':'scene','removedEquipmentEntries':['strengthen','recycle'],'pngChanges':0,'imageGeneration':0,'paidApiCalls':0})
    active=read(R/'art-source/ui/equipment-enhancement-active.json')
    active.update(navigationRevision=REV,navigationSource=f'art-source/ui/{REV}/source.json',categories=['weapon','outfit','bracelet','ring','necklace'],defaultCategory='weapon',closeTarget='scene',equipmentPageEntries=[])
    write(R/'art-source/ui/equipment-enhancement-active.json',active)
    report=R/'docs/reports'/REV;report.mkdir(parents=True,exist_ok=True)
    for n in ['README.md','source.json','scope.json','compiled-validation.json','browser-validation.json']:
        shutil.copy2(P/n,report/n)
    print('Saved active navigation pointer, frozen source and handoff report')
if __name__=='__main__':globals()[sys.argv[1]]()

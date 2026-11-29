"""Register the user's exact shared-modal paper color without changing its artwork."""
from pathlib import Path
import hashlib,json,shutil,sys
ROOT=Path(__file__).resolve().parents[1];REV='public-modal-paper-peach-20261113'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
FILES=['assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite before';ART.mkdir(parents=True);REPORT.mkdir(parents=True)
    save(ART/'before-assets.json',inventory())
    for rel in FILES+['art-source/ui/modal-template-active.json','art-source/ui/equipment-detail-active.json']:
        d=ART/'before'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,d)
    print('Prepared immutable shared-paper baseline')
def register():
    assert read(ROOT/'art-source/ui/modal-template-active.json').get('paperColorSource') in [None,'art-source/ui/'+REV+'/registration.json'],'Protect the later direct-PNG color correction'
    for rel in FILES:
        d=ART/'runtime'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,d)
    save(ART/'registration.json',{'revision':REV,'color':'#f7dfce','rgb':[247,223,206],'previousTemplate':read(ART/'before/art-source/ui/modal-template-active.json'),
        'runtime':{p:sha(ROOT/p) for p in FILES},'policy':'Only the public modal paper fill changes. Keep frame and detached close artwork, feature geometry, data, callbacks, and navigation pages. Include the HTML map chooser that uses the same public template.',
        'generationCalls':0,'runtimeAdded':[],'runtimeDeleted':[]})
    p=ROOT/'art-source/ui/modal-template-active.json';active=read(p);active['paperColorSource']='art-source/ui/'+REV+'/registration.json';save(p,active)
    verify()
def verify():
    if read(ROOT/'art-source/ui/modal-template-active.json').get('paperColorSource')=='art-source/ui/public-modal-paper-direct-20261113/registration.json':
        import runpy
        runpy.run_path(str(ROOT/'tools/public-modal-paper-direct.py'))['verify']();return
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory()
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    assert read(ROOT/'art-source/ui/modal-template-active.json')['paperColorSource']=='art-source/ui/'+REV+'/registration.json'
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'An existing PNG changed'
    external=read(ART/'preserved-concurrent-assets.json') if (ART/'preserved-concurrent-assets.json').exists() else {'added':{},'deleted':{}}
    assert set(now)-set(before)==set(external['added']) and set(before)-set(now)==set(external['deleted']),'Unrecorded asset addition/deletion'
    assert all(now[p]==h for p,h in external['added'].items()),'Recorded concurrent asset changed'
    modal=(ROOT/FILES[0]).read_text(encoding='utf-8');html=(ROOT/FILES[1]).read_text(encoding='utf-8')
    assert "MODAL_PAPER_COLOR='#f7dfce'" in modal and 'new Color(247,223,206)' in modal
    assert 'MODAL_PAPER_COLOR' in html and '.modal-map-panel::before' in html
    changed={p:now[p] for p in before if now[p]!=before[p]}
    save(REPORT/'scope.json',{'status':'pass','ownChanged':FILES,'ownAdded':[],'ownDeleted':[],'existingPngsUnchanged':True,'concurrentAssetsPreserved':external,'otherChangesPreserved':{p:h for p,h in changed.items() if p not in FILES}})
    print('PASS exact shared-paper color, two registered renderers, unchanged PNGs and runtime asset set')
if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if read(ROOT/'art-source/ui/modal-template-active.json').get('revision')=='npc-modal-reference-card-20261115':
        assert cmd=='verify','Protect the current generated NPC card; use npc-modal-reference-card.py'
        import runpy
        runpy.run_path(str(ROOT/'tools/npc-modal-reference-card.py'))['verify']();sys.exit(0)
    assert cmd in ['prepare','register','verify'];globals()[cmd]()

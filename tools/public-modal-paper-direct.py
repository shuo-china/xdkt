"""Direct PNG paper recolor provenance and verification; never generate a runtime overlay."""
from pathlib import Path
import hashlib,json,shutil,sys
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];REV='public-modal-paper-direct-20261113'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
PANEL='assets/resources/art/scene-modal-template-topheroes-20261113/panel.png'
FILES=[PANEL,'assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite before'
    ART.mkdir(parents=True);REPORT.mkdir(parents=True)
    save(ART/'before-assets.json',inventory())
    for rel in FILES+[PANEL+'.meta','resource-manifest.json','art-source/ui/modal-template-active.json','design-qa.md']:
        p=ART/'before'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    shutil.copy2(ROOT.parent/'AGENTS.md',ART/'before/AGENTS.md')
def register():
    assert (ART/'master/panel.png').exists()
    for rel in FILES:
        p=ART/'runtime'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    save(ART/'registration.json',{'revision':REV,'color':'#f7dfce','method':'Direct existing panel.png paper pixels; original frame retained. Removed native Graphics and HTML pseudo-element overlays.',
        'runtime':{p:sha(ROOT/p) for p in FILES},'ownAdded':[],'ownDeleted':[],
        'generation':{'builtInCalls':1,'cliCalls':0,'apiCalls':0,'editedMaster':'creation/generated-edit.png','finishing':'Connected original-paper mask, exact user RGB quantization; frame pixels copied unchanged.'},
        'master':'art-source/ui/'+REV+'/master/panel.png','masterSha256':sha(ART/'master/panel.png'),
        'previous':read(ART/'before/art-source/ui/modal-template-active.json')})
    active=read(ROOT/'art-source/ui/modal-template-active.json');active['paperColorSource']='art-source/ui/'+REV+'/registration.json';save(ROOT/'art-source/ui/modal-template-active.json',active)
    manifest=read(ROOT/'resource-manifest.json')
    for r in manifest['resources']:
        if r['path']==PANEL:r.update(sha256=sha(ROOT/PANEL),source=(ART/'master/panel.png').as_posix(),sourceSha256=sha(ART/'master/panel.png'))
    save(ROOT/'resource-manifest.json',manifest);verify()
def verify():
    if read(ROOT/'art-source/ui/equipment-detail-active.json')['revision'] in ['equipment-detail-compact-autoheight-20261113','equipment-detail-padding-20261114']:
        import runpy
        reg=read(ART/'registration.json')
        for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
        assert sha(ROOT/PANEL)==sha(ART/'master/panel.png')==reg['masterSha256']
        runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'))['verify']()
        print('PASS original direct paper PNG and shell identities; later compact detail source verified');return
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory()
    assert read(ROOT/'art-source/ui/modal-template-active.json')['paperColorSource']=='art-source/ui/'+REV+'/registration.json'
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    assert sha(ROOT/PANEL)==sha(ART/'master/panel.png')==reg['masterSha256']
    assert sha(ROOT/(PANEL+'.meta'))==sha(ART/'before'/(PANEL+'.meta')),'Keep UUID and slicing metadata'
    external=read(ART/'preserved-concurrent-assets.json') if (ART/'preserved-concurrent-assets.json').exists() else {'added':{},'deleted':{}}
    assert set(now)-set(before)==set(external['added']) and set(before)-set(now)==set(external['deleted']),'Unrecorded concurrent asset addition/deletion'
    assert all(now[p]==h for p,h in external['added'].items()),'Recorded concurrent asset changed'
    assert all(now[p]==h for p,h in before.items() if p.endswith('.png') and p!=PANEL),'Unrelated PNG changed'
    a=Image.open(ART/'before'/PANEL).convert('RGBA');b=Image.open(ROOT/PANEL).convert('RGBA');m=Image.open(ART/'master/paper-mask.png').convert('L')
    assert a.size==b.size==m.size==(1024,1536)
    protected=changed=0
    for old,new,mask in zip(a.get_flattened_data(),b.get_flattened_data(),m.get_flattened_data()):
        if mask:assert new==(247,223,206,255);changed+=1
        else:assert old==new;protected+=1
    modal=(ROOT/FILES[1]).read_text(encoding='utf-8');html=(ROOT/FILES[2]).read_text(encoding='utf-8')
    assert 'ModalPaper' not in modal and 'MODAL_PAPER_COLOR' not in modal and 'this.paper' not in modal
    assert '.modal-map-panel::before' not in html and 'MODAL_PAPER_COLOR' not in html
    assert 'background:transparent;background-clip:padding-box' in html
    record=next(r for r in read(ROOT/'resource-manifest.json')['resources'] if r['path']==PANEL)
    assert record['sha256']==record['sourceSha256']==sha(ROOT/PANEL)
    save(REPORT/'scope.json',{'status':'pass','ownChanged':FILES,'ownAdded':[],'ownDeleted':[],
        'paperPixelsExactRgbAndOpaque':changed,'protectedFrameAndOutsidePixelsIdentical':protected,'pngSize':[1024,1536],
        'metaUuidUnchanged':True,'noRuntimeColorOverlay':True,'concurrentAssetsPreserved':external,'otherChangedPreserved':{p:now[p] for p in before if p in now and before[p]!=now[p] and p not in FILES}})
    print('PASS direct PNG #f7dfce:',changed,'paper pixels;',protected,'frame/outside pixels unchanged; no runtime overlays')
if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if read(ROOT/'art-source/ui/modal-template-active.json').get('revision')=='npc-modal-reference-card-20261115':
        assert cmd=='verify','Protect the current generated NPC card; use npc-modal-reference-card.py'
        import runpy
        runpy.run_path(str(ROOT/'tools/npc-modal-reference-card.py'))['verify']();sys.exit(0)
    assert cmd in ['prepare','register','verify'];globals()[cmd]()

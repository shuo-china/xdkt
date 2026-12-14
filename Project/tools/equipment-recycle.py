"""Scoped receipts for the approved equipment recycling interface (no economy writes)."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid

ROOT = Path(__file__).resolve().parents[1]
REV = 'equipment-recycle-panel-20261105'
SOURCE = ROOT / 'art-source/ui' / REV
REPORT = ROOT / 'reports' / REV
CHANGED = ['assets/scripts/PopupManager.ts']
NEW = [f'assets/scripts/{name}{suffix}' for name in ['EquipmentRecycleModel','EquipmentRecycleAssets','EquipmentRecyclePanel'] for suffix in ['.ts','.ts.meta']]
NEW += ['assets/resources/art/equipment-recycle-panel.meta']
NEW += [f'assets/resources/art/equipment-recycle-panel/{name}{suffix}' for name in ['skin','controls'] for suffix in ['.png','.png.meta']]
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}

def prepare():
    if (REPORT/'before-manifest.json').exists(): raise RuntimeError('Baseline already exists')
    for path in CHANGED+['tools/verify-resources.py','design-qa.md']:
        p=ROOT/path
        if p.exists():
            dst=REPORT/'before'/path
            dst.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(p,dst)
    write(REPORT/'before-manifest.json', {'project':inventory(ROOT),'demo':inventory(ROOT.parent/'Demo')})
    SOURCE.mkdir(parents=True,exist_ok=True)
    shutil.copy2(ROOT.parent/'outputs/equipment-recycle-design-20261105/design.png',SOURCE/'approved-design.png')
    shutil.copy2(ROOT.parent/'outputs/equipment-recycle-design-20261105/prompt.txt',SOURCE/'approved-design-prompt.txt')
    print('Captured baseline and approved design')

def register():
    receipts=[{'runtime':f'assets/resources/art/equipment-recycle-panel/{n}.png','master':f'art-source/ui/{REV}/generated/{n}.png','sha256':sha(SOURCE/f'generated/{n}.png')} for n in ['skin','controls']]
    write(SOURCE/'source.json',{'revision':REV,'mode':'ui-only','approvedDesign':f'art-source/ui/{REV}/approved-design.png','approvedDesignSha256':sha(SOURCE/'approved-design.png'),'receipts':receipts,'entry':'装备 → 装备回收','selection':'existing equipment catalog; currently worn items excluded; actual six tier names','rules':{'configured':False,'prices':None,'inventoryConsumption':False,'writesCurrency':False,'writesEquipment':False,'writesStorage':False,'userDecision':'先接界面，回收规则后续再配'},'runtimeFiles':CHANGED+NEW})
    write(ROOT/'art-source/ui/equipment-recycle-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/source.json'})
    for path in CHANGED+NEW:
        dst=SOURCE/'runtime'/path;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/path,dst)
    verify()

def install():
    dest=ROOT/'assets/resources/art/equipment-recycle-panel'
    dest.mkdir(exist_ok=True)
    template=json.loads((ROOT/'assets/resources/art/bloodstone-upgrade-panel/skin-clean-labels-20261105.png.meta').read_text())
    if not dest.with_suffix('.meta').exists():
        write(dest.with_suffix('.meta'),{'ver':'1.2.0','importer':'directory','imported':True,'uuid':str(uuid.uuid4()),'files':[],'subMetas':{},'userData':{}})
    for n in ['skin','controls']:
        shutil.copy2(SOURCE/f'generated/{n}.png',dest/f'{n}.png')
        target=dest/f'{n}.png.meta'
        if not target.exists():
            meta=json.loads(json.dumps(template).replace(template['uuid'],str(uuid.uuid4())).replace('skin-clean-labels-20261105',n))
            data=meta['subMetas']['6c48a']['userData']
            data['wrapModeS']=data['wrapModeT']='clamp-to-edge'
            write(target,meta)
    template=json.loads((ROOT/'assets/scripts/MembershipUpgradePanel.ts.meta').read_text())
    for n in ['EquipmentRecycleModel','EquipmentRecycleAssets','EquipmentRecyclePanel']:
        target=ROOT/f'assets/scripts/{n}.ts.meta'
        if not target.exists(): write(target,dict(template,uuid=str(uuid.uuid4())))
    print('Installed original PNG bytes and stable metadata')

def verify():
    d=json.loads((SOURCE/'source.json').read_text(encoding='utf-8'))
    assert sha(ROOT/d['approvedDesign'])==d['approvedDesignSha256']
    for r in d['receipts']: assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r
    for p in NEW: assert sha(ROOT/p)==sha(SOURCE/'runtime'/p),p
    print('PASS approved design, original generated PNG bytes, new runtime source snapshots')

def compiled():
    build=ROOT/'build/web-desktop';matches={}
    for n in ['skin','controls']:
        h=sha(ROOT/f'assets/resources/art/equipment-recycle-panel/{n}.png')
        matches[n]=[p.relative_to(build).as_posix() for p in build.rglob('*.png') if sha(p)==h]
        assert matches[n],n
    wanted=CHANGED+[p for p in NEW if p.endswith('.ts')];sources={}
    for p in build.rglob('*.js.map'):
        d=json.loads(p.read_text(encoding='utf-8'))
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is None: continue
            for runtime in wanted:
                if name.replace('\\','/').endswith('/'+Path(runtime).name) and content.replace('\r\n','\n')==(ROOT/runtime).read_text(encoding='utf-8'):
                    sources[runtime]=p.relative_to(build).as_posix()
    assert set(sources)==set(wanted),sources
    write(REPORT/'compiled.json',{'png':matches,'sources':sources})
    print('PASS both compiled PNGs and four TypeScript sources match live files')

def scope():
    before=json.loads((REPORT/'before-manifest.json').read_text(encoding='utf-8'));out={}
    for name,root in [('project',ROOT),('demo',ROOT.parent/'Demo')]:
        after=inventory(root);old=before[name]
        out[name]={'baseline':len(old),'current':len(after),'changed':[p for p in old if p in after and old[p]!=after[p]],'added':[p for p in after if p not in old],'deleted':[p for p in old if p not in after]}
    out['owned']={'changed':CHANGED,'added':NEW,'deleted':[]}
    out['otherChanges']={name:{kind:[p for p in data[kind] if name!='project' or p not in CHANGED+NEW] for kind in ['changed','added','deleted']} for name,data in out.copy().items() if name in ['project','demo']}
    write(REPORT/'scope.json',out)
    print(json.dumps(out,ensure_ascii=False))

if __name__=='__main__': globals()[sys.argv[1]]()

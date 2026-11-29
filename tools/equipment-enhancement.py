"""Original-image receipts and scoped validation for the approved enhancement interface."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid
ROOT=Path(__file__).resolve().parents[1]
REV='equipment-enhancement-panel-20261105'
SOURCE=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
CHANGED=['assets/scripts/PopupManager.ts']
NAMES=['EquipmentEnhancementModel','EquipmentEnhancementAssets','EquipmentEnhancementPanel']
NEW=[f'assets/scripts/{n}{s}' for n in NAMES for s in ['.ts','.ts.meta']]
NEW+=['assets/resources/art/equipment-enhancement-panel.meta']
NEW+=[f'assets/resources/art/equipment-enhancement-panel/{n}{s}' for n in ['grid','detail','controls'] for s in ['.png','.png.meta']]
NEW+=['assets/resources/data/equipment-enhancement-art.json','assets/resources/data/equipment-enhancement-art.json.meta']
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def install():
    dest=ROOT/'assets/resources/art/equipment-enhancement-panel';dest.mkdir(exist_ok=True)
    template=json.loads((ROOT/'assets/resources/art/equipment-recycle-panel/skin.png.meta').read_text())
    if not dest.with_suffix('.meta').exists():write(dest.with_suffix('.meta'),{'ver':'1.2.0','importer':'directory','imported':True,'uuid':str(uuid.uuid4()),'files':[],'subMetas':{},'userData':{}})
    for n,master in [('grid','grid-skin-original.png'),('detail','detail-skin-original.png'),('controls','controls-original.png')]:
        shutil.copy2(SOURCE/master,dest/f'{n}.png');meta=dest/f'{n}.png.meta'
        if not meta.exists():write(meta,json.loads(json.dumps(template).replace(template['uuid'],str(uuid.uuid4())).replace('"skin"','"'+n+'"')))
    tsmeta=json.loads((ROOT/'assets/scripts/EquipmentRecycleModel.ts.meta').read_text())
    for n in NAMES:
        p=ROOT/f'assets/scripts/{n}.ts.meta'
        if not p.exists():write(p,dict(tsmeta,uuid=str(uuid.uuid4())))
    frames={'brown':[34,90,291,289],'green':[335,91,286,287],'blue':[632,90,283,288],'purple':[925,90,285,288],'gold':[1219,91,288,287],
            'tab':[319,471,385,158],'tabSelected':[828,471,384,158],'thumb':[743,700,51,251]}
    write(ROOT/'assets/resources/data/equipment-enhancement-art.json',{'revision':REV,'frames':frames})
    p=ROOT/'assets/resources/data/equipment-enhancement-art.json.meta'
    if not p.exists():
        t=json.loads((ROOT/'assets/resources/data/backpack-catalog.json.meta').read_text());write(p,dict(t,uuid=str(uuid.uuid4())))
    print('Installed 3 original RGBA images, sprite rectangles and stable metadata.')
def record():
    receipts=[{'runtime':f'assets/resources/art/equipment-enhancement-panel/{n}.png','master':f'art-source/ui/{REV}/{master}','sha256':sha(SOURCE/master)} for n,master in [('grid','grid-skin-original.png'),('detail','detail-skin-original.png'),('controls','controls-original.png')]]
    write(SOURCE/'source.json',{'revision':REV,'approvedDesigns':['approved-grid.png','approved-detail.png'],'receipts':receipts,
        'entry':'装备 → 强化装备 → 装备网格 → 强化详情','filters':['全部','武器','衣服','手镯','戒指','项链'],'excluded':['bloodstone'],
        'rules':{'configured':False,'userDecision':'先接界面，规则后续再配','writesStorage':False,'writesEquipment':False,'writesCurrency':False,'currentAttributes':'equipmentDetailRows / live attribute profile','ownedCurrency':'TopHud.values','nextAttributes':None,'costs':None},
        'visual':'approved layout and painted transparent skins; real Project item art and tiers replace illustrative inventory; unavailable future values intentionally pending',
        'runtimeFiles':CHANGED+NEW,'generator':'built-in image_gen','calls':3,'paidApiCalls':0})
    write(ROOT/'art-source/ui/equipment-enhancement-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/source.json'})
    for p in CHANGED+NEW:
        d=SOURCE/'runtime'/p;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/p,d)
    verify()
def verify():
    data=json.loads((SOURCE/'source.json').read_text(encoding='utf-8'))
    for r in data['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r
    for p in NEW:assert sha(ROOT/p)==sha(SOURCE/'runtime'/p),p
    print('PASS original PNG byte identity, 15 new runtime files and snapshots')
def compiled():
    b=ROOT/'build/web-desktop';png={};sources={}
    hashes={n:sha(ROOT/f'assets/resources/art/equipment-enhancement-panel/{n}.png') for n in ['grid','detail','controls']}
    for p in b.rglob('*.png'):
        h=sha(p)
        for n,v in hashes.items():
            if h==v:png[n]=p.relative_to(b).as_posix()
    wanted=CHANGED+[f'assets/scripts/{n}.ts' for n in NAMES]
    for p in b.rglob('*.js.map'):
        data=json.loads(p.read_text(encoding='utf-8'))
        for n,c in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if c is None:continue
            for runtime in wanted:
                if n.replace('\\','/').endswith('/'+Path(runtime).name) and c.replace('\r\n','\n')==(ROOT/runtime).read_text(encoding='utf-8'):sources[runtime]=p.relative_to(b).as_posix()
    assert len(png)==3,png
    assert len(sources)==4,sources
    write(REPORT/'compiled.json',{'png':png,'sources':sources});print('PASS 3 compiled PNGs and 4 current runtime sources')
def scope():
    old=json.loads((REPORT/'before-manifest.json').read_text(encoding='utf-8'));out={}
    for name,root in [('project',ROOT),('demo',ROOT.parent/'Demo')]:
        now={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()};before=old[name]
        delta={'changed':[p for p in before if p in now and before[p]!=now[p]],'added':[p for p in now if p not in before],'deleted':[p for p in before if p not in now]}
        out[name]={'baseline':len(before),'current':len(now),**delta,'concurrent':{k:[p for p in v if name!='project' or p not in CHANGED+NEW] for k,v in delta.items()}}
    out['owned']={'changed':CHANGED,'added':NEW,'deleted':[]};write(REPORT/'scope.json',out)
    print(json.dumps({name:{'baseline':v['baseline'],'current':v['current'],'deltaCounts':{k:len(v[k]) for k in ['changed','added','deleted']},'concurrent':v['concurrent']} for name,v in out.items() if name!='owned'},ensure_ascii=False))
if __name__=='__main__':globals()[sys.argv[1]]()

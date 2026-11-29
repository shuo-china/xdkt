"""Register the requested additional detail padding without touching artwork/shared UI."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys
ROOT=Path(__file__).resolve().parents[1];REV='equipment-detail-padding-20261114'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV;OUT=ROOT.parent/'outputs'/REV
FILES=['assets/scripts/EquipmentDetailFaithful.ts','assets/scripts/EquipmentDetailLayout.ts']
ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite before';ART.mkdir(parents=True);REPORT.mkdir(parents=True)
    save(ART/'before-assets.json',inventory())
    for rel in FILES+['assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts','assets/resources/data/equipment-detail-faithful.json','resource-manifest.json','design-qa.md','art-source/ui/equipment-detail-active.json','tools/equipment-detail-test.cjs']:
        p=ART/'before'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    shutil.copy2(ROOT.parent/'AGENTS.md',ART/'before/AGENTS.md')
def register():
    prior=read(ART/'before/art-source/ui/equipment-detail-active.json');current=read(ACTIVE)
    assert current['revision'] in [prior['revision'],REV],'Protect later detail work'
    for rel in FILES:
        p=ART/'runtime'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    save(ART/'source.json',{'revision':REV,'previous':prior,'runtime':{p:sha(ROOT/p) for p in FILES},'padding':{'top':20,'right':20,'bottom':20,'left':20},
        'contentWidth':541,'outerDesignWidth':581,'maxCanvasWidth':.72,'generationCalls':0,'ownAdded':[],'ownDeleted':[]})
    save(ACTIVE,{**current,'revision':REV,'appearanceRevision':REV,'source':'art-source/ui/'+REV+'/source.json','previousSource':prior['source'],'tool':'tools/equipment-detail-padding.py'})
    manifest=read(ROOT/'resource-manifest.json')
    for r in manifest['resources']:
        if r['path'] in FILES:
            master=ART/'runtime'/r['path'];r.update(sha256=sha(master),source=master.as_posix(),sourceSha256=sha(master))
    save(ROOT/'resource-manifest.json',manifest)
    verify()
def verify():
    reg=read(ART/'source.json');before=read(ART/'before-assets.json');now=inventory()
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    assert read(ACTIVE)['revision']==REV
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'An existing PNG changed'
    for rel in ['assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts','assets/resources/data/equipment-detail-faithful.json']:
        assert sha(ROOT/rel)==sha(ART/'before'/rel),'Shared shell or item reference changed: '+rel
    save(REPORT/'scope.json',{'status':'pass','ownChanged':FILES,'ownAdded':[],'ownDeleted':[],'existingPngsUnchanged':True,
        'otherChangedPreserved':{p:now[p] for p in before if p in now and before[p]!=now[p] and p not in FILES},
        'concurrentAddedPreserved':[p for p in now if p not in before],'concurrentDeleted':[p for p in before if p not in now]})
    print('PASS detail padding sources; existing PNGs, shared shell and reference JSON unchanged')
def compiled():
    module=runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'));fn=module['compiled_current'];fn.__globals__['REPORT']=REPORT;fn()
def http_verify():
    module=runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'));fn=module['http_verify_current'];fn.__globals__['REPORT']=REPORT;fn()
def finalize():
    verify();b=read(REPORT/'browser-validation.json');assert b['status']=='pass' and b['storageUnchanged'] and b['publicReturn'] and not b['logs']
    assert all(r['empty']['snapshot']['design']['padding']=={'top':20,'right':20,'bottom':20,'left':20} for r in b['matrix'])
    assert all(r[k]['close']['h']>=43.999 for r in b['matrix'] for k in ['empty','full'])
    for n in ['compiled-stable.json','compiled-primary.json','http.json']:assert read(REPORT/n)['status']=='pass'
    assert len(read(REPORT/'http.json')['checks'])==160
    shutil.copy2(REPORT/'design-qa.md',ROOT/'design-qa.md')
    summary={'status':'pass','revision':REV,'paddingDesignUnits':20,'canvasWidthRatio':.72,'outerWidth':581,'contentWidth':541,
        'paddingCssAt390':20*280.8/581,'ownChanged':FILES,'ownAdded':[],'ownDeleted':[],'existingPngsUnchanged':True,'generationCalls':0,
        'browser':b,'typecheck':'pass','npmTest':'pass','creatorExit':36,'finishBuild':'pass','httpIdentities':160,'build':read(REPORT/'stable-build.json'),
        'publication':'Staged full build was retained because concurrent world-map TS/JSON advanced; a newer existing main build already contained all nine exact related UI sources and all checked resources. Adopted after 160 HTTP identities, without promoting stale world-map files.',
        'userRealBrowserOrSavesOperated':False,'physicalPhoneTested':False}
    save(REPORT/'final-summary.json',summary);save(ART/'final-summary.json',summary)
    for p in REPORT.iterdir():
        if p.is_file() and p.suffix in ['.json','.md','.png']:OUT.mkdir(parents=True,exist_ok=True);shutil.copy2(p,OUT/p.name)
    for rel in ['tools/equipment-detail-padding.py','docs/'+REV+'.md']:
        p=ART/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    shutil.copy2(ART/'source.json',OUT/'source.json')
    agents=ROOT.parent/'AGENTS.md';old=agents.read_bytes()
    prefix=('Project 装备详情内边距当前为 `equipment-detail-padding-20261114`：用户要求添加一些内边距，四周各20设计单位，541内容置于581外框，整体宽仍72%（390屏外宽280.8/新增每侧约9.67CSSpx），图字按钮等比内收。上下边距计入自动高度，1基本0附加551、1基本3附加794；空附加仍整组隐藏，超长仍滚动，公共返回及透明操作>=44CSSpx，开窗重排保持。仅2既有TS改，0运行增删/0PNG改/0生图API或CLI；公共#f7dfce原素材/关闭图/旧PNG/字体/数据文案与共享124框保持，helper已有manifest条目同步SHA。typecheck/完整npm/Creator36+finish、冻结74TS/31JSON/718并发PNG一致，9相关完整TS/76PNG字体/3JSON、两来源160HTTP通过。独立IAB9539实际320/390/1280、0及3附加/开窗重排/真实公共返回/全存储保持通过error warn0。未操作正式浏览器或真实存档、未测实体手机。equipment-detail-active指同名source，继承compact链；源/docs/reports/outputs同名，before不可覆盖，tools/equipment-detail-padding.py verify/compiled/http_verify复核，旧详情检查转当前。不要为本次回退内边距/空组隐藏/自动高，或修改纸面PNG、其他弹窗和地图人物布局。\n\n').encode('utf-8')
    if not old.startswith(prefix):
        backup=ART/'AGENTS-at-finalize.md'
        if not backup.exists():backup.write_bytes(old)
        agents.write_bytes(prefix+old)
    print('PASS final padding QA, installed identities, screenshots and instructions packaged')
if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify';assert cmd in ['prepare','register','verify','compiled','http_verify','finalize'];globals()[cmd]()

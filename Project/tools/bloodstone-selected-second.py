"""Archive and verify the selected second bloodstone design without changing gameplay data."""
from pathlib import Path
import hashlib, json, shutil, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='bloodstone-upgrade-selected-second-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/BloodstoneUpgradePanel.ts','assets/scripts/PopupSkin.ts','assets/scripts/PopupManager.ts']
ASSET_DIR='assets/resources/art/'+REV
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():
    return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite before snapshot'
    save(ART/'before-assets.json',inventory())
    for rel in OWN+['art-source/ui/bloodstone-upgrade-active.json','art-source/ui/modal-template-active.json','design-qa.md']:
        p=ROOT/rel
        if p.exists():
            d=ART/'before'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,d)
    target=ROOT.parent/'outputs/bloodstone-upgrade-three-designs-20261115/displayed-2.png'
    shutil.copy2(target,ART/'selected-displayed-2.png')
    print('Saved immutable source, active pointers and selected displayed image')
def record():
    own={p:sha(ROOT/p) for p in OWN}
    own.update({p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/ASSET_DIR).rglob('*') if p.is_file()})
    own[ASSET_DIR+'.meta']=sha(ROOT/(ASSET_DIR+'.meta'))
    for rel in own:
        d=ART/'runtime'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,d)
    prior=read(ART/'before/art-source/ui/bloodstone-upgrade-active.json')
    save(ART/'registration.json',{'revision':REV,'selectedDesign':{'path':'selected-displayed-2.png','sha256':sha(ART/'selected-displayed-2.png'),'displayedOrder':2},'previousSource':prior,
        'runtime':own,'newGenerationCalls':0,'apiCalls':0,'cliCalls':0,'assetSources':read(ART/'asset-sources.json'),
        'scope':'Two live stone icons, tier/name comparison, life recovery comparison, quoted yuanbao cost, original blue action. Existing EconomyStore transactions/configuration/save keys unchanged.',
        'sharedModal':{'source':read(ROOT/'art-source/ui/modal-template-active.json'),'sha256':sha(ROOT/'assets/scripts/ModalTemplate.ts'),'unchangedByThisTask':True,'baselineSha256':read(ART/'before-assets.json')['assets/scripts/ModalTemplate.ts'],'concurrentChangePreserved':sha(ROOT/'assets/scripts/ModalTemplate.ts')!=read(ART/'before-assets.json')['assets/scripts/ModalTemplate.ts']},
        'knownConstraints':['Public modal frame/paper/close geometry retained instead of baking the generated full screen','Current original icons and UI font reused; not a pixel-identical raster of generated text']})
    save(ROOT/'art-source/ui/bloodstone-upgrade-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','previousSource':prior})
    verify()
def verify():
    before=read(ART/'before-assets.json');now=inventory();reg=read(ART/'registration.json')
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered runtime changed'
    assert sha(ROOT/'assets/scripts/ModalTemplate.ts')==reg['sharedModal']['sha256'],'Shared modal changed again; recheck latest version'
    for rel in OWN:assert sha(ART/'before'/rel)==before[rel]
    old_png=[p for p in before if p.endswith('.png')]
    assert all(now.get(p)==before[p] for p in old_png),'Existing PNG changed'
    data=['assets/resources/data/economy-config.json','assets/resources/data/recovery-stones.json','assets/resources/data/backpack-catalog.json']
    assert all(now.get(p)==before[p] for p in data),'Runtime map/economy/catalog JSON changed'
    delta={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{p:d for p,d in delta.items() if p in OWN},'concurrentChangedPreservedNotCertified':{p:d for p,d in delta.items() if p not in OWN},'added':sorted(set(now)-set(before)),'removed':sorted(set(before)-set(now)),'baselineFiles':len(before),'oldPNGCount':len(old_png),'oldPNGUnchanged':True,'allRuntimeJSONUnchangedByThisTask':True,'protectedEconomyStoneAndEquipmentJSONUnchanged':True,'sharedModalUnchangedByThisTask':True,'concurrentSharedModalChangePreserved':reg['sharedModal']['concurrentChangePreserved']})
    print('PASS runtime scope, shared modal, '+str(len(old_png))+' existing PNGs and protected gameplay JSON')
def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop'
    sources={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:sources[name.replace('\\','/').split('/')[-1]]=content
    checks={};concurrent_ts={}
    for p in (ROOT/'assets/scripts').rglob('*.ts'):
        content=sources.get(p.name,'').replace('\r\n','\n');current=p.read_text(encoding='utf-8-sig').replace('\r\n','\n');rel=p.relative_to(ROOT).as_posix()
        assert content,'Missing compiled source: '+p.name
        if content!=current:
            assert rel not in OWN+['assets/scripts/ModalTemplate.ts','assets/scripts/EconomyStore.ts','assets/scripts/CharacterAttributes.ts'],'Stale required compiled source: '+p.name
            concurrent_ts[rel]={'currentSha256':sha(p),'compiledSha256':hashlib.sha256(content.encode()).hexdigest()}
        checks[rel]=hashlib.sha256(content.encode()).hexdigest()
    def contains(v,e):
        if v==e:return True
        if isinstance(v,list):return any(contains(x,e) for x in v)
        if isinstance(v,dict):return any(contains(x,e) for x in v.values())
        return False
    imports={p.name:p for p in (build/'assets/resources/import').rglob('*.json')};data={};concurrent_data=[]
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(Path(str(p)+'.meta'))['uuid'];compiled=imports.get(uid+'.json')
        if not compiled or not contains(read(compiled),read(p)):
            assert p.name not in ['economy-config.json','recovery-stones.json','backpack-catalog.json'],'Stale required data: '+str(p)
            concurrent_data.append(p.relative_to(ROOT).as_posix())
        data[p.relative_to(ROOT).as_posix()]=sha(p)
    png={}
    paths=list((ROOT/ASSET_DIR).glob('*.png'))+list((ROOT/'assets/resources/art/backpack/icons').glob('recovery-stone-tier-*.png'))
    paths += [ROOT/'assets/resources/art/bloodstone-upgrade-panel/button-reference-20261105.png',ROOT/'assets/resources/art/npc-modal-approved-20261114/approved.png',ROOT/'assets/resources/art/pickup-feed-transparent/yuanbao.png']
    for p in paths:
        uid=read(Path(str(p)+'.meta'))['uuid'];q=build/'assets/resources/native'/uid[:2]/(uid+'.png')
        assert q.exists() and sha(q)==sha(p),'Compiled PNG mismatch: '+str(p)
        png[q.relative_to(build).as_posix()]=sha(q)
    save(REPORT/'compiled.json',{'status':'pass','build':str(build),'requiredSourceAndGameplayDataMatch':True,'completeTypeScript':checks,'completeJSON':data,'nativePNG':png,'concurrentTypeScriptChangedAfterBuildNotCertified':concurrent_ts,'concurrentJSONChangedAfterBuildNotCertified':concurrent_data})
    print('PASS required sources/gameplay data; inspected '+str(len(checks))+' full TS ('+str(len(concurrent_ts))+' concurrent source updates), '+str(len(data))+' full JSON, '+str(len(png))+' exact native PNG')
def http_verify():
    build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop'
    origin=sys.argv[3] if len(sys.argv)>3 else 'http://127.0.0.1:9400'
    reg=read(REPORT/'compiled.json');paths=['index.html','assets/main/index.js','assets/main/index.js.map']+list(reg['nativePNG'])
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(Path(str(p)+'.meta'))['uuid'];paths.append('assets/resources/import/'+uid[:2]+'/'+uid+'.json')
    results={}
    for rel in paths:
        with urllib.request.urlopen(origin+'/'+rel,timeout=30) as r:content=r.read()
        assert hashlib.sha256(content).hexdigest()==sha(build/rel),'Stale HTTP '+rel
        results[rel]=sha(build/rel)
    save(REPORT/('http-'+origin.rsplit(':',1)[-1]+'.json'),{'status':'pass','origin':origin,'checks':results})
    print('PASS '+str(len(results))+' HTTP SHA '+origin)
def export():
    for p in [ART,REPORT]:shutil.copytree(p,OUT,dirs_exist_ok=True,ignore=shutil.ignore_patterns('isolated-build','build-accepted'))
    save(OUT/'local-build-locations.json',{'acceptedBuild':str(REPORT/'isolated-build/web-desktop'),'rejectedPartialCopy':str(REPORT/'build-accepted'),'primaryBuild':str(ROOT/'build/web-desktop'),'note':'Large local builds remain at their original locations; source, screenshots and verification receipts are mirrored here.'})
    print('Exported '+str(OUT))
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json')
    if active.get('sizingRevision')=='bloodstone-membership-sizing-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify','export'],'Historical writes cannot replace the newer bloodstone sizing'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/bloodstone-membership-sizing.py'),*sys.argv[1:]]))
    if active.get('navigationRevision')=='bloodstone-single-window-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify','export'],'Historical writes cannot replace the newer bloodstone route'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/bloodstone-single-window.py'),*sys.argv[1:]]))
    globals()[sys.argv[1]]()

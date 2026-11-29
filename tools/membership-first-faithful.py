"""Install/verify the exact selected membership raster without changing progression."""
from pathlib import Path
import hashlib, importlib.util, json, shutil, sys, urllib.request
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
REV='membership-first-faithful-20261115'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV;OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MembershipUpgradePanel.ts','assets/scripts/PopupSkin.ts','assets/scripts/PopupManager.ts']
RESOURCE='assets/resources/art/'+REV
ADDED=[RESOURCE+'.meta',RESOURCE+'/reference-atlas.png',RESOURCE+'/reference-atlas.png.meta']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite an immutable before snapshot'
    save(ART/'before-assets.json',inventory())
    for rel in OWN+['assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts','assets/scripts/PopupManager.ts','resource-manifest.json','design-qa.md','art-source/ui/membership-upgrade-active.json']:
        if (ROOT/rel).exists():
            dest=ART/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    REPORT.mkdir(parents=True,exist_ok=True)
    print('Saved immutable source, resource and active baselines')
def install():
    original=ROOT/'art-source/ui/membership-upgrade-three-designs-20261115/displayed-1.png'
    edited=Path(r'D:\Codex\Home\generated_images\01a1db3d-96b5-7950-b393-f8e3fdb4fa9d\exec-35fe77fb-a597-43e7-a2ef-f7971fbe1c56.png')
    selected=ART/'selected';selected.mkdir(parents=True,exist_ok=True)
    for source,name in [(original,'displayed-1-original.png'),(edited,'displayed-1-approved-deletions.png')]:
        dest=selected/name
        if dest.exists():assert sha(dest)==sha(source)
        else:shutil.copyfile(source,dest)
    dest=ROOT/RESOURCE/'reference-atlas.png';dest.parent.mkdir(parents=True,exist_ok=True)
    if dest.exists():assert sha(dest)==sha(edited)
    else:shutil.copyfile(edited,dest)
    spec=importlib.util.spec_from_file_location('original_metadata',ROOT/'tools/equipment-detail-faithful.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    module.metadata(dest.parent,'directory');module.metadata(dest,'image')
    print('Installed original generated PNG bytes; only SpriteFrame selections at runtime')
def record():
    prior=read(ART/'before/art-source/ui/membership-upgrade-active.json');current=read(ROOT/'art-source/ui/membership-upgrade-active.json')
    assert current['revision'] in (prior['revision'],REV),'Protect a newer membership revision'
    runtime={p:sha(ROOT/p) for p in OWN+ADDED}
    for rel in runtime:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'selectedImageOrder':1,'selectedOriginal':'selected/displayed-1-original.png',
        'selectedEdited':'selected/displayed-1-approved-deletions.png','selectedSha256':sha(ART/'selected/displayed-1-approved-deletions.png'),
        'requestedDeletions':['Entire permanent-effect/upgrade-probability line and its flank ornaments','Cost/owned caption only'],
        'generation':{'builtInImageGen':1,'fallbackApi':0,'cli':0,'purpose':'Two localized deletions only; original and edit retained'},
        'runtime':runtime,'ownChanged':OWN,'ownAdded':ADDED,'ownRemoved':[],
        'rendering':'Original reference raster in native SpriteFrames. Only membership modal surface/heading replaced locally; public close lifecycle reused. Dynamic values always bind EconomyStore. Exact matching reference glyphs remain raster, changed values receive native text over source-paper slices.',
        'referenceCanvas':[852,1846],'panelRect':[18,234,817,1231],'closeRect':[373,1494,108,108],
        'rules':'Existing EconomyStore config, transaction, bonus and save keys untouched. No new sample state written.'})
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel in ADDED+[p for p in OWN if p in rows]:
        row={'path':rel,'sha256':sha(ROOT/rel),'source':str(ART/'runtime'/rel),'sourceSha256':sha(ART/'runtime'/rel),'artSource':REV}
        if rel in rows:row['previousSource']=rows[rel]
        rows[rel]=row
    manifest['resources']=sorted(rows.values(),key=lambda x:x['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    save(ROOT/'art-source/ui/membership-upgrade-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','previousSource':prior,'tool':'tools/membership-first-faithful.py'})
    verify()
def verify():
    before=read(ART/'before-assets.json');now=inventory();reg=read(ART/'registration.json')
    assert all(now[p]==h for p,h in reg['runtime'].items()),'Registered membership files changed'
    assert sha(ROOT/(RESOURCE+'/reference-atlas.png'))==reg['selectedSha256']==sha(ART/'selected/displayed-1-approved-deletions.png')
    for rel in OWN:assert sha(ART/'before'/rel)==before[rel],'Before snapshot changed'
    delta={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    assert all(p in now for p in before),'This task deletes no old runtime resources'
    assert not [p for p in delta if p.endswith('.png')],'Old PNG bytes changed'
    assert now['assets/resources/data/economy-config.json']==before['assets/resources/data/economy-config.json'],'Economy configuration changed'
    assert now['assets/scripts/ModalTemplate.ts']==before['assets/scripts/ModalTemplate.ts'],'Do not change common modal surfaces'
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{p:v for p,v in delta.items() if p in OWN},'ownAdded':ADDED,'ownRemoved':[],
        'concurrentChangedPreservedNotCertified':{p:v for p,v in delta.items() if p not in OWN},'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before)-set(ADDED)),
        'baselineFiles':len(before),'oldPngCount':sum(p.endswith('.png') for p in before),'oldPngBytesPreserved':True,'ownRuntimeJsonChanges':0,'economyConfigPreserved':True,'publicModalSourceUnchanged':True})
    print('PASS exact generated atlas bytes, scoped TS, original PNGs, common modal and economy data; concurrent changes recorded')
def compiled():
    verify();build=ROOT/'build/web-desktop';sources={}
    for path in (build/'assets').rglob('*.js.map'):
        d=read(path)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:sources[name.replace('\\','/').split('/')[-1]]=content.replace('\r\n','\n')
    ts={}
    for p in (ROOT/'assets/scripts').rglob('*.ts'):
        assert sources.get(p.name)==p.read_text(encoding='utf-8-sig').replace('\r\n','\n'),'Stale build: '+p.name
        ts[p.relative_to(ROOT).as_posix()]=sha(p)
    def contains(v,e):
        if v==e:return True
        if isinstance(v,list):return any(contains(x,e) for x in v)
        if isinstance(v,dict):return any(contains(x,e) for x in v.values())
        return False
    imports={p.name:p for p in (build/'assets/resources/import').rglob('*.json')};jsons={}
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(Path(str(p)+'.meta'))['uuid'];c=imports.get(uid+'.json');assert c and contains(read(c),read(p)),str(p)
        jsons[p.relative_to(ROOT).as_posix()]=sha(p)
    uid=read(ROOT/(RESOURCE+'/reference-atlas.png.meta'))['uuid'];files=list((build/'assets/resources/native').rglob(uid+'.png'));assert len(files)==1 and sha(files[0])==sha(ROOT/(RESOURCE+'/reference-atlas.png'))
    save(REPORT/'compiled.json',{'status':'pass','fullSourceMatches':ts,'completeJsonMatches':jsons,'nativeAtlas':files[0].relative_to(build).as_posix(),'nativeAtlasSha256':sha(files[0])})
    print('PASS '+str(len(ts))+' complete TS, '+str(len(jsons))+' complete JSON and original native atlas')
def http():
    build=ROOT/'build/web-desktop';proof=read(REPORT/'compiled.json');checks={}
    for rel in ['index.html','assets/main/index.js','assets/main/index.js.map',proof['nativeAtlas']]:
        with urllib.request.urlopen('http://127.0.0.1:9400/'+rel) as response:body=response.read()
        assert hashlib.sha256(body).hexdigest()==sha(build/rel);checks[rel]=sha(build/rel)
    save(REPORT/'http.json',{'status':'pass','origin':'http://127.0.0.1:9400','sha256':checks});print('PASS current primary HTTP source and PNG identity')
def freeze():
    build=ROOT/'build/web-desktop';attempt=1
    while (REPORT/('build-freeze-'+str(attempt))).exists():attempt+=1
    target=REPORT/('build-freeze-'+str(attempt))
    assert 'project-layout' in (build/'index.html').read_text(encoding='utf8'),'Wait for finish-build'
    maps=list((build/'assets').rglob('*.js.map'));mapped={}
    for p in maps:
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:mapped[name.replace('\\','/').split('/')[-1]]=content.replace('\r\n','\n')
    for rel in OWN:assert mapped[Path(rel).name]==(ROOT/rel).read_text(encoding='utf-8-sig').replace('\r\n','\n'),'Current source not yet built: '+rel
    atlas=ROOT/(RESOURCE+'/reference-atlas.png');uid=read(Path(str(atlas)+'.meta'))['uuid']
    native=list((build/'assets/resources/native').rglob(uid+'.png'));assert len(native)==1 and sha(native[0])==sha(atlas),'Wait for native atlas'
    files={p.relative_to(build).as_posix():sha(p) for p in build.rglob('*') if p.is_file()}
    shutil.copytree(build,target)
    assert all((build/p).exists() and sha(build/p)==h and sha(target/p)==h for p,h in files.items()),'Concurrent build changed during copying; keep this failed snapshot as history'
    save(REPORT/'frozen-build.json',{'path':str(target),'port':9606,'fileCount':len(files),'sha256':files,'membershipCompleteSourcesMatched':OWN})
    print('PASS immutable build snapshot: '+str(len(files))+' files')
def freeze_wait():
    import time
    notices=[]
    for attempt in range(16):
        try:
            freeze();save(REPORT/'freeze-wait-history.json',notices);return
        except (AssertionError,KeyError,FileNotFoundError) as error:
            notices.append({'attempt':attempt+1,'notice':str(error)});time.sleep(2)
    save(REPORT/'freeze-wait-history.json',notices);raise RuntimeError('Shared build did not settle during the bounded snapshot attempt')
def frozen():
    verify();proof=read(REPORT/'frozen-build.json');build=Path(proof['path'])
    assert all(sha(build/p)==h for p,h in proof['sha256'].items()),'Immutable build snapshot changed'
    mapped={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:mapped[name.replace('\\','/').split('/')[-1]]=content.replace('\r\n','\n')
    matched=[];later=[]
    for p in (ROOT/'assets/scripts').rglob('*.ts'):
        rel=p.relative_to(ROOT).as_posix();same=mapped.get(p.name)==p.read_text(encoding='utf-8-sig').replace('\r\n','\n')
        if rel in OWN:assert same,'Stale own membership code in snapshot: '+rel
        (matched if same else later).append(rel)
    uid=read(ROOT/(RESOURCE+'/reference-atlas.png.meta'))['uuid'];pngs=list((build/'assets/resources/native').rglob(uid+'.png'))
    assert len(pngs)==1 and sha(pngs[0])==sha(ROOT/(RESOURCE+'/reference-atlas.png'))
    save(REPORT/'frozen-verification.json',{'status':'pass','frozenFilesUnchanged':len(proof['sha256']),'ownCompleteSourcesMatch':OWN,
        'currentCompleteSourceMatches':matched,'laterConcurrentSourcesPreservedNotCertified':later,'nativeAtlas':pngs[0].relative_to(build).as_posix(),'nativeAtlasSha256':sha(pngs[0])})
    print('PASS immutable '+str(len(proof['sha256']))+'-file snapshot, exact own sources and original PNG; later concurrent sources recorded')
def http_own():
    build=ROOT/'build/web-desktop'
    with urllib.request.urlopen('http://127.0.0.1:9400/assets/main/index.js.map') as response:d=json.loads(response.read())
    mapped={name.replace('\\','/').split('/')[-1]:content.replace('\r\n','\n') for name,content in zip(d['sources'],d['sourcesContent']) if content is not None}
    for rel in OWN:assert mapped.get(Path(rel).name)==(ROOT/rel).read_text(encoding='utf-8-sig').replace('\r\n','\n'),'Primary HTTP stale: '+rel
    uid=read(ROOT/(RESOURCE+'/reference-atlas.png.meta'))['uuid'];pngs=list((build/'assets/resources/native').rglob(uid+'.png'));assert len(pngs)==1
    rel=pngs[0].relative_to(build).as_posix()
    with urllib.request.urlopen('http://127.0.0.1:9400/'+rel) as response:body=response.read()
    assert hashlib.sha256(body).hexdigest()==sha(ROOT/(RESOURCE+'/reference-atlas.png'))
    save(REPORT/'primary-http-own.json',{'status':'pass','origin':'http://127.0.0.1:9400','completeOwnSources':{p:sha(ROOT/p) for p in OWN},'nativePng':rel,'pngSha256':hashlib.sha256(body).hexdigest()})
    print('PASS current primary HTTP complete member source and original atlas identity')
def export():
    for source in [ART,REPORT]:shutil.copytree(source,OUT,dirs_exist_ok=True,ignore=shutil.ignore_patterns('build-freeze-*'))
    doc=ROOT/'docs'/(REV+'.txt')
    if doc.exists():shutil.copyfile(doc,OUT/doc.name)
    print('Exported '+str(OUT))
if __name__=='__main__':globals()[sys.argv[1]]()

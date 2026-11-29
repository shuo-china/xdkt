"""Verify the approved Mengzhong landmark crop and smaller destination titles."""
from pathlib import Path
import hashlib, json, shutil, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-region-preview-20261115'
REPORT=ROOT/'reports'/REV
ART=ROOT/'art-source/ui'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/scripts/WorldMapTravelModal.ts']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,value):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}
def selection_method(text):
    return text.split('    public select(id:string,_focus=false){',1)[1].split('    private updateDescription()',1)[0]
def register():
    assert not (ART/'registration.json').exists(),'Never overwrite a registered revision'
    shutil.copytree(REPORT/'before',ART/'before')
    for name in ['before-assets.json','user-before.png','before-390.png']:
        shutil.copyfile(REPORT/name,ART/name)
    runtime={rel:sha(ROOT/rel) for rel in OWN}
    for rel in OWN:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    prior=read(REPORT/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':runtime,
        'ownChanged':OWN,'ownAdded':[],'ownRemoved':[],'generationCalls':0,'pngEdits':0,
        'userChoice':'Keep approved world-map style and focus on Mengzhong castle',
        'cropSource':'art/world-map-approved-main-20261114/reference',
        'nativeCrop':[393,525,441,222],'previewDesignHeight':330,'previewAspect':'441/222',
        'destinationTitleDesignFont':78,'previousTitleDesignFont':90,
        'scope':'Presentation only: region geometry/order, map/footer, modal outer dimensions/close, live wallet, disabled travel and storage preserved.'})
    active=dict(prior);active.update(revision=REV,source=f'art-source/ui/{REV}/registration.json',
        tool='tools/world-map-region-preview.py',previousSource=prior,
        previousRuntimeRevision=read(REPORT/'before/assets/resources/data/mengzhong-world-map.json')['revision'])
    save(ROOT/'art-source/ui/world-map-portrait-active.json',active)
    verify()
def verify():
    reg=read(ART/'registration.json');before=read(REPORT/'before-assets.json')
    now={'assets/'+p:h for p,h in inventory(ROOT/'assets').items()}
    successor=[]
    for rel,h in reg['runtime'].items():
        if now.get(rel)==h:continue
        # A separately registered footer correction inherited this task's selection method.
        # Keep that successor intact while checking our complete method against the immutable source.
        active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
        assert rel==OWN[0] and active.get('revision')=='world-map-footer-rim-match-20261115','Registered source changed'
        latest=read(ROOT/active['source'])
        assert latest['runtime'][rel]==now[rel],'Successor source does not match its registration'
        assert selection_method((ROOT/rel).read_text(encoding='utf8'))==selection_method((ART/'runtime'/rel).read_text(encoding='utf8')),'Landmark selection changed'
        successor.append(rel)
    assert not set(before)-set(now),'Existing runtime assets removed'
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'Existing PNG changed'
    config='assets/resources/data/mengzhong-world-map.json'
    current=read(ROOT/config);expected=read(REPORT/'before'/config)
    if successor:current['revision']=expected['revision']
    assert current==expected,'World-map region/art/travel catalog changed'
    changed={p:{'before':h,'after':now[p]} for p,h in before.items() if now[p]!=h}
    assert all(p in changed for p in OWN)
    save(REPORT/'verification.json',{'status':'pass','ownChanged':{p:{'before':before[p],'after':reg['runtime'][p]} for p in OWN},
        'ownAdded':[],'ownRemoved':[],'unchangedPngs':sum(p.endswith('.png') for p in before),
        'registeredSuccessorFilesWithIdenticalOwnSelectionMethod':successor,
        'registeredSuccessorCurrentHashes':{p:now[p] for p in successor},
        'concurrentChangedPreservedNotCertified':{p:v for p,v in changed.items() if p not in OWN},
        'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before))})
    print('PASS two scoped TS edits, unchanged region/art/travel data and all original PNGs')
def contains(data,value):
    return data==value or isinstance(data,dict) and any(contains(v,value) for v in data.values()) or isinstance(data,list) and any(contains(v,value) for v in data)
def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2]!='primary' else ROOT/'build/web-desktop'
    sources={};rows=[]
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:sources[Path(name).name]=content.replace('\r\n','\n')
        if any(Path(n).name in [Path(rel).name for rel in OWN] for n in d.get('sources',[])):
            for f in [p,Path(str(p)[:-4])]:rows.append({'compiled':f.relative_to(build).as_posix(),'sha256':sha(f)})
    scripts=list((ROOT/'assets/scripts').rglob('*.ts'));later=[]
    concurrent=read(REPORT/'verification.json')['concurrentChangedPreservedNotCertified']
    for p in scripts:
        assert p.name in sources,f'Missing compiled TS: {p}'
        if sources[p.name]!=p.read_text(encoding='utf-8-sig').replace('\r\n','\n'):
            rel=p.relative_to(ROOT).as_posix()
            if rel==OWN[0]:
                assert sources[p.name]==(ART/'runtime'/rel).read_text(encoding='utf8').replace('\r\n','\n'),f'Full own TS differs: {p}'
            else:assert rel not in OWN and rel in concurrent,f'Full TS differs: {p}'
            later.append(rel)
    catalogs=list((ROOT/'assets/resources/data').rglob('*.json'))
    for p in catalogs:
        uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/import').rglob(uid+'.json'))
        expected=read(p)
        if p.name=='mengzhong-world-map.json' and not (len(files)==1 and contains(read(files[0]),expected)):
            assert read(REPORT/'verification.json')['registeredSuccessorFilesWithIdenticalOwnSelectionMethod'],'Unregistered catalog difference'
            expected=read(REPORT/'before/assets/resources/data/mengzhong-world-map.json')
        assert len(files)==1 and contains(read(files[0]),expected),f'Full JSON differs: {p}'
        if p.name=='mengzhong-world-map.json':rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    catalog=read(ROOT/'assets/resources/data/mengzhong-world-map.json')
    resources=[catalog['texture']]+[catalog['appearance'][k] for k in ['atlas','selectedPlaque','portraitControls','bottomClouds','topOrnaments']]+['art/navigation-copper-strip','art/world-map-travel/centipede-preview','art/npc-modal-approved-20261114/approved']
    for resource in resources:
        p=ROOT/'assets/resources'/(resource+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(p),f'PNG differs: {p}'
        rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    rows.insert(0,{'compiled':'index.html','sha256':sha(build/'index.html')})
    name='compiled-primary.json' if build.resolve()==(ROOT/'build/web-desktop').resolve() else 'compiled.json'
    save(REPORT/name,{'status':'pass','build':str(build),'completeOwnTs':2,'matchingCurrentTs':len(scripts)-len(later),
        'concurrentSourceChangedAfterBuildNotCertified':later,'completeJson':len(catalogs),'exactPngs':len(resources),'rows':rows})
    print(f'PASS two own complete TS, {len(scripts)-len(later)} current TS, {len(catalogs)} complete JSON, {len(resources)} exact PNGs; later concurrent TS: {len(later)}')
def http_verify():
    origin=sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:9400/'
    primary=':9400' in origin;doc=read(REPORT/('compiled-primary.json' if primary else 'compiled.json'));rows=[]
    for row in doc['rows']:
        url=origin.rstrip('/')+'/'+row['compiled'];data=urllib.request.urlopen(url).read()
        assert hashlib.sha256(data).hexdigest()==row['sha256'],url;rows.append(url)
    save(REPORT/('http-primary.json' if primary else 'http.json'),{'status':'pass','origin':origin,'urls':rows})
    print(f'PASS {len(rows)} HTTP HTML/JS/map/JSON/PNG identities')
def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/'build-accepted'
    assert not dest.exists(),'Never overwrite a frozen build'
    hashes=inventory(source);shutil.copytree(source,dest)
    assert inventory(dest)==hashes,'Source changed during copy; retain candidate for diagnosis'
    assert inventory(source)==hashes,'Source changed after copy; retain candidate for diagnosis'
    save(REPORT/'frozen-build.json',{'status':'pass','path':str(dest),'files':hashes})
    print(f'PASS frozen build, {len(hashes)} files')
def finish():
    verify()
    for name in ['browser-result.json','primary-browser.json','frozen-build.json','compiled-primary.json','compiled.json','http-primary.json','http.json']:
        assert read(REPORT/name)['status']=='pass',name
    browser=read(REPORT/'browser-result.json');assert len(browser['results'])==9
    assert all(not row['errors'] and not row['warnings'] for row in browser['results'])
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'ownChanged':OWN,'runtimeAdded':0,'runtimeRemoved':0,
        'pngEdits':0,'generationCalls':0,'titleFontReductionPercent':100*(1-78/90),'nativeCrop':[393,525,441,222],
        'panelSizeUnchanged':[928,1120],'closeSizeCssPx':52,'closeGapCssPx':14,'mapAndStoragePreserved':True,
        'validation':['typecheck','complete npm test','Creator success via build.ps1 and finish-build','compiled TS/JSON/PNG and HTTP identities',
            'nine viewport/DPR cases, 72 real region clicks, layout reset, confirm/close/Escape, drag/zoom/resize/reopen/reload and full storage',
            'independent primary 390/1280 browser checks and live resize'],
        'concurrentWork':'Other UI source changes retained and reported; their complete workflows are outside this task.',
        'userBrowserOrRealSaveAccessed':False,'physicalPhoneTested':False})
    for dest in [ART/'qa',ROOT/'docs'/REV,OUT]:
        dest.mkdir(parents=True,exist_ok=True)
        for p in REPORT.iterdir():
            if p.is_file():shutil.copyfile(p,dest/p.name)
    target=ART/'tools';target.mkdir(exist_ok=True)
    shutil.copyfile(Path(__file__),target/Path(__file__).name)
    print('PASS source, QA and output records finalized; immutable before retained')
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    if active.get('revision') in ['world-map-footer-rim-match-20261115','world-map-individual-previews-20261115']:
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore a duplicate footer border'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-footer-rim-match.py')]+sys.argv[1:],check=True)
    else:globals()[sys.argv[1]]()


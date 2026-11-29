"""Verify the proportional map/footer and compact destination dialog without reinstalling history."""
from pathlib import Path
import hashlib, json, shutil, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-proportional-footer-20261115'
REPORT=ROOT/'reports'/REV
ART=ROOT/'art-source/ui'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/scripts/WorldMapTravelModal.ts','assets/resources/data/mengzhong-world-map.json']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,value):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}
def register():
    assert not (ART/'registration.json').exists(),'Keep registered versions immutable'
    ART.mkdir(parents=True,exist_ok=True)
    shutil.copytree(REPORT/'before',ART/'before')
    shutil.copyfile(REPORT/'user-before.png',ART/'user-before.png')
    runtime={p:sha(ROOT/p) for p in OWN}
    for rel in OWN:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    prior=read(ART/'before/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,
        'previousRuntimeRevision':read(ART/'before/mengzhong-world-map.json')['revision'],
        'runtime':runtime,'ownChanged':OWN,'ownAdded':[],'ownRemoved':[],
        'imageGenerationCalls':0,'artworkEdits':0,
        'behavior':'Native map/cloud aspect ratio; centered card in tall viewports; footer shares map width; travel panel <=76% screen width and <=360 CSS px; 52px panel-attached close.',
        'unchanged':'Region geometry/order/artwork, disabled travel, live balances, gameplay and storage.'})
    active={'revision':REV,'source':f'art-source/ui/{REV}/registration.json','tool':'tools/world-map-proportional-footer.py','previousSource':prior}
    save(ROOT/'art-source/ui/world-map-portrait-active.json',active)
    manifest=read(ROOT/'resource-manifest.json')
    for row in manifest['resources']:
        if row['path']==OWN[2]:
            previous=dict(row);row.update(sha256=runtime[OWN[2]],source=str(ART/'runtime'/OWN[2]),sourceSha256=runtime[OWN[2]],artSource=REV,previousSource=previous)
    save(ROOT/'resource-manifest.json',manifest)
    verify()
def verify():
    reg=read(ART/'registration.json');before=read(ART/'before/runtime-sha256.json');now=inventory(ROOT/'assets');now={'assets/'+p:h for p,h in now.items()}
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered source changed'
    expected=read(ART/'before/mengzhong-world-map.json');expected['revision']=REV
    assert expected==read(ROOT/OWN[2]),'Region/art/travel configuration changed'
    assert not any(now.get(p)!=h for p,h in before.items() if p.endswith('.png')),'Existing PNG changed'
    assert not set(before)-set(now),'Existing assets removed'
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    assert {r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}[OWN[2]]['sha256']==reg['runtime'][OWN[2]]
    save(REPORT/'verification.json',{'status':'pass','baselineFiles':len(before),'ownChanged':{p:changed[p] for p in OWN},'ownAdded':[],'ownRemoved':[],
        'unchangedPngCount':sum(p.endswith('.png') for p in before),'concurrentChangedPreservedNotCertified':{p:v for p,v in changed.items() if p not in OWN},'concurrentAddedPreserved':sorted(set(now)-set(before))})
    print('PASS three scoped runtime edits, unchanged original PNGs/region configuration, concurrent edits preserved')
def contains(data,value):
    return data==value or isinstance(data,dict) and any(contains(v,value) for v in data.values()) or isinstance(data,list) and any(contains(v,value) for v in data)
def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2]!='primary' else ROOT/'build/web-desktop'
    rows=[];sources={}
    for p in (build/'assets').rglob('*.js.map'):
        data=read(p)
        for name,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:sources[Path(name).name]=content.replace('\r\n','\n')
        if any(Path(n).name in [Path(p).name for p in OWN[:2]] for n in data.get('sources',[])):
            js=Path(str(p)[:-4]);rows.append({'compiled':js.relative_to(build).as_posix(),'sha256':sha(js)})
    scripts=list((ROOT/'assets/scripts').glob('*.ts'))
    mismatches=[]
    concurrent=read(REPORT/'verification.json')['concurrentChangedPreservedNotCertified']
    for p in scripts:
        assert p.name in sources,f'Missing compiled TS: {p}'
        if sources[p.name]!=p.read_text(encoding='utf-8-sig').replace('\r\n','\n'):
            rel=p.relative_to(ROOT).as_posix()
            assert rel not in OWN and rel in concurrent,f'Full TS differs: {p}'
            mismatches.append(rel)
    for rel in OWN[:2]:assert sources[Path(rel).name]==(ROOT/rel).read_text(encoding='utf-8-sig').replace('\r\n','\n'),rel
    catalogs=list((ROOT/'assets/resources/data').rglob('*.json'))
    for p in catalogs:
        uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/import').rglob(uid+'.json'))
        assert len(files)==1 and contains(read(files[0]),read(p)),f'Full JSON differs: {p}'
        if p==ROOT/OWN[2]:rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    catalog=read(ROOT/OWN[2]);resources=[catalog['texture']]+[catalog['appearance'][k] for k in ['atlas','selectedPlaque','portraitControls','bottomClouds','topOrnaments']]+['art/navigation-copper-strip','art/world-map-travel/centipede-preview','art/npc-modal-approved-20261114/approved']
    for resource in resources:
        p=ROOT/'assets/resources'/(resource+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(p),f'PNG differs: {p}'
        rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    name='compiled-primary.json' if build.resolve()==(ROOT/'build/web-desktop').resolve() else 'compiled.json'
    save(REPORT/name,{'status':'pass','build':str(build),'ownCompleteTs':2,'matchingCurrentTs':len(scripts)-len(mismatches),'concurrentSourceChangedAfterBuildNotCertified':mismatches,'completeJson':len(catalogs),'pngs':len(resources),'rows':rows})
    print(f'PASS 2 own complete TS, {len(scripts)-len(mismatches)} current TS, {len(catalogs)} complete JSON, {len(resources)} exact PNGs; concurrent later TS changes: {len(mismatches)}')
def http_verify():
    rows=[];origin=sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:9400/'
    primary=':9400' in origin
    for row in read(REPORT/('compiled-primary.json' if primary else 'compiled.json'))['rows']:
        url=origin.rstrip('/')+'/'+row['compiled'];data=urllib.request.urlopen(url).read()
        assert hashlib.sha256(data).hexdigest()==row['sha256'],url;rows.append(url)
    save(REPORT/('http-primary.json' if primary else 'http.json'),{'status':'pass','origin':origin,'urls':rows});print(f'PASS {len(rows)} served JS/JSON/PNG SHA identities')
def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/'build-accepted'
    assert not dest.exists(),'Never overwrite a frozen build'
    hashes=inventory(source);save(REPORT/'snapshot-captured-files.json',hashes);shutil.copytree(source,dest)
    assert inventory(dest)==hashes,'Shared build changed while copying; preserve candidate for diagnosis'
    save(REPORT/'frozen-build.json',{'path':str(dest),'files':hashes})
    print(f'PASS frozen build {len(hashes)} files')
def finish():
    verify()
    browser=read(REPORT/'browser-result.json');primary=read(REPORT/'primary-browser.json')
    assert browser['status']==primary['status']=='pass' and len(browser['results'])==9
    assert all(read(REPORT/p)['status']=='pass' for p in ['compiled.json','compiled-primary.json','http.json','http-primary.json'])
    summary={'status':'pass','revision':REV,'runtimeChanged':OWN,'runtimeAdded':[],'runtimeRemoved':[],
        'pngsModified':0,'generationCalls':0,'nativeCloudTailSourcePixels':90,
        'mapColumnMaxCssPx':480,'footerSharesMapWidth':True,'tallWindowCardCentered':True,
        'modalMaxCssPx':360,'modalMaxViewportWidthRatio':.76,'modal390CssPx':296.4,'closeCssPx':52,
        'validation':['typecheck','complete npm test','Creator exit 36 and finish-build','compiled own complete TS/complete JSON/exact PNG identities','HTTP JS/JSON/PNG identities on 9400 and isolated 9599','9 viewport/DPR cases and 72 real region taps','live resize, drag/zoom, confirm, close/Escape, reopen, reload, unchanged storage','9400 independent desktop/mobile smoke'],
        'originalPngCountUnchanged':read(REPORT/'verification.json')['unchangedPngCount'],
        'userBrowserOrRealSaveAccessed':False,'physicalPhoneTested':False,
        'concurrentWork':'Other UI TS changes preserved and recorded, outside this task certification.',
        'screenshots':['primary-map-390.png','primary-modal-390.png','primary-map-2560.png','primary-modal-2560.png']}
    save(REPORT/'summary.json',summary)
    save(REPORT/'qa-history-notices.json',{'retainedHistory':[
        'Initial test bounds included descendants outside viewport masks; corrected to node own UI corners.',
        'Initial resize test assumed the scrollable map title was fixed; only initial title visibility is required. Map/footer and live dialog bounds remain asserted after resize.',
        'Concurrent public rebuilds temporarily removed application.js; initial browser load and primary compilation attempts failed. Later independent/main compiled, HTTP and browser checks passed.',
        'Initial full-copy source recheck changed during concurrent rebuild. Candidate was retained, then independently verified for both own complete TS, all 31 JSON, nine exact PNGs, HTTP identity and the final browser suite. No initial full-file freeze pass is claimed.',
        'Earlier local QA runs reported ERR_NO_BUFFER_SPACE and ERR_CONNECTION_REFUSED under the per-request threaded/logging Python static server. It was replaced by quiet async Node serving; the final suite also uses a fresh Chrome process per case.',
        'Existing Creator plugin build-version and compression configuration messages are not changed by this task.'
    ]})
    for dest in [ART/'qa',ROOT/'docs'/REV,OUT]:
        dest.mkdir(parents=True,exist_ok=True)
        for p in REPORT.iterdir():
            if p.is_file():shutil.copyfile(p,dest/p.name)
    for p in ['world-map-proportional-footer.py','world-map-proportional-footer-test.cjs','world-map-proportional-footer-serve.cjs']:
        dest=ART/'tools'/p;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/'tools'/p,dest)
    print('PASS finalized source/QA/output records; original before files retained')
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    if active.get('revision') in ['world-map-footer-rim-match-20261115','world-map-individual-previews-20261115']:
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active single footer rim'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-footer-rim-match.py')]+sys.argv[1:]))
    if active.get('revision')=='world-map-region-preview-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-region-preview.py')]+sys.argv[1:],check=True)
    else:globals()[sys.argv[1]]()

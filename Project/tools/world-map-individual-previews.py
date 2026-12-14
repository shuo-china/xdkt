"""Install and verify eight independently generated destination preview illustrations."""
from pathlib import Path
import copy, hashlib, json, shutil, sys, urllib.request, uuid

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-individual-previews-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
FOLDER='assets/resources/art/'+REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/scripts/WorldMapTravelModal.ts','assets/resources/data/mengzhong-world-map.json']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,value):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}
def install():
    from PIL import Image
    assert not (ROOT/FOLDER).exists(),'Never overwrite installed images'
    specs=read(ART/'prompts.json');ids=[s['id'] for s in specs]
    catalog=read(ROOT/OWN[2]);visible=[r['id'] for r in catalog['regions'] if r['visible']]
    assert len(ids)==8 and set(ids)==set(visible)
    base=read(ROOT/'assets/resources/art/world-map-travel/centipede-preview.png.meta')
    (ROOT/FOLDER).mkdir()
    directory=read(ROOT/'assets/resources/art/world-map-travel.meta');directory['uuid']=str(uuid.uuid4());save(ROOT/(FOLDER+'.meta'),directory)
    rows=[]
    for spec in specs:
        name=spec['id'];src=ART/'originals'/(name+'.png');assert src.is_file(),name
        w,h=Image.open(src).size;assert w>=1000 and 2.2<w/h<2.6,(name,w,h)
        dest=ROOT/FOLDER/(name+'.png');shutil.copyfile(src,dest)
        meta=copy.deepcopy(base);old=meta['uuid'];uid=str(uuid.uuid4())
        def replace(value):
            if isinstance(value,str):return value.replace(old,uid)
            if isinstance(value,list):return [replace(v) for v in value]
            if isinstance(value,dict):return {k:replace(v) for k,v in value.items()}
            return value
        meta=replace(meta);meta['subMetas']['6c48a']['displayName']=name;save(str(dest)+'.meta',meta)
        rows.append({'id':name,'name':spec['name'],'original':src.relative_to(ROOT).as_posix(),
            'runtime':dest.relative_to(ROOT).as_posix(),'sha256':sha(dest),'size':[w,h],'route':'built-in image_gen'})
    catalog['revision']=REV;catalog['appearance']['regionPreviews']={r['id']:'art/'+REV+'/'+r['id'] for r in rows}
    save(ROOT/OWN[2],catalog);save(ART/'images.json',rows)
    print('PASS installed eight original PNGs and catalog paths; no pixel edits')
def register():
    assert not (ART/'registration.json').exists(),'Keep registered versions immutable'
    shutil.copytree(REPORT/'before',ART/'before');shutil.copyfile(REPORT/'before-assets.json',ART/'before-assets.json')
    added=[FOLDER+'.meta']+[FOLDER+'/'+s['id']+'.png'+suffix for s in read(ART/'prompts.json') for suffix in ['', '.meta']]
    runtime={rel:sha(ROOT/rel) for rel in OWN+added}
    for rel in runtime:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    prior=read(REPORT/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':runtime,'ownChanged':OWN,'ownAdded':added,
        'ownRemoved':[],'imageGenerationCalls':8,'generationRoute':'built-in image_gen only','pngEdits':0,
        'scope':'Eight standalone no-text region illustrations, full native aspect fit. Preserve 78px titles, 928x1120 outer panel, compact limits, attached 52px close, disabled travel/live balances, region geometry/order, map/footer and storage.',
        'images':read(ART/'images.json')})
    save(ROOT/'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/registration.json',
        'tool':'tools/world-map-individual-previews.py','previousSource':prior})
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel in [OWN[2]]+added:
        row={'path':rel,'sha256':runtime[rel],'source':str(ART/'runtime'/rel),'sourceSha256':runtime[rel],'artSource':REV}
        if rel in rows:row['previousSource']=rows[rel]
        rows[rel]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows)
    save(ROOT/'resource-manifest.json',manifest);verify()
def verify():
    reg=read(ART/'registration.json');before=read(REPORT/'before-assets.json');now={'assets/'+p:h for p,h in inventory(ROOT/'assets').items()}
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered runtime changed'
    assert not set(before)-set(now),'Existing runtime assets removed'
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'Original PNG changed'
    assert len({row['sha256'] for row in reg['images']})==8,'Images must be distinct'
    for row in reg['images']:assert sha(ROOT/row['original'])==now[row['runtime']],'Generated original differs from runtime'
    current=read(ROOT/OWN[2]);expected=read(REPORT/'before'/OWN[2]);expected['revision']=REV;expected['appearance']['regionPreviews']=current['appearance']['regionPreviews']
    assert current==expected,'Region/art/travel configuration changed'
    assert set(current['appearance']['regionPreviews'])=={r['id'] for r in current['regions'] if r['visible']}
    manifest={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    for rel in [OWN[2]]+reg['ownAdded']:assert manifest[rel]['sha256']==now[rel]
    changed={p:{'before':h,'after':now[p]} for p,h in before.items() if now[p]!=h}
    save(REPORT/'verification.json',{'status':'pass','ownChanged':{p:changed[p] for p in OWN},'ownAdded':reg['ownAdded'],'ownRemoved':[],
        'unchangedOriginalPngs':sum(p.endswith('.png') for p in before),'newIndependentPngs':8,
        'concurrentChangedPreservedNotCertified':{p:v for p,v in changed.items() if p not in OWN},
        'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before)-set(reg['ownAdded']))})
    print('PASS three existing runtime edits, eight new PNGs/metadata, all prior PNGs and map/gameplay rules retained')
def contains(data,value):
    return data==value or isinstance(data,dict) and any(contains(v,value) for v in data.values()) or isinstance(data,list) and any(contains(v,value) for v in data)
def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2]!='primary' else ROOT/'build/web-desktop'
    sources={};rows=[]
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:sources[Path(name).name]=content.replace('\r\n','\n')
        if any(Path(n).name in [Path(r).name for r in OWN[:2]] for n in d.get('sources',[])):
            for f in [p,Path(str(p)[:-4])]:rows.append({'compiled':f.relative_to(build).as_posix(),'sha256':sha(f)})
    scripts=list((ROOT/'assets/scripts').rglob('*.ts'));later=[];concurrent=read(REPORT/'verification.json')['concurrentChangedPreservedNotCertified']
    for p in scripts:
        assert p.name in sources,f'Missing compiled TS: {p}'
        if sources[p.name]!=p.read_text(encoding='utf-8-sig').replace('\r\n','\n'):
            rel=p.relative_to(ROOT).as_posix();assert rel not in OWN and rel in concurrent,f'Full TS differs: {p}';later.append(rel)
    catalogs=list((ROOT/'assets/resources/data').rglob('*.json'));later_json=[]
    for p in catalogs:
        uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/import').rglob(uid+'.json'))
        if not (len(files)==1 and contains(read(files[0]),read(p))):
            rel=p.relative_to(ROOT).as_posix()
            assert len(files)==1 and rel not in OWN and rel in concurrent,f'Complete JSON differs: {p}'
            later_json.append(rel)
        if p.name=='mengzhong-world-map.json':rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    cat=read(ROOT/OWN[2]);resources=[cat['texture']]+[cat['appearance'][k] for k in ['atlas','selectedPlaque','portraitControls','bottomClouds','topOrnaments']]+['art/navigation-copper-strip','art/npc-modal-approved-20261114/approved']+list(cat['appearance']['regionPreviews'].values())
    for resource in resources:
        p=ROOT/'assets/resources'/(resource+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(p),f'PNG differs: {p}'
        rows.append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    rows.insert(0,{'compiled':'index.html','sha256':sha(build/'index.html')})
    name='compiled-primary.json' if build.resolve()==(ROOT/'build/web-desktop').resolve() else 'compiled.json'
    save(REPORT/name,{'status':'pass','build':str(build),'ownCompleteTs':2,'matchingCurrentTs':len(scripts)-len(later),
        'laterConcurrentTsNotCertified':later,'matchingCurrentJson':len(catalogs)-len(later_json),
        'laterConcurrentJsonNotCertified':later_json,'ownCompleteJson':1,'exactPngs':len(resources),'rows':rows})
    print(f'PASS two own complete TS, {len(scripts)-len(later)} current TS, own complete catalog / {len(catalogs)-len(later_json)} current JSON, {len(resources)} exact PNGs')
def http_verify():
    origin=sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:9400/';primary=':9400' in origin;rows=[]
    for row in read(REPORT/('compiled-primary.json' if primary else 'compiled.json'))['rows']:
        url=origin.rstrip('/')+'/'+row['compiled'];data=urllib.request.urlopen(url).read();assert hashlib.sha256(data).hexdigest()==row['sha256'],url;rows.append(url)
    save(REPORT/('http-primary.json' if primary else 'http.json'),{'status':'pass','origin':origin,'urls':rows})
    print(f'PASS {len(rows)} HTTP HTML/JS/map/JSON/PNG identities')
def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/'build-accepted';assert not dest.exists(),'Preserve frozen candidates'
    files=inventory(source);shutil.copytree(source,dest)
    assert inventory(dest)==files==inventory(source),'Shared build changed while copying; retain failed candidate'
    save(REPORT/'frozen-build.json',{'status':'pass','path':str(dest),'files':files});print('PASS frozen build',len(files),'files')
def finish():
    verify()
    for name in ['compiled-primary.json','compiled.json','http-primary.json','http.json','browser-result.json','primary-browser.json','frozen-build.json']:
        assert read(REPORT/name)['status']=='pass',name
    browser=read(REPORT/'browser-result.json');primary=read(REPORT/'primary-browser.json')
    assert len(browser['results'])==9 and len(primary['results'])==2
    assert all(not r['errors'] and not r['warnings'] for r in browser['results']+primary['results'])
    assert read(ART/'generation-receipts.json')['successes']==8
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'runtimeChanged':OWN,'runtimeAdded':read(ART/'registration.json')['ownAdded'],
        'runtimeRemoved':[],'newPngs':8,'existingPngEdits':0,'builtInGenerationCalls':8,'apiOrCliCalls':0,
        'fullNativeAspectFit':True,'unchangedPanelDesignSize':[928,1120],'titleDesignSize':78,'travelDisabled':True,
        'unchangedOriginalPngs':read(REPORT/'verification.json')['unchangedOriginalPngs'],
        'validation':['typecheck','complete npm test','Creator exit-36 gate and finish-build','both complete own TS, complete catalogs and exact PNG identities',
            '20 HTTP identities on primary and isolated origins','nine viewport/DPR cases and 72 real region clicks',
            'primary 390/1280 and 16 real region clicks','eight matching native PNG identities/full images/aspect, confirm/close/Escape/drag/zoom/resize/reopen/reload and full storage'],
        'concurrentWork':'Other UI modifications retained and recorded, outside this task workflow certification.',
        'userBrowserOrRealSaveAccessed':False,'physicalPhoneTested':False})
    for dest in [ART/'qa',ROOT/'docs'/REV,OUT]:
        dest.mkdir(parents=True,exist_ok=True)
        for p in REPORT.iterdir():
            if p.is_file():shutil.copyfile(p,dest/p.name)
        for name in ['prompts.json','generation-receipts.json','images.json']:shutil.copyfile(ART/name,dest/name)
    for row in read(ART/'images.json'):
        dest=OUT/'originals'/Path(row['original']).name;dest.parent.mkdir(exist_ok=True)
        if dest.exists():assert sha(dest)==row['sha256'],'Never overwrite an original'
        else:shutil.copyfile(ROOT/row['original'],dest)
    target=ART/'tools';target.mkdir(exist_ok=True);shutil.copyfile(Path(__file__),target/Path(__file__).name)
    print('PASS source, QA, documentation and output records finalized')
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    globals()[sys.argv[1]]()

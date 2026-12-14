"""Verify the natural forest landmark and its matching independent destination preview."""
from pathlib import Path
import hashlib, importlib.util, json, shutil, sys

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-forest-identity-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/resources/data/mengzhong-world-map.json']
DEPENDENCY='assets/scripts/WorldMapTravelModal.ts'
FOLDER='assets/resources/art/'+REV
ADDED=[FOLDER+'.meta']+[FOLDER+'/'+name+'.png'+suffix for name in ['map','preview'] for suffix in ['', '.meta']]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,value):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}
def register():
    assert not (ART/'registration.json').exists(),'Keep registrations immutable'
    shutil.copytree(REPORT/'before',ART/'before');shutil.copyfile(REPORT/'before-assets.json',ART/'before-assets.json')
    runtime={rel:sha(ROOT/rel) for rel in OWN+ADDED}
    for rel in runtime:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    prior=read(REPORT/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':runtime,'ownChanged':OWN,'ownAdded':ADDED,'ownRemoved':[],
        'dependencyUnchanged':{DEPENDENCY:sha(ROOT/DEPENDENCY)},'imageGenerationCalls':2,'route':'built-in image_gen','apiOrCliCalls':0,'existingPngEdits':0,
        'mapUse':'Only native source rectangle [25,365,390,258] from the generated full-map edit is shown over the existing map; all other source areas are unused.',
        'forestIdentity':'Natural trees, grass clearing, woodland path and creek. No portal, horns, temple, guardians or formal stairs.',
        'preserved':'Original map PNG and outside-region rendering; Woma and seven other previews, all region geometry/order, modal, footer, disabled travel, balances and storage.'})
    save(ROOT/'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/registration.json',
        'tool':'tools/world-map-forest-identity.py','previousSource':prior})
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel in [OWN[1]]+ADDED:
        row={'path':rel,'sha256':runtime[rel],'source':str(ART/'runtime'/rel),'sourceSha256':runtime[rel],'artSource':REV}
        if rel in rows:row['previousSource']=rows[rel]
        rows[rel]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    verify()
def verify():
    reg=read(ART/'registration.json');before=read(REPORT/'before-assets.json');now={'assets/'+p:h for p,h in inventory(ROOT/'assets').items()}
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered runtime changed'
    assert all(now.get(p)==h for p,h in reg['dependencyUnchanged'].items()),'Destination modal changed'
    assert not set(before)-set(now),'Existing runtime assets removed'
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'Original PNG changed'
    for name in ['map','preview']:assert sha(ART/'originals'/(name+'.png'))==now[FOLDER+'/'+name+'.png']
    expected=read(REPORT/'before'/OWN[1]);expected['revision']=REV
    expected['appearance']['forestCorrection']={'texture':'art/'+REV+'/map','rect':[25,365,390,258]}
    expected['appearance']['regionPreviews']['newborn-forest']='art/'+REV+'/preview'
    assert read(ROOT/OWN[1])==expected,'Non-forest region/art/travel configuration changed'
    changed={p:{'before':h,'after':now[p]} for p,h in before.items() if now[p]!=h}
    manifest={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    for rel in [OWN[1]]+ADDED:assert manifest[rel]['sha256']==now[rel]
    save(REPORT/'verification.json',{'status':'pass','ownChanged':{p:changed[p] for p in OWN},'ownAdded':ADDED,'ownRemoved':[],
        'unchangedOriginalPngs':sum(p.endswith('.png') for p in before),'sevenOtherPreviewsAndModalUnchanged':True,
        'concurrentChangedPreservedNotCertified':{p:v for p,v in changed.items() if p not in OWN},
        'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before)-set(ADDED))})
    print('PASS forest-only TS/catalog edits, two original generated PNGs, all previous PNGs/seven other previews/modal retained')
def previous_checks():
    spec=importlib.util.spec_from_file_location('preview_checks',ROOT/'tools/world-map-individual-previews.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    m.REV=REV;m.ART=ART;m.REPORT=REPORT;m.OUT=OUT;m.OWN=[OWN[0],DEPENDENCY,OWN[1]];m.verify=verify;m.print=lambda *args,**kwargs:None
    return m
def compiled():
    m=previous_checks();m.compiled();primary=len(sys.argv)<3 or sys.argv[2]=='primary' or Path(sys.argv[2]).resolve()==(ROOT/'build/web-desktop').resolve()
    p=REPORT/('compiled-primary.json' if primary else 'compiled.json');result=read(p);build=Path(result['build'])
    image=ROOT/FOLDER/'map.png';uid=read(str(image)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
    assert len(files)==1 and sha(files[0])==sha(image),'Forest map source PNG differs'
    result['rows'].append({'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    result.update(ownCompleteTs=1,unchangedDependencyCompleteTs=1,exactPngs=result['exactPngs']+1);save(p,result)
    print(f"PASS one own complete TS / one modal dependency, {result['matchingCurrentTs']} current TS, own complete catalog / {result['matchingCurrentJson']} current JSON, {result['exactPngs']} exact PNGs")
def http_verify():
    previous_checks().http_verify();print('PASS 21 HTTP HTML/JS/map/JSON/PNG identities')
def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/(sys.argv[2] if len(sys.argv)>2 else 'build-accepted')
    assert not dest.exists(),'Preserve every snapshot candidate'
    files=inventory(source);shutil.copytree(source,dest)
    copied=inventory(dest);after=inventory(source);ok=copied==files==after
    save(REPORT/('snapshot-'+dest.name+'.json'),{'status':'pass' if ok else 'source-changed','path':str(dest),
        'capturedFiles':len(files),'copiedMatchesCaptured':copied==files,'sourceRemainedStable':after==files})
    assert ok,'Shared build changed while copying; retain failed candidate'
    save(REPORT/'frozen-build.json',{'status':'pass','path':str(dest),'files':files});print('PASS immutable current build snapshot',len(files),'files')
def finish():
    verify()
    for name in ['compiled-primary.json','compiled.json','http-primary.json','http.json','browser-result.json','primary-browser.json','forest-gpu-scope.json','frozen-build.json']:
        assert read(REPORT/name)['status']=='pass',name
    browser=read(REPORT/'browser-result.json');primary=read(REPORT/'primary-browser.json')
    assert len(browser['results'])==9 and len(primary['results'])==2
    assert all(not r['errors'] and not r['warnings'] for r in browser['results']+primary['results'])
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'runtimeChanged':OWN,'runtimeAdded':ADDED,'runtimeRemoved':[],
        'builtInImageGenerationCalls':2,'apiOrCliCalls':0,'oldPngEdits':0,'unchangedOriginalPngs':read(REPORT/'verification.json')['unchangedOriginalPngs'],
        'scope':'Natural forest landmark and matching standalone preview. Woma retains its green temple entrance.',
        'validation':['typecheck','complete npm test','Creator exit 36 and finish-build','compiled/HTTP identities','nine viewport/DPR cases and 72 real region clicks',
            'primary two sizes / 16 real region clicks','native aspect, full preview, unchanged wallet/storage, controls, resize/drag/zoom/reopen/reload','GPU changes confined to forest crop'],
        'userBrowserOrRealSaveAccessed':False,'physicalPhoneTested':False,'concurrentWork':'Preserved and recorded; not fully certified by this scope.'})
    for dest in [ART/'qa',ROOT/'docs'/REV,OUT]:
        dest.mkdir(parents=True,exist_ok=True)
        for p in REPORT.iterdir():
            if p.is_file():shutil.copyfile(p,dest/p.name)
        for name in ['prompts.json','generation-receipts.json']:shutil.copyfile(ART/name,dest/name)
    for name in ['map','preview']:
        dest=OUT/'originals'/(name+'.png');dest.parent.mkdir(exist_ok=True)
        if dest.exists():assert sha(dest)==sha(ART/'originals'/(name+'.png'))
        else:shutil.copyfile(ART/'originals'/(name+'.png'),dest)
    target=ART/'tools';target.mkdir(exist_ok=True);shutil.copyfile(Path(__file__),target/Path(__file__).name)
    print('PASS finalized forest source, unchanged before snapshots, QA and output records')
if __name__=='__main__':globals()[sys.argv[1]]()

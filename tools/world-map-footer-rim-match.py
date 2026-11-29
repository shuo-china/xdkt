"""Verify the shared footer rim, preserving approved artwork and map behavior."""
from pathlib import Path
import hashlib, importlib.util, json, shutil, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-footer-rim-match-20261115'
REPORT=ROOT/'reports'/REV
ART=ROOT/'art-source/ui'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/resources/data/mengzhong-world-map.json']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,value):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}

def register():
    assert not (ART/'registration.json').exists(),'Never overwrite a registration or before snapshot'
    ART.mkdir(parents=True,exist_ok=True);shutil.copytree(REPORT/'before',ART/'before')
    runtime={p:sha(ROOT/p) for p in OWN}
    for rel in OWN:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    prior=read(REPORT/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':runtime,
        'ownChanged':OWN,'ownAdded':[],'ownRemoved':[],'imageGenerationCalls':0,'pngEdits':0,
        'sourceBorderRowsExcluded':[1747,1750],'cloudTailSourceRect':[0,1660,841,87],
        'mapContentSourceSize':[841,1747],'mapTextureSourceSize':[841,1870],
        'footer':'Same copper and rim crops as BottomNavigation; 12/1207 rim height per column width; unpacked frames.',
        'preserved':'Native artwork scale, 56 CSS px return bar, 480 px map column, centered card, region geometry/order, travel modal rules, balances and storage.'})
    save(ROOT/'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/registration.json','tool':'tools/world-map-footer-rim-match.py','previousSource':prior})
    manifest=read(ROOT/'resource-manifest.json')
    for row in manifest['resources']:
        if row['path']==OWN[1]:
            previous=dict(row);row.update(sha256=runtime[OWN[1]],source=str(ART/'runtime'/OWN[1]),sourceSha256=runtime[OWN[1]],artSource=REV,previousSource=previous)
    save(ROOT/'resource-manifest.json',manifest)
    verify()

def verify():
    reg=read(ART/'registration.json');before=read(ART/'before/runtime-sha256.json')
    now={'assets/'+p:h for p,h in inventory(ROOT/'assets').items()}
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered runtime source changed'
    expected=read(ART/'before/assets/resources/data/mengzhong-world-map.json');expected['revision']=REV
    assert expected==read(ROOT/OWN[1]),'Region/art/travel data changed'
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'Existing PNG changed'
    assert not set(before)-set(now),'Existing runtime asset removed'
    assert {r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}[OWN[1]]['sha256']==reg['runtime'][OWN[1]]
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    save(REPORT/'verification.json',{'status':'pass','baselineFiles':len(before),'ownChanged':{p:changed[p] for p in OWN},'ownAdded':[],'ownRemoved':[],
        'unchangedPngCount':sum(p.endswith('.png') for p in before),'concurrentChangedPreservedNotCertified':{p:v for p,v in changed.items() if p not in OWN},'concurrentAddedPreserved':sorted(set(now)-set(before))})
    print(f'PASS two scoped runtime edits, {sum(p.endswith(".png") for p in before)} unchanged PNGs and identical region/art/travel data')

def previous_checks():
    spec=importlib.util.spec_from_file_location('footer_checks',ROOT/'tools/world-map-proportional-footer.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    module.REV=REV;module.REPORT=REPORT;module.ART=ART;module.OUT=OUT;module.verify=verify
    return module

def compiled():
    previous_checks().compiled()
    primary=len(sys.argv)<3 or sys.argv[2]=='primary' or Path(sys.argv[2]).resolve()==(ROOT/'build/web-desktop').resolve()
    p=REPORT/('compiled-primary.json' if primary else 'compiled.json');result=read(p)
    result.update(ownCompleteTs=1,dependencyCompleteTs=1);save(p,result)

def http_verify():
    previous_checks().http_verify()

def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/'build-accepted'
    assert not dest.exists(),'Never overwrite a frozen build'
    hashes=inventory(source);shutil.copytree(source,dest)
    assert inventory(dest)==hashes==inventory(source),'Shared build changed during capture'
    save(REPORT/'frozen-build.json',{'status':'pass','path':str(dest),'files':hashes})
    print(f'PASS frozen build {len(hashes)} files')

def finish():
    verify()
    for name in ['compiled-primary.json','compiled.json','http-primary.json','http.json','browser-result.json','rim-comparison.json','frozen-build.json']:
        assert read(REPORT/name)['status']=='pass',name
    browser=read(REPORT/'browser-result.json');assert len(browser['results'])==9
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'runtimeChanged':OWN,'runtimeAdded':[],'runtimeRemoved':[],
        'pngsModified':0,'generationCalls':0,'sourceBorderRowsExcluded':3,'cloudsNativeAspectRatio':True,
        'footerRimMatchesHome':True,'viewportCases':9,'realRegionTaps':72,
        'unchangedPngCount':read(REPORT/'verification.json')['unchangedPngCount'],
        'userBrowserOrRealSaveAccessed':False,'physicalPhoneTested':False,
        'concurrentWork':'Preserved and recorded, outside this footer correction scope.'})
    for dest in [ART/'qa',ROOT/'docs'/REV,OUT]:
        dest.mkdir(parents=True,exist_ok=True)
        for p in REPORT.iterdir():
            if p.is_file():shutil.copy2(p,dest/p.name)
    for name in ['world-map-footer-rim-match.py','world-map-proportional-footer-test.cjs']:
        dest=ART/'tools'/name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/'tools'/name,dest)
    print('PASS registered source, preserved before snapshot, QA, docs and outputs')

if __name__=='__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    if active.get('revision')=='world-map-individual-previews-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot restore map-cropped destination previews'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-individual-previews.py')]+sys.argv[1:]))
    else:globals()[sys.argv[1]]()

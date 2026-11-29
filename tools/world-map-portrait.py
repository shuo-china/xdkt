"""Install and verify the selected portrait world map without touching gameplay maps."""
from pathlib import Path
import concurrent.futures
import hashlib
import json
import shutil
import sys
import uuid
from copy import deepcopy
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REV = 'world-map-portrait-continent-20261113'
ART = ROOT / 'art-source/ui' / REV
OUT = ROOT.parent / 'outputs' / REV
REPORT = ROOT / 'reports' / REV
OWN = ['assets/scripts/MengzhongWorldMap.ts', 'assets/resources/data/mengzhong-world-map.json']
read = lambda p: json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p, data):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def inventory():
    paths = [p for p in (ROOT / 'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(lambda p: (p.relative_to(ROOT).as_posix(), sha(p)), paths))

def forward_current(command):
    if REV!='world-map-portrait-continent-20261113':
        return False
    active=ROOT/'art-source/ui/world-map-portrait-active.json'
    if active.exists() and read(active).get('revision')=='world-map-ordered-fit-20261113':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-ordered.py'),command]+sys.argv[2:],check=True)
        return True
    return False

def prepare():
    assert not ART.exists(), 'Never overwrite the before snapshot'
    for p in [ART / 'before', ART / 'creation', OUT, REPORT]:
        p.mkdir(parents=True, exist_ok=True)
    save(ART / 'before-assets.json', inventory())
    for rel in OWN + ['resource-manifest.json', 'art-source/ui/town-interactions-active.json', 'design-qa.md', 'assets/resources/data/maps/mengzhong.json', 'assets/resources/data/mengzhong-npcs.json', 'assets/resources/data/map-catalog.json']:
        dest = ART / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / rel, dest)
    shutil.copyfile(ROOT.parent / 'outputs/world-map-portrait-concepts-20261113/displayed-1.png', ART / 'selected-reference.png')
    shutil.copyfile(ROOT.parent / 'outputs/world-map-portrait-concepts-20261113/generation-record.json', ART / 'concept-generation-record.json')
    print('Frozen current world-map code/data, scope inventory and displayed first reference')

def meta(p):
    p = Path(p)
    dest = Path(str(p) + '.meta')
    assert not dest.exists()
    uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + REV + '/' + p.relative_to(ROOT).as_posix()))
    if p.suffix == '.png':
        template = ROOT / 'assets/resources/art/mengzhong-world-map/world-map.png.meta'
        original = read(template)
        data = json.loads(template.read_text(encoding='utf-8').replace(original['uuid'], uid))
        w,h = Image.open(p).size
        for sub in data['subMetas'].values():
            sub['displayName'] = p.stem
            if sub['importer'] == 'sprite-frame':
                u = sub['userData']
                u.update(trimX=0, trimY=0, offsetX=0, offsetY=0, width=w, height=h, rawWidth=w, rawHeight=h, trimType='none', packable=False)
                u['vertices'] = {'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
                    'indexes':[0,1,2,2,1,3], 'uv':[0,h,w,h,0,0,w,0], 'nuv':[0,0,1,0,0,1,1,1],
                    'minPos':[-w/2,-h/2,0], 'maxPos':[w/2,h/2,0]}
        data['userData']['hasAlpha'] = Image.open(p).mode == 'RGBA'
    else:
        data = {'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid,'files':[],'subMetas':{},'userData':{}}
    save(dest,data)

def assemble():
    anchors = read(ART/'creation/terrain-anchor-measurements.json')
    width,height = anchors['size']
    config = {'portrait':{'header':[0,0,935,76],'map':[0,0,width,height],
        'hint':[0,1446,935,50],'detail':[0,1496,935,187],
        'back':[19,12,181,54],'travel':[670,1540,226,72]},'regions':{}}
    for region in anchors['regions']:
        x,y = region['plaqueCenter']
        plaque_width = 240 if region['id']=='newborn-forest' else 190
        config['regions'][region['id']] = {'plaqueRect':[x-plaque_width/2,y-32,x+plaque_width/2,y+32],
            'landmark':[region['landmark'][0]/width,region['landmark'][1]/height],'hitArea':region['hitArea']}
    save(ART/'portrait-layout.json',config)
    print('Portrait terrain/UI rectangles and all eight landmark/name targets measured')

def package():
    assert not (ART / 'registration.json').exists(), 'Already installed; never reinstall over later work'
    layout = read(ART / 'portrait-layout.json')
    folder = ROOT / 'assets/resources/art' / REV
    assert not folder.exists()
    folder.mkdir()
    meta(folder)
    for key,source in [('map','map-terrain-only.png'),('ui','map-clean-generated.png')]:
        dest = folder / (key + '.png')
        shutil.copyfile(ART / 'creation' / source, dest)
        meta(dest)
    catalog = read(ART / 'before' / OWN[1])
    assert sha(ROOT / OWN[1]) == sha(ART / 'before' / OWN[1]), 'Concurrent world catalog changed'
    width,height = Image.open(folder / 'map.png').size
    catalog.update(revision=REV,texture='art/'+REV+'/map',width=width,height=height)
    catalog['portrait'] = layout['portrait']
    catalog['appearance']['portraitUi'] = 'art/'+REV+'/ui'
    catalog['appearance']['referenceWidth'] = width
    catalog['appearance']['referenceHeight'] = height
    catalog['appearance']['layout'] = 'native-portrait-continent'
    catalog['appearance']['plaqueTypography']['fontSize'] = 'responsive minimum 14 CSS px'
    for region in catalog['regions']:
        if not region['visible']:
            continue
        region.update(layout['regions'][region['id']])
        rect = region['plaqueRect']
        region['x'] = (rect[0]+rect[2])/2/width
        region['y'] = (rect[1]+rect[3])/2/height
    save(ROOT / OWN[1],catalog)
    before = read(ART / 'before-assets.json')
    now = inventory()
    own_added = sorted(p for p in set(now)-set(before) if p.startswith('assets/resources/art/'+REV))
    runtime = {p:now[p] for p in OWN+own_added}
    for rel in runtime:
        dest = ART / 'runtime' / rel
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT / rel,dest)
    manifest = read(ROOT / 'resource-manifest.json')
    rows = {r['path']:r for r in manifest['resources']}
    for rel in [OWN[1]]+own_added:
        prior = deepcopy(rows.get(rel))
        rows[rel] = {'path':rel,'sha256':sha(ROOT/rel),'source':str(ART/'runtime'/rel),
            'sourceSha256':sha(ART/'runtime'/rel),'artSource':REV}
        if prior:
            rows[rel]['previousSource'] = prior
    manifest['resources'] = sorted(rows.values(),key=lambda r:r['path'])
    manifest['resourceCount'] = len(rows)
    save(ROOT / 'resource-manifest.json',manifest)
    save(ART / 'registration.json', {'revision':REV,'selectedConcept':1,
        'selectedReferenceSha256':sha(ART/'selected-reference.png'),
        'previousCatalogRevision':read(ART/'before'/OWN[1])['revision'],
        'runtime':runtime,'ownChanged':OWN,'ownAdded':own_added,
        'scope':'Portrait world-map presentation only. Eight existing names and disabled travel. Gameplay town/map catalog/NPC/economy/storage unchanged.',
        'generationRoute':'built-in image_gen only','generationCalls':3,
        'assetReceipts':['creation/asset-receipt.json','creation/tall-asset-receipt.json','creation/terrain-asset-receipt.json']})
    save(ROOT / 'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json',
        'selectedConcept':1,'previousCatalogRevision':read(ART/'before'/OWN[1])['revision'],'tool':'tools/world-map-portrait.py'})
    verify()

def verify():
    if forward_current('verify'):return
    reg = read(ART / 'registration.json')
    assert all(sha(ROOT/p)==h for p,h in reg['runtime'].items()), 'Runtime differs from registered portrait assets'
    manifest = read(ROOT/'resource-manifest.json')
    manifest_rows = {row['path']:row for row in manifest['resources']}
    assert manifest['resourceCount']==len(manifest_rows)
    for rel,h in reg['runtime'].items():
        if rel.startswith('assets/resources/'):
            assert manifest_rows[rel]['sha256']==h, 'Portrait manifest row differs: '+rel
    old = read(ART/'before'/OWN[1])
    current = read(ROOT/OWN[1])
    assert [(r['id'],r['name'],r['visible'],r['enabled'],r['targetScene'],r['teleportCost']) for r in old['regions']] == [(r['id'],r['name'],r['visible'],r['enabled'],r['targetScene'],r['teleportCost']) for r in current['regions']]
    assert current['current']==old['current'] and current['appearance']['defaultSelection']==old['appearance']['defaultSelection']
    concurrent_town = None
    for rel in ['assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-npcs.json','assets/resources/data/map-catalog.json']:
        if sha(ROOT/rel)==sha(ART/'before'/rel):
            continue
        assert rel=='assets/resources/data/maps/mengzhong.json', 'Protected NPC or gameplay catalog changed: '+rel
        active = read(ROOT/'art-source/maps/mengzhong-active.json')
        registration = read(ROOT/active['source'])
        assert registration['runtime'][rel]==sha(ROOT/rel), 'Unregistered concurrent town change'
        original_town = read(ART/'before'/rel)
        current_town = read(ROOT/rel)
        assert original_town['scene']['props']==current_town['scene']['props'], 'Concurrent town changed portal/props'
        for key in ['id','width','height','heroSpawn','safeZone','npcAnimationRevision']:
            assert original_town.get(key)==current_town.get(key), 'Concurrent town changed a world-map entry invariant: '+key
        concurrent_town = {'revision':current_town['revision'],'source':active['source'],'sha256':sha(ROOT/rel),
            'changedTopKeys':[k for k in original_town if original_town.get(k)!=current_town.get(k)],
            'scope':'Externally registered town revision preserved, including its ground/road/pond/collision updates. Not created or certified by this task.'}
    town = read(ROOT/'assets/resources/data/maps/mengzhong.json')
    assert all(len(a['animation']['frames'])<=6 for a in town['scene']['assets'].values() if 'animation' in a)
    before = read(ART/'before-assets.json')
    now = inventory()
    own = set(reg['runtime'])
    changed = {p:{'before':before[p],'after':now.get(p)} for p in before if now.get(p)!=before[p]}
    added = sorted(set(now)-set(before))
    foreign = {p:v for p,v in changed.items() if p not in own}
    removed = sorted(set(before)-set(now))
    save(REPORT/'verification.json',{'status':'pass','ownChanged':{p:v for p,v in changed.items() if p in own},
        'ownAdded':reg['ownAdded'],'foreignChangesPreserved':foreign,'foreignAdded':sorted(set(added)-own),'foreignRemoved':removed,
        'unchangedExistingAssets':sum(now.get(p)==h for p,h in before.items()),
        'existingPngsChangedByThisTask':[],
        'eightNamesAndIdsUnchanged':True,'travelRemainsDisabled':True,'townPropsNpcGameplayCatalogUnchanged':True,'npcFrameCapPreserved':True,
        'concurrentTownGroundArt':concurrent_town})
    print('PASS portrait runtime identities, eight names, disabled travel, unchanged town/NPC/gameplay catalog')

def record():
    assert read(ROOT/OWN[1])['revision']==REV,'Refuse to register a later world map with an older tool'
    reg = read(ART/'registration.json')
    for rel in OWN:
        reg['runtime'][rel] = sha(ROOT/rel)
        shutil.copyfile(ROOT/rel,ART/'runtime'/rel)
    save(ART/'registration.json',reg)
    verify()

def compiled():
    if forward_current('compiled'):return
    verify()
    primary = len(sys.argv)>2 and sys.argv[2]=='primary'
    build = ROOT/'build/web-desktop' if primary else Path(read(REPORT/'stable-build.json')['path']) if (REPORT/'stable-build.json').exists() else ROOT/'build/web-desktop'
    reg = read(ART/'registration.json')
    def contains(data,expected):
        return data==expected or (isinstance(data,dict) and any(contains(v,expected) for v in data.values())) or (isinstance(data,list) and any(contains(v,expected) for v in data))
    catalog_path = ROOT/OWN[1]
    uid = read(str(catalog_path)+'.meta')['uuid']
    files = list((build/'assets/resources').rglob(uid+'.json'))
    assert len(files)==1 and contains(read(files[0]),read(catalog_path))
    catalog_row = {'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])}
    pngs = []
    for rel in [p for p in reg['runtime'] if p.endswith('.png')]:
        uid = read(str(ROOT/rel)+'.meta')['uuid']
        files = list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(ROOT/rel), rel
        pngs.append({'source':rel,'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    sources = {}
    own_code = []
    for p in build.rglob('*.js.map'):
        data = read(p)
        for name,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:
                sources[Path(name).name] = content.replace('\r\n','\n')
                if Path(name).name=='MengzhongWorldMap.ts':
                    js_file = Path(str(p)[:-4])
                    own_code.append({'compiled':js_file.relative_to(build).as_posix(),'sha256':sha(js_file)})
    assert sources['MengzhongWorldMap.ts']==(ROOT/OWN[0]).read_text(encoding='utf-8-sig').replace('\r\n','\n')
    save(REPORT/('compiled-primary.json' if primary else 'compiled.json'),{'status':'pass','build':str(build),'worldCatalogMatches':True,'completeWorldMapTsMatches':True,'pngs':pngs,'catalog':catalog_row,'code':own_code})
    print('PASS complete compiled TS/catalog and '+str(len(pngs))+' byte-identical registered PNGs')

def snapshot():
    assert read(ROOT/OWN[1])['revision']==REV,'Use the current world-map tool for snapshots'
    source = ROOT/'build/web-desktop'
    dest = OUT/(sys.argv[2] if len(sys.argv)>2 else 'build-final')
    assert not dest.exists(), 'Never overwrite validated build snapshot'
    identities = {p.relative_to(source).as_posix():sha(p) for p in source.rglob('*') if p.is_file()}
    assert 'index.html' in identities
    shutil.copytree(source,dest)
    assert all(sha(source/p)==h and sha(dest/p)==h for p,h in identities.items())
    port = {'build-final':9530,'build-refined':9531,'build-release':9532}.get(dest.name,9533)
    save(REPORT/'stable-build.json',{'path':str(dest),'files':len(identities),'port':port})
    compiled()

def http_verify():
    if forward_current('http_verify'):return
    import urllib.request
    compiled()
    results = []
    for port in [read(REPORT/'stable-build.json')['port'],9400]:
        proof = read(REPORT/('compiled-primary.json' if port==9400 else 'compiled.json'))
        for row in proof['pngs']+[proof['catalog']]+proof['code']:
            url = 'http://127.0.0.1:'+str(port)+'/'+row['compiled']
            data = urllib.request.urlopen(url,timeout=30).read()
            assert hashlib.sha256(data).hexdigest()==row['sha256']
            results.append({'url':url,'sha256':row['sha256']})
    save(REPORT/'http.json',{'status':'pass','checks':results})
    print('PASS actual PNG, world catalog and containing JavaScript HTTP hashes on snapshot and primary game')

def finalize():
    assert read(ROOT/OWN[1])['revision']==REV,'Use the current world-map tool for finalization'
    verify()
    assert 'final result: passed' in (ROOT/'design-qa.md').read_text(encoding='utf-8')
    required = ['compiled.json','compiled-primary.json','http.json','layout.json','browser-installed.json',
        'browser-final.json','resize-and-input.json','field-return.json']
    assert all(read(REPORT/name)['status']=='pass' for name in required)
    assert len(read(REPORT/'browser-installed.json')['viewports'])==3
    for name in ['asset-receipt.json','tall-asset-receipt.json','terrain-asset-receipt.json']:
        receipt = read(ART/'creation'/name)
        assert sha(receipt['result'])==sha(receipt['saved']), 'Generated original differs from preserved asset'
    reg = read(ART/'registration.json')
    before = read(ART/'before-assets.json')
    now = inventory()
    own = set(reg['runtime'])
    changed = {p:{'before':before[p],'after':now.get(p)} for p in before if now.get(p)!=before[p]}
    added = sorted(set(now)-set(before))
    save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in changed.items() if p in own},
        'ownAdded':reg['ownAdded'],'ownRemoved':[],
        'concurrentChangedPreserved':{p:v for p,v in changed.items() if p not in own},
        'concurrentAddedPreserved':sorted(set(added)-own),'concurrentRemoved':sorted(set(before)-set(now)),
        'unchangedExistingAssets':sum(now.get(p)==h for p,h in before.items())})
    assert all(sha(ART/'before'/p)==before[p] for p in OWN), 'Before source overwritten'
    save(ART/'source-manifest.json',{'revision':REV,'selectedDisplayedConcept':1,
        'selectedReference':'selected-reference.png','sourceReferenceSha256':sha(ART/'selected-reference.png'),
        'generationRoute':'built-in image_gen only','implementationGenerationCalls':3,
        'creation':'creation/; first full UI cleanup used only for UI, second unused, final map-only terrain adopted',
        'pixelProcessing':'No code-based artwork edits; generated runtime PNG bytes preserved. PIL used only for QA screenshot comparison.',
        'runtime':'registration.json and runtime/','immutableBefore':'before/ and before-assets.json',
        'validation':required,'qa':'reports/'+REV+'/design-qa.md','userBrowserOrSaveAccessed':False,
        'physicalMobileTested':False,'concurrentWork':'final-assets-delta.json; ground-art and DemoGame changes preserved, not fully certified here'})
    for name in ['world-map-portrait.py','world-map-portrait-test.cjs']:
        dest=ART/'tools'/name
        dest.parent.mkdir(exist_ok=True)
        shutil.copyfile(ROOT/'tools'/name,dest)
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'runtimeModified':len(OWN),'runtimeAdded':len(reg['ownAdded']),
        'runtimeRemoved':0,'existingPngsModifiedByThisTask':0,'implementationGenerationCalls':3,
        'eightExistingNames':True,'nativePortrait':True,'travelRemainsDisabled':True,
        'viewports':[[390,844],[320,568],[1280,900]],'browserErrors':0,'browserWarnings':0,
        'userBrowserOrSaveAccessed':False,'physicalMobileTested':False,
        'image':'390-installed-world-map.png','comparison':'visual-comparison.png','source':'art-source/ui/'+REV+'/registration.json'})
    print('PASS finalized portrait map, immutable source chain, scope delta and complete evidence')

if __name__ == '__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    if active.get('revision') in ['world-map-proportional-footer-20261115','world-map-region-preview-20261115','world-map-footer-rim-match-20261115','world-map-individual-previews-20261115']:
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-proportional-footer.py')]+sys.argv[1:],check=True)
    elif active.get('revision')=='world-map-cloud-header-20261114':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-cloud-header.py')]+sys.argv[1:],check=True)
    elif active.get('revision')=='world-map-cloud-idle-20261113':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-cloud-idle.py')]+sys.argv[1:],check=True)
    else:globals()[sys.argv[1]]()

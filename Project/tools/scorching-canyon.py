
# The latest fire map roster is authoritative.
if __name__=='__main__':
 from pathlib import Path as _Path
 import subprocess as _sp,sys as _sys
 if (_Path(__file__).resolve().parents[1]/'art-source/monsters/fire-dragon-god-active.json').exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sp.call([_sys.executable,'-X','utf8',str(_Path(__file__).with_name('fire-dragon-god.py')),_cmd]))
  raise SystemExit('Newer fire dragon roster installed; obsolete empty map mutation refused')

# Follow the latest approved map rosters; reject obsolete installations.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json, subprocess as _subprocess, sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _active=_root/'art-source/monsters/plague-zuma-active.json'
 if _active.exists() and _json.loads(_active.read_text('utf8')).get('revision')=='dragon-plague-rosters-20261105':
  _command=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _command in ['verify','compiled','scope']:
   raise SystemExit(_subprocess.call([_sys.executable,'-X','utf8',str(_root/'tools/dragon-plague-rosters.py'),_command]))
  raise SystemExit('Later dragon/plague rosters installed; obsolete mutating entry point refused.')

"""Install the accepted road-free Fire Dragon Canyon as an empty Project map."""
from pathlib import Path
import copy, hashlib, json, shutil, sys, uuid

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT.parent / 'Demo'
REV = 'scorching-canyon-empty-installed-20261104'
SOURCE_REV = 'scorching-canyon-no-road-20261104'
ART = ROOT / 'art-source/maps' / REV
REPORT = ROOT / 'reports' / REV
RESOURCE = 'data/maps/scorching-canyon.json'
MAP = ROOT / 'assets/resources' / RESOURCE
CAT = ROOT / 'assets/resources/data/map-catalog.json'
ENTRY = {'id': 'scorchingCanyon', 'name': '火龙峡谷', 'resource': 'data/maps/scorching-canyon',
         'mode': 'safe', 'description': '熔岩尖岩环绕暗红峡谷，首尾相连；当前无怪物，自由探索。'}

def read(p):
    return json.loads(Path(p).read_text('utf8'))

def write(p, data):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf8')

def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def inventory(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in (root / 'assets').rglob('*') if p.is_file()}

def textures(data):
    return sorted({a['texture'] for a in data['scene']['floorChunks']} |
                  {a['texture'] for a in data['scene']['assets'].values()})

def new_meta(path, template):
    target = Path(str(path) + '.meta')
    if target.exists():
        return
    value = read(template)
    ident = str(uuid.uuid5(uuid.NAMESPACE_URL, 'project-scorching-canyon/' + path.relative_to(ROOT).as_posix()))
    value = json.loads(json.dumps(value).replace(value['uuid'], ident))
    write(target, value)

def prepare():
    assert not (REPORT / 'before/Project-runtime-sha256.json').exists(), 'First-run only'
    assert not MAP.exists(), 'Preserve an existing Project canyon'
    for label, root in [('Project', ROOT), ('Demo', DEMO)]:
        write(REPORT / f'before/{label}-runtime-sha256.json', inventory(root))
    target = REPORT / 'before/assets/resources/data/map-catalog.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(CAT, target)
    for p in (ROOT / 'assets').rglob('*.meta'):
        target = REPORT / 'before/creator-meta' / p.relative_to(ROOT)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, target)
    source_path = DEMO / 'assets/resources' / RESOURCE
    source = read(source_path)
    active = read(DEMO / 'art-source/maps/scorching-canyon-active.json')
    assert active['revision'] == source['revision'] == SOURCE_REV
    assert active['roadVisible'] is False
    assert len(source['scene']['floorChunks']) == 237 and len(source['scene']['props']) == 4209
    ART.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source_path, ART / 'demo-source-map.json')
    write(ART / 'demo-active.json', active)
    write(ART / 'source-assets.json', {t: sha(DEMO / 'assets/resources' / (t + '.png')) for t in textures(source)})
    for name in ['registration.json', 'map-overview.jpg', 'scene-preview.jpg', 'loop-routes.json']:
        shutil.copyfile(DEMO / 'art-source/maps' / SOURCE_REV / name, ART / ('demo-' + name))
    write(ART / 'brief.json', {'request': '接入到 Project；用户明确选择先接空地图，怪物后续再配。',
          'sourceRevision': SOURCE_REV, 'policy': 'Preserve all scenery, collision, scale and hero spawn; clear every enemy spawn array; use existing safe-map mode.',
          'roadVisible': False, 'generationCalls': 0, 'separatelyBilledAiApiCalls': 0})
    print('Captured both runtime baselines and the accepted road-free source')

def expected_map():
    data = copy.deepcopy(read(ART / 'demo-source-map.json'))
    for key in data:
        if key.endswith('Spawns'):
            data[key] = []
    return data

def owned_paths():
    paths = {'assets/resources/data/map-catalog.json', 'assets/resources/' + RESOURCE,
             'assets/resources/' + RESOURCE + '.meta'}
    for texture in read(ART / 'source-assets.json'):
        paths.update({'assets/resources/' + texture + '.png', 'assets/resources/' + texture + '.png.meta',
                      'assets/resources/' + Path(texture).parent.as_posix() + '.meta'})
    return paths

def install():
    checksums = read(ART / 'source-assets.json')
    assert sha(DEMO / 'assets/resources' / RESOURCE) == sha(ART / 'demo-source-map.json'), 'Demo source advanced; review before importing'
    for texture, digest in checksums.items():
        src = DEMO / 'assets/resources' / (texture + '.png')
        dst = ROOT / 'assets/resources' / (texture + '.png')
        assert sha(src) == digest, texture
        if dst.exists():
            assert sha(dst) == digest, 'Preserve different Project art: ' + texture
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
        new_meta(dst, Path(str(src) + '.meta'))
        new_meta(dst.parent, Path(str(src.parent) + '.meta'))
    data = expected_map()
    if MAP.exists():
        assert read(MAP) == data, 'Preserve later Project canyon edits'
    else:
        write(MAP, data)
    new_meta(MAP, DEMO / 'assets/resources' / (RESOURCE + '.meta'))
    catalog = read(CAT)
    matches = [m for m in catalog['maps'] if m['id'] == ENTRY['id']]
    if matches:
        assert matches == [ENTRY], 'Preserve later catalog edits'
    else:
        catalog['maps'].append(ENTRY)
        write(CAT, catalog)
    write(ART / 'registration.json', {'revision': REV, 'sourceRevision': SOURCE_REV,
          'sourceMap': 'Demo/assets/resources/' + RESOURCE, 'sourceSha256': sha(ART / 'demo-source-map.json'),
          'runtimeMap': 'assets/resources/' + RESOURCE, 'worldSize': [360, 216],
          'groundChunks': 237, 'props': 4209, 'pngCount': len(checksums), 'heroSpawn': data['heroSpawn'],
          'monsters': 0, 'mode': 'safe', 'roadVisible': False,
          'layoutRevision': 'scorching-canyon-grid-right-angle-20261104',
          'boundaryArtRevision': 'scorching-canyon-lava-stalagmite-edge-20261104',
          'generationCalls': 0, 'separatelyBilledAiApiCalls': 0, 'runtimeTSChanges': 0,
          'limitations': 'Inherited static lava and fire; no new boss, quest, lava damage or portal mechanics.'})
    write(ROOT / 'art-source/maps/scorching-canyon-active.json', {'revision': REV,
          'source': f'art-source/maps/{REV}/registration.json', 'sourceRevision': SOURCE_REV,
          'roadVisible': False, 'mode': 'safe', 'catalog': 'assets/resources/data/map-catalog.json',
          'tool': 'tools/scorching-canyon.py'})
    verify()

def verify():
    data = read(MAP)
    assert data == expected_map()
    checksums = read(ART / 'source-assets.json')
    assert len(checksums) == 346
    for texture, digest in checksums.items():
        assert sha(ROOT / 'assets/resources' / (texture + '.png')) == digest, texture
    before = read(REPORT / 'before/assets/resources/data/map-catalog.json')
    catalog = read(CAT)
    assert catalog['defaultId'] == before['defaultId'] == 'noviceCamp'
    for entry in before['maps']:
        assert entry in catalog['maps'], 'Existing map changed'
    assert [m for m in catalog['maps'] if m['id'] == ENTRY['id']] == [ENTRY]
    seen = {}
    for p in (ROOT / 'assets').rglob('*.meta'):
        ident = read(p)['uuid']
        assert ident not in seen, (p, seen.get(ident))
        seen[ident] = str(p)
    result = {'passed': True, 'texturesByteIdentical': 346, 'propsIdentical': 4209,
              'collisionIdentical': True, 'heroSpawnIdentical': True, 'monsters': 0,
              'roadVisible': False, 'mode': 'safe', 'uniqueRootUUIDs': len(seen)}
    write(REPORT / 'import-validation.json', result)
    print(json.dumps(result))

def compiled():
    builds = [ROOT / 'build/web-desktop']
    if (REPORT / 'build-snapshot').exists():
        builds.append(REPORT / 'build-snapshot')
    def find(value):
        if isinstance(value, dict):
            if value.get('id') == ENTRY['id'] and 'scene' in value:
                return value
            value = list(value.values())
        if isinstance(value, list):
            for item in value:
                found = find(item)
                if found is not None:
                    return found
    uid = read(Path(str(MAP) + '.meta'))['uuid']
    for build in builds:
        files = {p.name: p for p in (build / 'assets/resources/native').rglob('*.png')}
        for texture, digest in read(ART / 'source-assets.json').items():
            meta = read(ROOT / 'assets/resources' / (texture + '.png.meta'))
            ids = [meta['uuid']] + [s['uuid'] for s in meta['subMetas'].values()]
            assert any(i + '.png' in files and sha(files[i + '.png']) == digest for i in ids), texture
        assert find(read(next((build / 'assets/resources/import').rglob(uid + '.json')))) == read(MAP)
        config = read(build / 'assets/resources/config.json')
        paths = {v[0] for v in config['paths'].values()}
        assert {m['resource'] for m in read(CAT)['maps']} | {'data/map-catalog'} <= paths
        assert not {'data/map', 'data/map-mengzhong'} & paths
        cat_uid = read(Path(str(CAT) + '.meta'))['uuid']
        payload = read(next((build / 'assets/resources/import').rglob(cat_uid + '.json')))
        assert json.dumps(read(CAT), sort_keys=True) in json.dumps(payload, sort_keys=True), 'Built catalog differs'
    write(REPORT / 'compiled-validation.json', {'passed': True, 'pngs': 346,
          'mapJsonAssetIdentical': True, 'catalogIdentical': True, 'builds': [str(b) for b in builds]})
    print('PASS compiled 346 PNGs, canyon JsonAsset and map catalog')

def scope():
    result = {}
    for label, root in [('Project', ROOT), ('Demo', DEMO)]:
        before = read(REPORT / f'before/{label}-runtime-sha256.json')
        now = inventory(root)
        own = owned_paths() if label == 'Project' else set()
        changed = sorted(p for p, h in before.items() if p in now and h != now[p])
        added = sorted(now.keys() - before.keys())
        result[label] = {'baseline': len(before), 'unchanged': sum(now.get(p) == h for p, h in before.items()),
            'ownChanged': [p for p in changed if p in own], 'ownAdded': [p for p in added if p in own],
            'otherChangedPreserved': [p for p in changed if p not in own],
            'otherAddedPreserved': [p for p in added if p not in own], 'deleted': sorted(before.keys() - now.keys())}
        assert not result[label]['deleted']
    assert result['Project']['ownChanged'] == ['assets/resources/data/map-catalog.json']
    assert set(result['Project']['ownAdded']) == owned_paths() - {'assets/resources/data/map-catalog.json'}
    assert sha(DEMO / 'assets/resources' / RESOURCE) == sha(ART / 'demo-source-map.json')
    for texture, digest in read(ART / 'source-assets.json').items():
        assert sha(DEMO / 'assets/resources' / (texture + '.png')) == digest
    result.update(passed=True, runtimeTSChangesByThisTask=0, DemoWritesByThisTask=0)
    write(REPORT / 'scope-validation.json', result)
    print(json.dumps({k: {n: len(v[n]) if isinstance(v[n], list) else v[n] for n in v}
                      if isinstance(v, dict) else v for k, v in result.items()}))

def restore_metadata():
    def strip(value):
        if isinstance(value, dict):
            return {k: strip(v) for k, v in value.items() if k != 'vertices'}
        if isinstance(value, list):
            return [strip(v) for v in value]
        return value
    restored, other = [], []
    base = REPORT / 'before/creator-meta'
    for old in base.rglob('*.meta'):
        relative = old.relative_to(base)
        current = ROOT / relative
        if not current.exists() or sha(current) == sha(old):
            continue
        if strip(read(old)) == strip(read(current)):
            shutil.copyfile(old, current)
            restored.append(relative.as_posix())
        else:
            other.append(relative.as_posix())
    write(REPORT / 'creator-meta-restoration.json', {'restoredOnlyRedundantVertices': restored, 'otherChangesPreserved': other})
    print('Restored vertex-only metadata:', len(restored), 'other changes preserved:', len(other))

def reinstall():
    before = inventory(ROOT)
    install()
    after = inventory(ROOT)
    differences = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
    write(REPORT / 'reinstall-validation.json', {'passed': not differences, 'differences': differences})
    assert not differences
    print('PASS idempotent install')

if __name__ == '__main__':
    active=read(ROOT/'art-source/maps/scorching-canyon-active.json')
    if active.get('rosterRevision')=='magic-dragon-fire-map-20261105':
        if sys.argv[1] in ['verify','compiled','scope']:
            import subprocess
            raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/magic-dragon-verify.py'),sys.argv[1]]))
        if sys.argv[1] in ['prepare','install','reinstall']:
            raise SystemExit('Canyon now has the approved Magic Dragon Lord roster; refusing to restore the old empty map.')
    globals()[sys.argv[1]]()

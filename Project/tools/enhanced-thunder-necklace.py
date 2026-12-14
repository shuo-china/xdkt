"""Install the approved Enhanced Thunder Necklace without redrawing or guessing stats."""
from pathlib import Path
from PIL import Image
import argparse, hashlib, json, shutil, uuid

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'enhanced-thunder-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-enhanced-thunder-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = ROOT.parent / 'outputs/mir-enhanced-thunder-necklace-8x-20261103/强化雷霆项链.png'
APPROVED_SHA = 'd98921fc6e5a8960a5a43433c8129620dd98fdbada61071aeed75bbada6b4915'

def read(p):
    return json.loads(p.read_text(encoding='utf-8'))

def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def prepare():
    assert not (REPORT/'before-hashes.json').exists(), 'Never replace the integration baseline'
    assert not any(i['id'] == ITEM_ID for i in read(CATALOG)['items'])
    save(REPORT/'before-hashes.json', {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()})
    paths = ['assets/resources/data/backpack-catalog.json', 'art-source/accessories/necklaces-active.json',
             'assets/scripts/Equipment.ts', 'assets/scripts/ProjectUIState.ts', 'assets/scripts/PopupManager.ts', 'assets/scripts/ProjectDebug.ts',
             'tools/test.cjs', 'tools/popup-state-test.cjs', 'tools/equipment-drop-test.cjs', 'tools/verify-resources.py', 'tools/ghost-necklace-browser-test.cjs']
    for rel in paths:
        p = REPORT/'before'/rel
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT/rel, p)
    print('Captured integration baseline')

def install():
    assert (REPORT/'before-hashes.json').exists()
    assert sha(APPROVED) == APPROVED_SHA
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['强化雷霆项链.png', 'generated-a1.png', 'prompt.txt', 'source.json', 'items-000776-inspection-16x.png']:
        shutil.copy2(APPROVED.parent/name, SOURCE/name)
    shutil.copytree(APPROVED.parent/'references', SOURCE/'references', dirs_exist_ok=True)
    item = dict(id=ITEM_ID, name='强化雷霆项链', kind='necklace', equipId='enhanced-thunder-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'), width=272, height=240,
                displayRotation=0, rank=3, tier='', attack=None)
    catalog = read(CATALOG)
    existing = next((i for i in catalog['items'] if i['id'] == ITEM_ID), None)
    if existing is None:
        catalog['items'].append(item)
    else:
        assert existing == item, 'Do not overwrite a later revision'
    save(CATALOG, catalog)
    target = ROOT/RUNTIME
    shutil.copy2(APPROVED, target)
    meta_path = Path(str(target)+'.meta')
    if not meta_path.exists():
        meta = read(ROOT/'assets/resources/art/backpack/icons/necklace-green-necklace-8x-20261103.png.meta')
        old = meta['uuid']; new = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/'+RUNTIME))
        meta = json.loads(json.dumps(meta).replace(old, new).replace('necklace-green-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=272, height=240, rawWidth=272, rawHeight=240, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/06_共享与待确认素材/items/frames/000776.png',
                        sourceSubject=[34,30], scale=8, outputSize=[272,240],
                        attackSource=dict(attack=None, status='unverified', description='图鉴未提供已核实属性；空值表示待确认，不设为0或推断数值。'),
                        tier=None, tierPolicy='Unspecified; existing plain frame fallback without quality effects.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE/APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE/'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE/'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
    save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/enhanced-thunder-necklace.py'))
    verify()

def verify(compiled=False):
    before = read(REPORT/'before/assets/resources/data/backpack-catalog.json')
    catalog = read(CATALOG)
    registration = read(SOURCE/'registration.json')
    current_by_id = {i['id']:i for i in catalog['items']}
    assert all(current_by_id[i['id']] == i for i in before['items']), 'Existing equipment must remain exact'
    assert current_by_id[ITEM_ID] == registration['item']
    assert {k:v for k,v in catalog.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT/RUNTIME) == sha(SOURCE/APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT/RUNTIME).convert('RGBA')
    assert im.size == (272,240) and im.getchannel('A').getbbox() == (0,0,272,240)
    registrations = [read(ROOT/s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in catalog['items'] if i['kind']=='necklace']
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT/receipt['runtime']) == sha(ROOT/receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT/(receipt['runtime']+'.meta'))['uuid']
                png = ROOT/f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print('PASS: approved tight 272x240 PNG byte identity; baseline records exact; unknown attack remains null' + ('; compiled PNG identity' if compiled else ''))

def scope():
    before = read(REPORT/'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed = sorted(p for p,h in before.items() if after.get(p)!=h)
    added = sorted(set(after)-set(before)); removed = sorted(set(before)-set(after))
    allowed = ['assets/resources/data/backpack-catalog.json'] + ['assets/scripts/'+n+'.ts' for n in ['Equipment','ProjectUIState','PopupManager','ProjectDebug']]
    result = dict(changed=changed, added=added, removed=removed, unchanged=sum(after.get(p)==h for p,h in before.items()))
    save(REPORT/'scope.json', result)
    assert changed == sorted(allowed), changed
    assert RUNTIME in added and RUNTIME+'.meta' in added
    concurrent = [p for p in added if p not in [RUNTIME,RUNTIME+'.meta']]
    for rel in concurrent:
        assert rel.startswith('assets/resources/art/backpack/icons/necklace-'), rel
    result['concurrentNecklaceAdditions'] = concurrent
    save(REPORT/'scope.json', result)
    assert not removed
    print('PASS runtime scope:', result)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare','install','verify','compiled','scope'])
    action = parser.parse_args().action
    if action == 'compiled': verify(True)
    else: globals()[action]()

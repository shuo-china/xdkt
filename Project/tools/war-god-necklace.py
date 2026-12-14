"""Install and verify the approved War God Necklace without changing its PNG."""
from pathlib import Path
from PIL import Image
import argparse
import hashlib
import json
import shutil
import uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'war-god-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-war-god-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/mir-accessory-war-god-necklace-8x-20261103/战神项链.png'
APPROVED_SHA = 'bd7d6229aa6a085a60365ab84fa92622cacc6051ef2622e38bf8572eaf25f401'


def read(p):
    return json.loads(p.read_text(encoding='utf-8'))


def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def prepare():
    assert not (REPORT / 'before-hashes.json').exists(), 'Do not replace the integration baseline'
    assert not any(i['id'] == ITEM_ID for i in read(CATALOG)['items'])
    save(REPORT / 'before-hashes.json', {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()})
    for rel in ['assets/resources/data/backpack-catalog.json', 'art-source/accessories/necklaces-active.json',
                'tools/test.cjs', 'tools/equipment-drop-test.cjs', 'tools/verify-resources.py', 'tools/popup-state-test.cjs']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    print('Captured integration baseline')


def install():
    assert (REPORT / 'before-hashes.json').exists()
    assert sha(APPROVED) == APPROVED_SHA
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['战神项链.png', 'generated-original.png', 'generation.json', 'verification.json', 'source-items-8x-nearest.png']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    refs = SOURCE / 'references'
    refs.mkdir(exist_ok=True)
    for name in ['王室戒指.png', '兽牙项链.png']:
        shutil.copy2(WORK / 'outputs/mir-accessory-prompt-20261030/references' / name, refs / name)
    original = '传奇图鉴/06_共享与待确认素材/items/frames/000682.png'
    shutil.copy2(WORK / original, SOURCE / '战神项链_items_682.png')
    stat = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/classic-accessories.txt'
    assert '战神项链 |\n|\n3-8 |' in stat.read_text(encoding='utf-8').replace('\r', '')
    shutil.copy2(stat, SOURCE / 'classic-accessories.txt')
    item = dict(id=ITEM_ID, name='战神项链', kind='necklace', equipId='war-god-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=240, height=240, displayRotation=0, rank=3, tier='', attack=[3, 8])
    catalog = read(CATALOG)
    existing = next((i for i in catalog['items'] if i['id'] == ITEM_ID), None)
    if existing is None:
        catalog['items'].append(item)
    else:
        assert existing == item, 'Do not overwrite later revisions'
    save(CATALOG, catalog)
    target = ROOT / RUNTIME
    shutil.copy2(APPROVED, target)
    meta_path = Path(str(target) + '.meta')
    if not meta_path.exists():
        meta = read(ROOT / 'assets/resources/art/backpack/icons/necklace-green-necklace-8x-20261103.png.meta')
        new_uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + RUNTIME))
        meta = json.loads(json.dumps(meta).replace(meta['uuid'], new_uid).replace('necklace-green-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=240, height=240, rawWidth=240, rawHeight=240, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems=original, sourceSubject=[30, 30], scale=8, outputSize=[240, 240],
                        attackSource=dict(file=stat.relative_to(WORK).as_posix(), attack=[3, 8], description='Archived classic accessory table; War God Necklace row.'),
                        tier=None, tierPolicy='Unspecified; existing plain fallback, no quality effect.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE/APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
    save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/war-god-necklace.py'))
    verify()


def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    registration = read(SOURCE / 'registration.json')
    current_by_id = {i['id']: i for i in now['items']}
    assert len(current_by_id) == len(now['items']), 'Duplicate equipment IDs'
    concurrent_records = []
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    registered_items = {r['item']['id']: r['item'] for r in registrations}
    for original_item in before['items']:
        current = current_by_id[original_item['id']]
        if current != original_item:
            assert current['kind'] == 'necklace' and current['id'] != ITEM_ID
            assert current == registered_items[current['id']], 'Concurrent changes must match their own registration'
            concurrent_records.append(dict(before=original_item, after=current))
    save(REPORT / 'concurrent-catalog-records.json', concurrent_records)
    assert current_by_id[ITEM_ID] == registration['item']
    assert {k:v for k,v in now.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT / RUNTIME).convert('RGBA')
    assert im.size == (240, 240) and im.getchannel('A').getbbox() == (0, 0, 240, 240)
    original = Image.open(SOURCE / '战神项链_items_682.png').convert('RGBA').getchannel('A').getbbox()
    assert ((original[2]-original[0])*8, (original[3]-original[1])*8) == im.size
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    registered_ids = {r['item']['id'] for r in registrations}
    assert all(i['id'] in registered_ids for i in now['items'] if i['id'] not in {b['id'] for b in before['items']})
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print(f'PASS: approved 240x240 PNG, exact 8x tight alpha; {len(now["items"])} total; {len(concurrent_records)} separately registered concurrent record revisions' + ('; compiled PNG byte identity' if compiled else ''))


def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed = [p for p, h in before.items() if after.get(p) != h]
    new = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    concurrent_art = {r['runtime'] for reg in registrations if reg['item']['id'] != ITEM_ID for r in reg['receipts']}
    allowed_additions = {RUNTIME, RUNTIME + '.meta'} | concurrent_art | {p+'.meta' for p in concurrent_art}
    concurrent_changes = [p for p in changed if p != 'assets/resources/data/backpack-catalog.json']
    result = dict(changed=changed, added=new, removed=removed, unchanged=sum(after.get(p)==h for p,h in before.items()),
                  taskChanged=['assets/resources/data/backpack-catalog.json'], taskAdded=[RUNTIME, RUNTIME+'.meta'],
                  concurrentChanged=concurrent_changes, concurrentAdded=[p for p in new if p not in {RUNTIME, RUNTIME+'.meta'}])
    save(REPORT / 'scope.json', result)
    assert 'assets/resources/data/backpack-catalog.json' in changed
    assert set(new) <= allowed_additions, new
    assert set(concurrent_changes) <= {'assets/scripts/'+p+'.ts' for p in ['Equipment', 'ProjectUIState', 'PopupManager', 'ProjectDebug']}, concurrent_changes
    assert not removed
    print('PASS runtime scope:', result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare', 'install', 'verify', 'compiled', 'scope'])
    action = parser.parse_args().action
    if action == 'compiled':
        verify(True)
    else:
        globals()[action]()

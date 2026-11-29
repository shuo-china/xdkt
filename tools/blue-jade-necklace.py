"""Install the approved Blue Jade Necklace without redrawing or re-encoding its PNG."""
from pathlib import Path
from PIL import Image
import argparse
import hashlib
import json
import shutil
import uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'blue-jade-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-blue-jade-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/blue-jade-necklace-8x-20261103/蓝色翡翠项链.png'
APPROVED_SHA = 'e622032f3d24beeb8acf3cfe654a6c709fb575dcaca96a3f02d516a6213973cd'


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
                'tools/test.cjs', 'tools/equipment-drop-test.cjs', 'tools/verify-resources.py']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    save(REPORT / 'demo-before-hashes.json', {p.relative_to(WORK / 'Demo').as_posix(): sha(p) for d in ['assets', 'tools', 'docs', 'art-source'] for p in (WORK / 'Demo' / d).rglob('*') if p.is_file()})
    print('Captured integration baseline')


def install():
    assert (REPORT / 'before-hashes.json').exists()
    assert sha(APPROVED) == APPROVED_SHA
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['蓝色翡翠项链.png', 'generated-original.png', 'prompt.txt', 'source.json', 'items_246.png']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    for name in ['王室戒指.png', '兽牙项链.png']:
        ref = SOURCE / 'references' / name
        ref.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(WORK / 'outputs/mir-accessory-prompt-20261030/references' / name, ref)
    stat = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/classic-accessories.txt'
    assert '蓝翡翠项链 |\n23 |\n2-2 |' in stat.read_text(encoding='utf-8').replace('\r', '')
    shutil.copy2(stat, SOURCE / 'classic-accessories.txt')
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    current_catalog = read(CATALOG)
    existing_item = next((i for i in current_catalog['items'] if i['id'] == ITEM_ID), None)
    rank = existing_item['rank'] if existing_item else max((i['rank'] for i in current_catalog['items'] if i['kind'] == 'necklace'), default=0) + 1
    item = dict(id=ITEM_ID, name='蓝色翡翠项链', kind='necklace', equipId='blue-jade-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=256, height=216, displayRotation=0, rank=rank, tier='', attack=[2, 2])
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
        template = ROOT / 'assets/resources/art/backpack/icons/necklace-green-necklace-8x-20261103.png.meta'
        meta = read(template)
        old_uid = meta['uuid']
        new_uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + RUNTIME))
        meta = json.loads(json.dumps(meta).replace(old_uid, new_uid).replace('necklace-green-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=256, height=216, rawWidth=256, rawHeight=216, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/02_装备/名称参考图/蓝翡翠项链_items_246.png',
                        sourceSubject=[32, 27], scale=8, outputSize=[256, 216],
                        rankPolicy='Append order within the existing necklace category; not a level or rarity.',
                        attackSource=dict(file=stat.relative_to(WORK).as_posix(), attack=[2, 2], marker='蓝翡翠项链 |\n23 |\n2-2 |', description='Archived classic accessory table; Blue Jade Necklace level-23 row.'),
                        archivedOnly=dict(level=23, durability=8, weight=1, note='Archive reference only; runtime applies attack only, with no new stat mechanics.'),
                        tier=None, tierPolicy='Unspecified; use existing plain fallback, no quality effect.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE / APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
        save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/blue-jade-necklace.py'))
    elif active['source'] == current:
        save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/blue-jade-necklace.py'))
    verify()


def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    registration = read(SOURCE / 'registration.json')
    assert now['items'][:len(before['items'])] == before['items'], 'Never overwrite baseline equipment'
    assert next(i for i in now['items'] if i['id'] == ITEM_ID) == registration['item']
    assert {k: v for k, v in now.items() if k != 'items'} == {k: v for k, v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT / RUNTIME).convert('RGBA')
    assert im.size == (256, 216) and im.getchannel('A').getbbox() == (0, 0, 256, 216)
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print(f"PASS: approved PNG identity, exact 256x216 tight alpha, original {len(before['items'])} records unchanged; {len(now['items'])} total, {len(registrations)} registered necklaces retained" + ('; compiled PNG byte identity' if compiled else ''))


def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()}
    changed = sorted(p for p, h in before.items() if after.get(p) != h)
    new = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    owned = sorted([RUNTIME, RUNTIME + '.meta'])
    concurrent = sorted(set(new) - set(owned))
    receipts = {receipt['runtime']: receipt for source in read(ACTIVE)['sources'] for receipt in read(ROOT / source)['receipts']}
    for p in concurrent:
        png = p.removesuffix('.meta')
        assert png in receipts, f'Unregistered concurrent addition: {p}'
        assert sha(ROOT / png) == receipts[png]['sha256'] == sha(ROOT / receipts[png]['master'])
    concurrent_changed = [dict(path=p, before=before[p], after=after.get(p)) for p in changed if p != 'assets/resources/data/backpack-catalog.json']
    result = dict(changed=changed, ownedChanged=['assets/resources/data/backpack-catalog.json'], concurrentChanged=concurrent_changed, added=new, ownedAdded=owned, concurrentRegisteredAdditions=concurrent, removed=removed, unchanged=sum(after.get(p) == h for p, h in before.items()))
    save(REPORT / 'scope.json', result)
    assert 'assets/resources/data/backpack-catalog.json' in changed
    assert set(owned).issubset(new), new
    assert not removed
    demo_before = read(REPORT / 'demo-before-hashes.json')
    demo_after = {p.relative_to(WORK / 'Demo').as_posix(): sha(p) for d in ['assets', 'tools', 'docs', 'art-source'] for p in (WORK / 'Demo' / d).rglob('*') if p.is_file()}
    result['demoUnchanged'] = demo_before == demo_after
    result['demoProtectedFiles'] = len(demo_before)
    save(REPORT / 'scope.json', result)
    print('PASS runtime scope:', result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare', 'install', 'verify', 'compiled', 'scope'])
    action = parser.parse_args().action
    if action == 'compiled':
        verify(True)
    else:
        globals()[action]()

"""Install the approved Holy War Necklace without changing existing equipment or art."""
from pathlib import Path
from PIL import Image
import argparse
import hashlib
import json
import shutil
import uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'shengzhan-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-shengzhan-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/mir-accessory-shengzhan-necklace-8x-20261103/圣战项链.png'
APPROVED_SHA = '2a6183830ff22c4cb7d4079d7d501fee4cd372831b2a85705d06154c89c8d944'
STATS_URL = 'https://raw.githubusercontent.com/debugeek/OpenMir2/9f3b9b6ef4dd4510a6c182f6ba39d555bcd8df63/configs/items/accessories/%E5%9C%A3%E6%88%98%E9%A1%B9%E9%93%BE.json'


def read(p):
    return json.loads(p.read_text(encoding='utf-8'))


def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def prepare():
    assert not (REPORT / 'before-hashes.json').exists(), 'Keep the original integration baseline'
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
    for name in ['圣战项链.png', 'generated-original.png', 'prompt.txt', 'source.json', 'source-items-229.png', 'original-items-nearest-16x.png']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    refs = SOURCE / 'references'
    refs.mkdir(exist_ok=True)
    for name in ['王室戒指.png', '兽牙项链.png']:
        shutil.copy2(WORK / 'outputs/mir-accessory-prompt-20261030/references' / name, refs / name)
    # The checked-in client mapping independently agrees with the pinned OpenMir2 data.
    mapping = next(i for i in read(WORK / '传奇图鉴/tools/reference_item_mapping.json') if i['Name'] == '圣战项链')
    stats = read(SOURCE / 'openmir2-holy-necklace.json')
    assert [mapping['Dc'], mapping['DcMax']] == [stats['stats']['min_attack'], stats['stats']['max_attack']] == [3, 6]
    assert mapping['ImgIndex'] == stats['looks'] == 229
    save(SOURCE / 'local-reference-item.json', mapping)
    item = dict(id=ITEM_ID, name='圣战项链', kind='necklace', equipId='shengzhan-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=248, height=200, displayRotation=0, rank=3, tier='', attack=[3, 6])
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
        old_uid = meta['uuid']
        new_uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + RUNTIME))
        meta = json.loads(json.dumps(meta).replace(old_uid, new_uid).replace('necklace-green-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=248, height=200, rawWidth=248, rawHeight=200, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/02_装备/名称参考图/圣战项链_items_229.png',
                        sourceSubject=[31, 25], scale=8, outputSize=[248, 200],
                        attackSource=dict(file=(SOURCE / 'openmir2-holy-necklace.json').relative_to(ROOT).as_posix(),
                                          snapshot='openmir2-holy-necklace.json', marker='"name": "圣战项链"',
                                          format='openmir2', url=STATS_URL, attack=[3, 6],
                                          corroboration='传奇图鉴/tools/reference_item_mapping.json'),
                        tier=None, tierPolicy='Unspecified; existing plain fallback, no quality effect.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE / APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
    save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/shengzhan-necklace.py'))
    verify()


def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    registration = read(SOURCE / 'registration.json')
    current = {i['id']: i for i in now['items']}
    assert len(current) == len(now['items']), 'Duplicate equipment ID'
    assert all(current[i['id']] == i for i in before['items']), 'Existing equipment changed'
    assert current[ITEM_ID] == registration['item']
    assert {k:v for k,v in now.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT / RUNTIME)
    assert im.mode == 'RGBA' and im.size == (248, 200) and im.getchannel('A').getbbox() == (0, 0, 248, 200)
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print(f"PASS: approved 248x200 tight PNG, baseline {len(before['items'])} records and common display settings unchanged; {len(registrations)} registered necklaces retained" + ('; compiled PNG byte identity' if compiled else ''))


def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()}
    result = dict(changed=[p for p, h in before.items() if after.get(p) != h],
                  added=sorted(set(after) - set(before)), removed=sorted(set(before) - set(after)),
                  unchanged=sum(after.get(p) == h for p, h in before.items()))
    result['ownChanged'] = ['assets/resources/data/backpack-catalog.json']
    result['ownAdded'] = sorted([RUNTIME, RUNTIME + '.meta'])
    result['concurrentChanged'] = [p for p in result['changed'] if p not in result['ownChanged']]
    result['concurrentAdded'] = [p for p in result['added'] if p not in result['ownAdded']]
    save(REPORT / 'scope.json', result)
    assert all(p in result['added'] for p in result['ownAdded']), result
    assert not result['removed']
    print('PASS runtime scope:', result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare', 'install', 'verify', 'compiled', 'scope'])
    action = parser.parse_args().action
    if action == 'compiled':
        verify(True)
    else:
        globals()[action]()

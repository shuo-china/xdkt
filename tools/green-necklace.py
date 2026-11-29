"""Append the user-approved Green Necklace; never redraw or re-encode the PNG."""
from pathlib import Path
from PIL import Image
import argparse
import hashlib
import json
import shutil
import uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'green-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-green-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/green-necklace-20261103/绿色项链.png'
APPROVED_SHA = '08a45073caebef6ca4f2cc02f241735bf5c1b1b14c3b86ded63f33c52e46ac4d'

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
                'tools/test.cjs', 'tools/equipment-drop-test.cjs', 'tools/verify-resources.py', 'tools/ghost-necklace-browser-test.cjs']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    print('Captured integration baseline')

def install():
    assert (REPORT / 'before-hashes.json').exists()
    assert sha(APPROVED) == APPROVED_SHA
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['绿色项链.png', 'generated-original.png', 'prompt.txt', 'source.json', 'finalize.py']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    shutil.copytree(APPROVED.parent / 'references', SOURCE / 'references', dirs_exist_ok=True)
    stat = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/classic-accessories.txt'
    assert '绿色项链 |\n|\n2-5 |' in stat.read_text(encoding='utf-8').replace('\r', '')
    shutil.copy2(stat, SOURCE / 'classic-accessories.txt')
    item = dict(id=ITEM_ID, name='绿色项链', kind='necklace', equipId='green-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=216, height=224, displayRotation=0, rank=2, tier='', attack=[2, 5])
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
        template = ROOT / 'assets/resources/art/backpack/icons/necklace-ghost-necklace-8x-20261103.png.meta'
        meta = read(template)
        old_uid = meta['uuid']
        new_uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + RUNTIME))
        meta = json.loads(json.dumps(meta).replace(old_uid, new_uid).replace('necklace-ghost-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=216, height=224, rawWidth=216, rawHeight=224, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/02_装备/名称参考图/绿色项链_items_240.png',
                        sourceSubject=[27, 28], scale=8, outputSize=[216, 224],
                        attackSource=dict(file=stat.relative_to(WORK).as_posix(), attack=[2, 5], description='Archived classic accessory table; Green Necklace row.'),
                        tier=None, tierPolicy='Unspecified; use existing plain fallback, no quality effect.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE/APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
    save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/green-necklace.py'))
    verify()

def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    registration = read(SOURCE / 'registration.json')
    assert now['items'] == before['items'] + [registration['item']]
    assert len(now['items']) == 54
    assert {k:v for k,v in now.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT / RUNTIME).convert('RGBA')
    assert im.size == (216, 224) and im.getchannel('A').getbbox() == (0, 0, 216, 224)
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print('PASS: approved PNG identity, exact 216x224 tight alpha, original 53 records unchanged; 54 total, both necklaces retained' + ('; compiled PNG byte identity' if compiled else ''))

def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed = [p for p, h in before.items() if after.get(p) != h]
    new = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    result = dict(changed=changed, added=new, removed=removed, unchanged=sum(after.get(p)==h for p,h in before.items()))
    save(REPORT / 'scope.json', result)
    assert changed == ['assets/resources/data/backpack-catalog.json'], changed
    assert new == sorted([RUNTIME, RUNTIME + '.meta']), new
    assert not removed
    print('PASS runtime scope:', result)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare','install','verify','compiled','scope'])
    action = parser.parse_args().action
    if action == 'compiled': verify(True)
    else: globals()[action]()

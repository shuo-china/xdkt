"""Install the approved Tianlong Necklace without changing existing equipment."""
from pathlib import Path
from PIL import Image
import argparse
import hashlib
import json
import shutil
import uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'tianlong-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-tianlong-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/天龙项链-8倍-20261103/天龙项链.png'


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
                'tools/test.cjs', 'tools/equipment-drop-test.cjs', 'tools/popup-state-test.cjs',
                'tools/verify-resources.py', 'tools/ghost-necklace-browser-test.cjs']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    save(REPORT / 'approved.json', dict(sha256=sha(APPROVED), path=str(APPROVED)))
    print('Captured integration baseline')


def install():
    assert sha(APPROVED) == read(REPORT / 'approved.json')['sha256']
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['天龙项链.png', '天龙项链-生成原稿.png', 'prompt.txt', '制作记录.json']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    shutil.copytree(APPROVED.parent / 'references', SOURCE / 'references', dirs_exist_ok=True)
    stat = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/tianlong-accessories.txt'
    assert '天龙项链(战)\n攻击3-9\n幸运+2\n需要等级60' in stat.read_text(encoding='utf-8').replace('\r', '')
    shutil.copy2(stat, SOURCE / 'tianlong-accessories.txt')
    item = dict(id=ITEM_ID, name='天龙项链', kind='necklace', equipId='tianlong-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=264, height=240, displayRotation=0, rank=3, tier='天龙', attack=[3, 9])
    catalog = read(CATALOG)
    existing = next((i for i in catalog['items'] if i['id'] == ITEM_ID), None)
    if existing is None:
        catalog['items'].append(item)
        save(CATALOG, catalog)
    else:
        assert existing == item, 'Do not overwrite later revisions'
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
        data.update(width=264, height=240, rawWidth=264, rawHeight=240, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/06_共享与待确认素材/items/frames/000823.png', catalogId='necklaces-0959',
                        sourceSubject=[33, 30], scale=8, outputSize=[264, 240],
                        attackSource=dict(file=stat.relative_to(WORK).as_posix(), snapshot='tianlong-accessories.txt',
                                          row='天龙项链(战)', attack=[3, 9], marker='天龙项链(战)\n攻击3-9\n幸运+2\n需要等级60'),
                        archivedOnly=dict(luck=2, level=60, antiDrop=6, note='Runtime currently applies attack only; no new set bonuses or extra stat mechanics.'),
                        tier='天龙', rankPolicy='Third installed necklace; inventory ordering only.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE/APPROVED.name).relative_to(ROOT).as_posix(), sha256=sha(APPROVED))])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
        save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/tianlong-necklace.py'))
    verify()


def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    registration = read(SOURCE / 'registration.json')
    original_ids = {i['id'] for i in before['items']}
    assert [i for i in now['items'] if i['id'] in original_ids] == before['items']
    assert [i for i in now['items'] if i['id'] == ITEM_ID] == [registration['item']]
    assert {k:v for k,v in now.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == read(REPORT / 'approved.json')['sha256']
    im = Image.open(ROOT / RUNTIME).convert('RGBA')
    assert im.size == (264, 240) and im.getchannel('A').getbbox() == (0, 0, 264, 240)
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    for reg in registrations:
        for receipt in reg['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled and (reg['item']['id'] in original_ids or reg['item']['id'] == ITEM_ID):
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print('PASS: approved 264x240 tight RGBA, all prior catalog records preserved, sourced attack 3-9, concurrent necklace additions retained' + ('; compiled PNG byte identity' if compiled else ''))


def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed = [p for p, h in before.items() if after.get(p) != h]
    new = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    task_added = sorted([RUNTIME, RUNTIME + '.meta'])
    result = dict(changed=changed, added=new, removed=removed, unchanged=sum(after.get(p)==h for p,h in before.items()),
                  taskChanged=['assets/resources/data/backpack-catalog.json'], taskAdded=task_added,
                  concurrentChanged=[p for p in changed if p != 'assets/resources/data/backpack-catalog.json'],
                  concurrentAdded=[p for p in new if p not in task_added])
    save(REPORT / 'scope.json', result)
    assert 'assets/resources/data/backpack-catalog.json' in changed
    assert all(p in new for p in task_added)
    assert not removed
    print('PASS runtime scope:', result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare','install','verify','compiled','scope'])
    action = parser.parse_args().action
    if action == 'compiled': verify(True)
    else: globals()[action]()

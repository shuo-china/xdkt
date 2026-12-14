"""Install and verify the user-approved Thunder Necklace without changing its PNG."""
from pathlib import Path
from PIL import Image
import argparse, hashlib, json, shutil, uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'thunder-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ACTIVE = ROOT / 'art-source/accessories/necklaces-active.json'
ITEM_ID = 'necklace-thunder-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/mir-accessory-leiting-necklace-20261103/雷霆项链.png'
APPROVED_SHA = '493a74951c2fea49a20b8d12cfcbeac7401b2b02a6df4fc281399521468ea74c'
STAT = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/180-armor.txt'

def read(p):
    return json.loads(p.read_text(encoding='utf-8'))

def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def prepare():
    assert not (REPORT / 'before-hashes.json').exists(), 'Never replace the integration baseline'
    assert not any(i['id'] == ITEM_ID for i in read(CATALOG)['items'])
    save(REPORT / 'before-hashes.json', {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()})
    for rel in ['assets/resources/data/backpack-catalog.json', 'art-source/accessories/necklaces-active.json',
                'tools/test.cjs', 'tools/equipment-drop-test.cjs', 'tools/verify-resources.py', 'tools/popup-state-test.cjs']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    print('Captured integration baseline')

def install():
    assert (REPORT / 'before-hashes.json').exists()
    assert sha(APPROVED) == APPROVED_SHA
    assert '雷霆项链 |\n45 |\n1 |\n7 |\n3-7 |' in STAT.read_text(encoding='utf-8-sig').replace('\r', '')
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['雷霆项链.png', 'generated-original.png', 'prompt.txt', 'source.json', 'items-000781-original.png']:
        shutil.copy2(APPROVED.parent / name, SOURCE / name)
    refs = SOURCE / 'references'
    refs.mkdir(exist_ok=True)
    for name in ['王室戒指.png', '兽牙项链.png']:
        shutil.copy2(WORK / 'outputs/mir-accessory-prompt-20261030/references' / name, refs / name)
    shutil.copy2(STAT, SOURCE / STAT.name)
    item = dict(id=ITEM_ID, name='雷霆项链', kind='necklace', equipId='thunder-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=248, height=240, displayRotation=0, rank=3, tier='', attack=[3, 7])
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
        old = meta['uuid']; new = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + RUNTIME))
        meta = json.loads(json.dumps(meta).replace(old, new).replace('necklace-green-necklace-8x-20261103', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=248, height=240, rawWidth=248, rawHeight=240, trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
        data.pop('vertices', None)
        save(meta_path, meta)
    registration = dict(version=VERSION, item=item, approvedForRuntime=True, newImageGenerations=0,
                        originalItems='传奇图鉴/06_共享与待确认素材/items/frames/000781.png',
                        sourceSubject=[31, 30], scale=8, outputSize=[248, 240],
                        attackSource=dict(file=STAT.relative_to(WORK).as_posix(), snapshot=STAT.name, attack=[3, 7],
                                          description='Archived 180 armor/accessory table, Thunder Necklace row, lines 341-345. Reference values only.'),
                        tier=None, tierPolicy='Unspecified; existing plain fallback, no inferred quality effects.',
                        receipts=[dict(runtime=RUNTIME, master=(SOURCE/APPROVED.name).relative_to(ROOT).as_posix(), sha256=APPROVED_SHA)])
    save(SOURCE / 'registration.json', registration)
    active = read(ACTIVE)
    sources = active.get('sources', [active['source']])
    current = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
    if current not in sources:
        sources.append(current)
    save(ACTIVE, dict(version=VERSION, source=current, sources=sources, tool='tools/thunder-necklace.py'))
    verify()

def verify(compiled=False):
    before = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    now = read(CATALOG)
    reg = read(SOURCE / 'registration.json')
    assert next(i for i in now['items'] if i['id'] == ITEM_ID) == reg['item']
    # Other chats may append necklaces or update their own registered sort ranks.
    assert [i for i in now['items'] if i['kind'] != 'necklace'] == [i for i in before['items'] if i['kind'] != 'necklace']
    assert set(i['id'] for i in before['items']).issubset(i['id'] for i in now['items'])
    assert {k:v for k,v in now.items() if k != 'items'} == {k:v for k,v in before.items() if k != 'items'}
    assert sha(APPROVED) == sha(ROOT / RUNTIME) == sha(SOURCE / APPROVED.name) == APPROVED_SHA
    im = Image.open(ROOT / RUNTIME)
    assert im.mode == 'RGBA' and im.size == (248,240) and im.getchannel('A').getbbox() == (0,0,248,240)
    original = WORK / reg['originalItems']
    assert sha(original) == sha(SOURCE / 'items-000781-original.png')
    bounds = Image.open(original).convert('RGBA').getchannel('A').getbbox()
    assert ((bounds[2]-bounds[0])*8, (bounds[3]-bounds[1])*8) == im.size
    assert sha(STAT) == sha(SOURCE / STAT.name)
    assert '雷霆项链 |\n45 |\n1 |\n7 |\n3-7 |' in (SOURCE / STAT.name).read_text(encoding='utf-8-sig').replace('\r','')
    registrations = [read(ROOT / s) for s in read(ACTIVE)['sources']]
    assert [r['item'] for r in registrations] == [i for i in now['items'] if i['kind'] == 'necklace']
    for r in registrations:
        for receipt in r['receipts']:
            assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == receipt['sha256']
            if compiled:
                uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
                png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
                assert sha(png) == receipt['sha256'], png
    print(f"PASS: exact approved 248x240 tight PNG, sourced attack 3-7; original 52 non-necklace records unchanged; {len(now['items'])} total, {len(registrations)} registered necklaces retained" + ('; compiled PNG byte identity' if compiled else ''))

def scope():
    before = read(REPORT / 'before-hashes.json')
    after = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed = [p for p,h in before.items() if after.get(p) != h]
    new = sorted(set(after)-set(before)); removed = sorted(set(before)-set(after))
    own_new = sorted([RUNTIME, RUNTIME+'.meta'])
    concurrent = [p for p in new if p not in own_new]
    existing_revisions = []
    old_items = {i['id']:i for i in read(REPORT/'before/assets/resources/data/backpack-catalog.json')['items']}
    for item in read(CATALOG)['items']:
        if item['id'] in old_items and item != old_items[item['id']]:
            existing_revisions.append(dict(id=item['id'], before=old_items[item['id']], after=item))
    result = dict(changed=['assets/resources/data/backpack-catalog.json'], concurrentChanged=[p for p in changed if p != 'assets/resources/data/backpack-catalog.json'], added=own_new, concurrentAdded=concurrent, concurrentCatalogRevisions=existing_revisions, removed=removed, unchanged=sum(after.get(p)==h for p,h in before.items()), policy='Only this necklace PNG/meta and catalog entry are authored here. Concurrent imports and runtime edits are observed and preserved; no restoration from baseline.')
    save(REPORT/'scope.json', result)
    assert 'assets/resources/data/backpack-catalog.json' in changed
    assert set(own_new).issubset(new), new
    registrations = [read(ROOT/s) for s in read(ACTIVE)['sources']]
    owned = {x for r in registrations for receipt in r['receipts'] for x in [receipt['runtime'], receipt['runtime']+'.meta']}
    assert all(p in owned for p in concurrent), concurrent
    assert not removed
    print('PASS runtime scope:', result)

if __name__ == '__main__':
    parser=argparse.ArgumentParser();parser.add_argument('action', choices=['prepare','install','verify','compiled','scope'])
    action=parser.parse_args().action
    if action == 'compiled': verify(True)
    else: globals()[action]()

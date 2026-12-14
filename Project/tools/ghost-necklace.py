"""Install/verify the approved eight-times Ghost Necklace without regenerating art."""
from pathlib import Path
from PIL import Image
import argparse, hashlib, json, shutil, uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'ghost-necklace-installed-20261103'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
ITEM_ID = 'necklace-ghost-necklace-8x-20261103'
RUNTIME = 'assets/resources/art/backpack/icons/' + ITEM_ID + '.png'
APPROVED = WORK / 'outputs/ghost-necklace-20261103/幽灵项链-8倍-240x224.png'

def read(p):
    return json.loads(p.read_text(encoding='utf-8'))

def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def install():
    assert (REPORT / 'before-hashes.json').exists(), 'Capture the integration baseline first'
    SOURCE.mkdir(parents=True, exist_ok=True)
    origin = APPROVED.parent
    for name in ['幽灵项链-8倍-240x224.png', '幽灵项链_items_219.png', 'generated-original.png', 'prompt.txt', 'verification.json']:
        shutil.copy2(origin / name, SOURCE / name)
    refs = SOURCE / 'references'
    refs.mkdir(exist_ok=True)
    for name in ['王室戒指.png', '兽牙项链.png']:
        shutil.copy2(WORK / 'outputs/mir-accessory-prompt-20261030/references' / name, refs / name)
    stat_source = WORK / '传奇图鉴/04_资料与索引/已制作装备属性-20261030/sources/classic-accessories.txt'
    stat_text = stat_source.read_text(encoding='utf-8')
    assert '幽灵项链 |\n24 |\n0-5 |' in stat_text.replace('\r', '')
    shutil.copy2(stat_source, SOURCE / 'classic-accessories.txt')
    item = dict(id=ITEM_ID, name='幽灵项链', kind='necklace', equipId='ghost-necklace-8x-20261103',
                texture=RUNTIME.removeprefix('assets/resources/').removesuffix('.png'),
                width=240, height=224, displayRotation=0, rank=1, tier='', attack=[0, 5])
    catalog = read(CATALOG)
    existing = next((i for i in catalog['items'] if i['id'] == ITEM_ID), None)
    if existing is None:
        catalog['items'].append(item)
    else:
        assert existing == item, 'Do not overwrite a later item revision'
    save(CATALOG, catalog)
    target = ROOT / RUNTIME
    shutil.copy2(APPROVED, target)
    meta_path = Path(str(target) + '.meta')
    if not meta_path.exists():
        meta = read(ROOT / 'assets/resources/art/backpack/icons/ring-dragon-ring-8x-20261030.png.meta')
        old = meta['uuid']; new = str(uuid.uuid4())
        meta = json.loads(json.dumps(meta).replace(old, new).replace('ring-dragon-ring-8x-20261030', ITEM_ID))
        data = meta['subMetas']['f9941']['userData']
        data.update(width=240, height=224, rawWidth=240, rawHeight=224, trimX=0, trimY=0, offsetX=0, offsetY=0, trimType='none')
        data.pop('vertices', None)
        save(meta_path, meta)
    master = (SOURCE / APPROVED.name).relative_to(ROOT).as_posix()
    registration = dict(version=VERSION, item=item, newImageGenerations=0, approvedForRuntime=True,
                        originalItems='传奇图鉴/02_装备/名称参考图/幽灵项链_items_219.png',
                        sourceSubject=[30, 28], scale=8, outputSize=[240, 224],
                        attackSource=dict(file=stat_source.relative_to(WORK).as_posix(), attack=[0, 5],
                                          description='Local archived classic accessory table; level 24 row. No extrapolated attack values.'),
                        tier=None, tierPolicy='Unspecified: existing plain frame fallback, no quality effects.',
                        receipts=[dict(runtime=RUNTIME, master=master, sha256=sha(target))])
    save(SOURCE / 'registration.json', registration)
    active_path = ROOT / 'art-source/accessories/necklaces-active.json'
    current = (SOURCE/'registration.json').relative_to(ROOT).as_posix()
    active = read(active_path) if active_path.exists() else dict(version=VERSION, source=current, tool='tools/ghost-necklace.py')
    sources = active.get('sources', [active['source']])
    if current not in sources: sources.append(current)
    active['sources'] = sources
    save(active_path, active)
    verify()

def verify(compiled=False):
    registration = read(SOURCE / 'registration.json')
    catalog = read(CATALOG)
    old = read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    assert catalog['items'][:len(old['items'])] == old['items'], 'The original 52 equipment records must remain exact'
    assert len(catalog['items']) >= 53
    assert next(i for i in catalog['items'] if i['id'] == ITEM_ID) == registration['item']
    assert catalog['equipmentDisplay'] == old['equipmentDisplay'] == dict(baseWidth=400, baseHeight=400)
    for receipt in registration['receipts']:
        assert sha(ROOT / receipt['runtime']) == sha(ROOT / receipt['master']) == sha(APPROVED) == receipt['sha256']
        image = Image.open(ROOT / receipt['runtime']).convert('RGBA')
        assert image.size == (240, 224) and image.getchannel('A').getbbox() == (0, 0, 240, 224)
        if compiled:
            uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
            png = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(png) == receipt['sha256'], png
    print('PASS: approved 240x224 PNG byte identity, Ghost Necklace retained, original 52 exact, 400px common geometry' + ('; compiled PNG identical' if compiled else ''))

def scope():
    before = read(REPORT / 'before-hashes.json')
    changed = []; missing = []
    for rel, digest in before.items():
        p = WORK / rel
        if not p.exists(): missing.append(rel)
        elif sha(p) != digest: changed.append(rel)
    new = [p.relative_to(WORK).as_posix() for p in (ROOT/'assets').rglob('*') if p.is_file() and p.relative_to(WORK).as_posix() not in before]
    assert not [p for p in missing if p.startswith('Project/')], missing
    concurrent_demo = [p for p in changed if p.startswith('Demo/')]
    project_changed = [p for p in changed if p.startswith('Project/')]
    allowed = {'Project/assets/scripts/'+name+'.ts' for name in ['Equipment','ProjectUIState','EquipmentViews','EquipmentPresentation','PopupManager','PopupSkin','ProjectDebug']}
    allowed.add('Project/assets/resources/data/backpack-catalog.json')
    assert set(project_changed) == allowed, project_changed
    assert sorted(new) == sorted(['Project/'+RUNTIME, 'Project/'+RUNTIME+'.meta']), new
    save(REPORT/'scope.json', dict(changed=project_changed, new=new, removed=[p for p in missing if p.startswith('Project/')],
                                 projectUnchanged=sum(p.startswith('Project/') for p in before)-len(project_changed),
                                 concurrentDemoChanges=concurrent_demo, concurrentDemoMissing=[p for p in missing if p.startswith('Demo/')],
                                 demoPolicy='This task makes no Demo writes. Concurrent forest-square map/source/test changes are observed and preserved; no Demo byte-identity claim.'))
    print('PASS scope:', len(project_changed), 'changed Project runtime files;', len(new), 'new;', len(concurrent_demo), 'concurrent Demo changes observed and preserved')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('action', choices=['install','verify','compiled','scope'])
    action = parser.parse_args().action
    if action == 'install': install()
    elif action == 'scope': scope()
    else: verify(action == 'compiled')

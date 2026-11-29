"""Export the eight approved healing-stone designs at the existing accessory scale."""
from pathlib import Path
from PIL import Image
import argparse, hashlib, json, shutil, uuid

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent
VERSION = 'recovery-stones-installed-20261104'
SOURCE = ROOT / 'art-source/accessories' / VERSION
REPORT = ROOT / 'reports' / VERSION
APPROVED = WORK / 'outputs/recovery-stones-topheroes-design-20261104'
CATALOG = ROOT / 'assets/resources/data/recovery-stones.json'
ACTIVE = ROOT / 'art-source/accessories/recovery-stones-active.json'
NAMES = ['原生血晶', '铜托血石', '银爪血石', '金叶血石', '曜阳血石', '灵翼血石', '王冠血石', '圣耀血石']
LONG_EDGE = 224  # Median current ring / bracelet / necklace source extent.

def read(p): return json.loads(p.read_text(encoding='utf-8'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def hashes(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob('*') if p.is_file()}

def prepare():
    assert not (REPORT / 'before-assets.json').exists(), 'Never replace the baseline'
    save(REPORT / 'before-assets.json', hashes(ROOT / 'assets'))
    save(REPORT / 'before-demo-assets.json', hashes(WORK / 'Demo/assets'))
    for rel in ['assets/scripts/Equipment.ts', 'assets/scripts/ProjectUIState.ts', 'assets/scripts/EquipmentViews.ts',
                'assets/scripts/PopupManager.ts', 'assets/scripts/ProjectDebug.ts', 'assets/scripts/DemoGame.ts',
                'assets/scripts/EquipmentPresentation.ts', 'assets/resources/data/backpack-catalog.json',
                'tools/verify-resources.py', 'tools/popup-browser-test.cjs', 'package.json', 'resource-manifest.json']:
        dest = REPORT / 'before' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dest)
    for p in (ROOT / 'assets').rglob('*.meta'):
        dest = REPORT / 'before-meta' / p.relative_to(ROOT / 'assets')
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
    print('Captured Project and Demo asset baselines')

def export():
    assert (REPORT / 'before-assets.json').exists()
    if ACTIVE.exists():
        assert read(ACTIVE)['version'] == VERSION, 'Do not replace a later healing-stone revision'
    SOURCE.mkdir(parents=True, exist_ok=True)
    for name in ['design-prompts.json', 'generation-receipts.json', 'assets-manifest.json', 'reference-files.json', 'topheroes-style-reference.png', 'eight-tier-recovery-stones-preview.png', 'README.txt']:
        shutil.copy2(APPROVED / name, SOURCE / name)
    approved = read(APPROVED / 'assets-manifest.json')
    items, receipts = [], []
    template = read(ROOT / 'assets/resources/art/backpack/icons/necklace-green-necklace-8x-20261103.png.meta')
    for i, name in enumerate(NAMES, 1):
        original = APPROVED / f'tier-{i:02}.png'
        assert sha(original) == approved[i-1]['sha256']
        shutil.copy2(original, SOURCE / f'approved-tier-{i:02}.png')
        im = Image.open(original).convert('RGBA')
        bbox = im.getchannel('A').point(lambda a: 255 if a >= 24 else 0).getbbox()
        cropped = im.crop(bbox)
        scale = LONG_EDGE / max(cropped.size)
        size = tuple(round(n * scale) for n in cropped.size)
        image = cropped.resize(size, Image.Resampling.LANCZOS)
        item_id = f'recovery-stone-tier-{i:02}-20261104'
        runtime = ROOT / f'assets/resources/art/backpack/icons/{item_id}.png'
        master = SOURCE / f'tier-{i:02}.png'
        image.save(master)
        shutil.copy2(master, runtime)
        meta_path = Path(str(runtime) + '.meta')
        if not meta_path.exists():
            old = template['uuid']
            uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + runtime.relative_to(ROOT).as_posix()))
            meta = json.loads(json.dumps(template).replace(old, uid).replace('necklace-green-necklace-8x-20261103', item_id))
            data = meta['subMetas']['f9941']['userData']
            data.update(width=size[0], height=size[1], rawWidth=size[0], rawHeight=size[1], trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0)
            data.pop('vertices', None)
            save(meta_path, meta)
        items.append(dict(id=item_id, name=name, kind='bloodstone', equipId=item_id,
                          texture=runtime.relative_to(ROOT / 'assets/resources').as_posix().removesuffix('.png'),
                          width=size[0], height=size[1], displayRotation=0, rank=i, tier='', attack=None))
        receipts.append(dict(tier=i, master=master.relative_to(ROOT).as_posix(), runtime=runtime.relative_to(ROOT).as_posix(),
                             approvedSha256=sha(original), crop=list(bbox), size=list(size), sha256=sha(master)))
    catalog = dict(version=VERSION, defaultId=items[0]['id'], mode='appearance-only', removable=False, droppable=False, items=items)
    if CATALOG.exists():
        assert read(CATALOG) == catalog, 'Do not replace later gameplay values or progression rules'
    else:
        save(CATALOG, catalog)
    meta_path = Path(str(CATALOG) + '.meta')
    if not meta_path.exists():
        save(meta_path, dict(ver='2.0.1', importer='json', imported=True,
                            uuid=str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/assets/resources/data/recovery-stones.json')),
                            files=['.json'], subMetas={}, userData={}))
    save(SOURCE / 'registration.json', dict(version=VERSION, approvedForRuntime=True, newImageGenerations=0,
         approvedDesign='outputs/recovery-stones-topheroes-design-20261104',
         exportPolicy=dict(longestSide=LONG_EDGE, sample='median of 37 current accessories', cropAlphaThreshold=24,
                           resize='uniform LANCZOS, preserve all alpha inside crop', baseWidth=400, baseHeight=400),
         catalog=catalog, receipts=receipts))
    save(ACTIVE, dict(version=VERSION, source=(SOURCE / 'registration.json').relative_to(ROOT).as_posix(), tool='tools/recovery-stones.py'))
    verify()

def verify(compiled=False):
    reg = read(SOURCE / 'registration.json')
    assert read(CATALOG) == reg['catalog']
    assert len(reg['catalog']['items']) == 8
    assert read(ROOT / 'assets/resources/data/backpack-catalog.json') == read(REPORT / 'before/assets/resources/data/backpack-catalog.json')
    for item, receipt in zip(reg['catalog']['items'], reg['receipts']):
        master, runtime = ROOT / receipt['master'], ROOT / receipt['runtime']
        assert sha(master) == sha(runtime) == receipt['sha256']
        im = Image.open(runtime)
        assert im.mode == 'RGBA' and list(im.size) == [item['width'], item['height']] == receipt['size']
        assert max(im.size) == LONG_EDGE and im.getchannel('A').getextrema() == (0, 255)
        assert item['kind'] == 'bloodstone' and item['attack'] is None
        if compiled:
            uid = read(Path(str(runtime) + '.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == receipt['sha256'], native
    print('PASS eight accessory-sized transparent stones; unchanged inventory/drop catalog' + ('; compiled PNG identity' if compiled else ''))

def scope():
    before = read(REPORT / 'before-assets.json')
    after = hashes(ROOT / 'assets')
    result = dict(changed=sorted(p for p, h in before.items() if after.get(p) != h),
                  added=sorted(set(after)-set(before)), removed=sorted(set(before)-set(after)),
                  unchanged=sum(after.get(p) == h for p, h in before.items()))
    demo_before, demo_after = read(REPORT / 'before-demo-assets.json'), hashes(WORK / 'Demo/assets')
    result['demoAssetsUnchanged'] = demo_before == demo_after
    result['concurrentDemoChanges'] = dict(
        changed=[dict(path=p, before=h, after=demo_after.get(p)) for p, h in demo_before.items() if demo_after.get(p) != h],
        added=sorted(set(demo_after)-set(demo_before)), removed=sorted(set(demo_before)-set(demo_after)))
    cave_active = WORK / 'Demo/art-source/maps/centipede-cave-active.json'
    if cave_active.exists():
        result['concurrentDemoRegistration'] = read(cave_active)
    # This tool never writes into Demo. Parallel map work must be recorded, never reverted.
    owned_changed = {f'scripts/{n}.ts' for n in ['DemoGame', 'Equipment', 'EquipmentViews', 'PopupManager', 'ProjectDebug', 'ProjectUIState']}
    owned_new = {f'resources/art/backpack/icons/recovery-stone-tier-{i:02}-20261104.png{s}' for i in range(1, 9) for s in ['', '.meta']}
    owned_new.update(['resources/data/recovery-stones.json', 'resources/data/recovery-stones.json.meta'])
    assert set(result['changed']) <= owned_changed, 'Unexpected Project change'
    assert set(result['added']) == owned_new, 'Unexpected Project additions'
    assert not result['removed']
    save(REPORT / 'scope.json', result)
    print(json.dumps(dict(changed=result['changed'], added=len(result['added']), removed=result['removed'],
                          unchanged=result['unchanged'], concurrentDemoChanged=len(result['concurrentDemoChanges']['changed'])), ensure_ascii=True))

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('action', choices=['prepare', 'export', 'verify', 'compiled', 'scope'])
    action = ap.parse_args().action
    verify(True) if action == 'compiled' else globals()[action]()

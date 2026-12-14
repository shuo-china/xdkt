"""Install the approved thunder glove PNG without changing equipment or scale."""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'thunder-glove-installed-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
DELIVERY = ROOT.parent / 'outputs/thunder-glove-20261112'
APPROVED = DELIVERY / '雷霆手套.png'
EXPECTED = '904dd4e589e05da5b221e0529aa1bc567a6d2f8db5e72c201e82efe8c254a81f'
PREVIOUS = 'e88d1f135525abfc962ef54c36625b21b3d9e1559895599252905e87ce265d0e'
ITEM = 'bracelet-thunder-wristguard-8x-20261030'
INDEX = ROOT / 'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT / 'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT / 'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
MANIFEST = ROOT / 'resource-manifest.json'

def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))

def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def rel(p):
    return p.relative_to(ROOT).as_posix()

def snapshot():
    return {rel(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}

def install():
    assert not SOURCE.exists(), 'Immutable revision exists; run verify. Never overwrite before.'
    assert sha(APPROVED) == EXPECTED
    index, active, bounds, manifest = map(read, (INDEX, ACTIVE, BOUNDS, MANIFEST))
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    previous = copy.deepcopy(row)
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == previous['sha256'] == PREVIOUS
    catalog_item = next(i for i in read(CATALOG)['items'] if i['id'] == ITEM)
    assert catalog_item['dropIconScale'] == row['dropIconScale']
    image = Image.open(APPROVED)
    assert image.mode == 'RGBA' and image.size == (512, 512)
    box = list(image.getchannel('A').getbbox())
    assert max(box[2]-box[0], box[3]-box[1]) == 512
    assert abs(512 * row['dropIconScale'] - row['legacyVisibleExtent']) < 1e-9
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    cursor, historical_hashes = previous, []
    while cursor:
        historical_hashes.append(cursor['sha256'])
        cursor = cursor.get('previousApprovedReceipt')
    # The manifest still names the archived pre-handpaint image. Validate it
    # against this item's immutable history before synchronizing its one row.
    assert record['sha256'] in historical_hashes
    assert sha(Path(record['source'])) == record['sourceSha256'] == record['sha256']
    shared = [INDEX, ACTIVE, BOUNDS, CATALOG, MANIFEST, target, Path(str(target)+'.meta')]
    guarded = {p: sha(p) for p in shared}
    baseline = snapshot()
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    save(SOURCE / 'before-assets-sha256.json', baseline)
    for p in shared:
        dest = SOURCE / 'before' / rel(p)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
    shutil.copytree(DELIVERY, SOURCE / 'creation')
    approved = SOURCE / '雷霆手套-512.png'
    shutil.copy2(APPROVED, approved)
    row.update(source=rel(approved), sourceSha256=EXPECTED, master=rel(approved), output=rel(approved),
               sha256=EXPECTED, alphaBounds=box, normalization='approved-thunder-glove-edge512-20261112',
               revisionSource=rel(SOURCE / 'registration.json'), previousApprovedReceipt=previous)
    save(SOURCE / 'registration.json', dict(
        version=VERSION, itemId=ITEM, name='雷霆护腕', appearance='雷霆手套',
        authorization='User approved the glove generated in this chat and requested replacement in game.',
        generationDuringInstallation=0, billedApiCalls=0,
        approvedPngSha256=EXPECTED, approvedPngBytesExact=True,
        normalization='Copy approved 512x512 RGBA bytes unchanged; visible512x505; no redraw/resize/rotation.',
        preserved='Name/category/ID/attack1-4/rank/tier/dropIconScale/UI transforms/meta UUID; strengthened thunder bracer and all other runtime assets.',
        previousReceipt=previous, receipts=[row], previousActive=active,
    ))
    for p, expected in guarded.items():
        assert sha(p) == expected, f'Concurrent modification; reconcile before installation: {p}'
    active['thunderGloveOverrideSource'] = rel(SOURCE / 'registration.json')
    bounds[ITEM] = [box[0]-256, 256-box[3], box[2]-256, 256-box[1]]
    record.update(sha256=EXPECTED, source=approved.as_posix(), sourceSha256=EXPECTED)
    shutil.copy2(approved, target)
    for p, value in [(INDEX,index),(ACTIVE,active),(BOUNDS,bounds),(MANIFEST,manifest)]:
        save(p, value)
    verify()

def verify(compiled=False):
    if read(ACTIVE).get('thunderGlovesPairOverrideSource'):
        import runpy
        print('Following the user-approved two-image thunder glove revision.')
        runpy.run_path(str(ROOT/'tools/thunder-gloves-approved-pair.py'))['verify'](compiled)
        return
    reg = read(SOURCE / 'registration.json')
    row = reg['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert read(ACTIVE)['thunderGloveOverrideSource'] == rel(SOURCE / 'registration.json')
    assert sha(APPROVED) == sha(ROOT / row['source']) == sha(ROOT / row['master']) == sha(ROOT / row['runtime']) == EXPECTED
    image = Image.open(ROOT / row['runtime'])
    assert image.mode == 'RGBA' and image.size == (512,512)
    assert list(image.getchannel('A').getbbox()) == row['alphaBounds'] == [0,3,512,508]
    assert image.getchannel('A').getextrema() == (0,255)
    assert sha(CATALOG) == sha(SOURCE / 'before' / rel(CATALOG))
    meta = ROOT / (row['runtime']+'.meta')
    assert sha(meta) == sha(SOURCE / 'before' / rel(meta))
    before_index = read(SOURCE / 'before' / rel(INDEX))
    assert [r for r in read(INDEX)['receipts'] if r['id'] != ITEM] == [r for r in before_index['receipts'] if r['id'] != ITEM]
    assert row['previousApprovedReceipt'] == next(r for r in before_index['receipts'] if r['id'] == ITEM)
    for p in [ACTIVE, BOUNDS]:
        current, before = read(p), read(SOURCE / 'before' / rel(p))
        if p == ACTIVE:
            del current['thunderGloveOverrideSource']
        else:
            current.pop(ITEM); before.pop(ITEM)
        assert current == before, str(p)
    before_manifest, manifest = read(SOURCE / 'before' / rel(MANIFEST)), read(MANIFEST)
    assert [r for r in manifest['resources'] if r['path'] != row['runtime']] == [r for r in before_manifest['resources'] if r['path'] != row['runtime']]
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    assert record['sha256'] == record['sourceSha256'] == sha(Path(record['source'])) == EXPECTED
    baseline, current = read(SOURCE / 'before-assets-sha256.json'), snapshot()
    changed = sorted(p for p in baseline.keys() | current.keys() if baseline.get(p) != current.get(p))
    assert changed == [row['runtime']], changed
    compiled_icons = []
    if compiled:
        for r in read(INDEX)['receipts']:
            uid = read(ROOT / (r['runtime']+'.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == sha(ROOT / r['runtime']) == r['sha256'], str(native)
            compiled_icons.append(dict(id=r['id'], sha256=r['sha256']))
    result = dict(passed=True, runtimeChanged=changed, unchangedAssets=len(baseline)-1,
                  approvedPngBytesExact=True, catalogBytesUnchanged=True, metaBytesUnchanged=True,
                  other62ReceiptsUnchanged=True, strengthenedThunderBracerUnchanged=True,
                  sha256=EXPECTED, alphaBounds=row['alphaBounds'], compiledIcons=compiled_icons)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k:v for k,v in result.items() if k != 'compiledIcons'},ensure_ascii=False))
    if compiled: print('PASS:',len(compiled_icons),'equipment compiled native PNGs match current receipts')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install','verify','compiled'])
    action = parser.parse_args().action
    install() if action == 'install' else verify(action == 'compiled')

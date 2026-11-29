"""Use the archived #03 gold-bracelet PNG as Project's gold-ring appearance."""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'gold-ring-old-bracelet-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
ITEM = 'ring-gold-ring-8x-20261030'
APPROVED = ROOT.parent / 'outputs/project-bracelets-before-20261111-12/原PNG/03-金手镯.png'
EXPECTED = '6a5fd20e847a923ea1ab2e4335c134f50404a455682fd04f5f40bc649df6cf7d'
INDEX = ROOT / 'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT / 'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT / 'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
MANIFEST = ROOT / 'resource-manifest.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def relative(path):
    return path.relative_to(ROOT).as_posix()


def snapshot():
    return {relative(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}


def install():
    assert not SOURCE.exists(), 'Revision already exists; never overwrite its before archive.'
    assert sha(APPROVED) == EXPECTED, 'Approved archived #03 PNG changed.'
    gallery = read(APPROVED.parents[1] / 'manifest.json')
    approved_row = next(r for r in gallery['items'] if r['index'] == 3)
    assert approved_row['name'] == '金手镯' and approved_row['sha256'] == EXPECTED
    index = read(INDEX)
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    previous = copy.deepcopy(row)
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == row['sha256']
    catalog_item = next(i for i in read(CATALOG)['items'] if i['id'] == ITEM)
    assert catalog_item['name'] == '金戒指' and catalog_item['kind'] == 'ring'
    assert (ROOT / 'assets/resources' / (catalog_item['texture'] + '.png')) == target
    before_manifest = read(MANIFEST)
    manifest_row = next(r for r in before_manifest['resources'] if r['path'] == row['runtime'])
    assert manifest_row['sha256'] == previous['sha256']
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    save(SOURCE / 'before-assets-sha256.json', snapshot())
    for original in [INDEX, ACTIVE, BOUNDS, CATALOG, MANIFEST, target, Path(str(target) + '.meta')]:
        backup = SOURCE / 'before' / relative(original)
        backup.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, backup)
    for original in (ROOT / 'assets/resources/spine/outfits').rglob('human.png.meta'):
        backup = SOURCE / 'before' / relative(original)
        backup.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, backup)
    master = SOURCE / 'approved-gold-bracelet-512.png'
    shutil.copy2(APPROVED, master)
    with Image.open(master) as image:
        assert image.mode == 'RGBA' and image.size == (512, 512)
        box = list(image.getchannel('A').getbbox())
        assert max(box[2] - box[0], box[3] - box[1]) == 420
    row.update(source=relative(master), sourceSha256=EXPECTED, master=relative(master),
               output=relative(master), sha256=EXPECTED, alphaBounds=box,
               normalization='approved-existing-icon-byte-copy',
               revisionSource=relative(SOURCE / 'registration.json'), previousApprovedReceipt=previous)
    registration = dict(
        version=VERSION, itemId=ITEM, name='金戒指',
        authorization='User explicitly requested the old gallery #03 gold-bracelet artwork replace the in-game gold-ring artwork.',
        approvedGallery=str(APPROVED), approvedGalleryItem=approved_row,
        generationCalls=0, billedApiCalls=0, normalization='Exact copy of approved 512x512 RGBA PNG; no repainting, resizing, rotation or re-encoding.',
        previousReceipt=previous, receipts=[row],
        preserved='Gold-ring name, stable ID, ring category, attack 1-1, tier/rank, catalog bytes, display and drop scales, PNG meta/UUID, other equipment and game logic.',
    )
    save(SOURCE / 'registration.json', registration)
    shutil.copy2(master, target)
    save(INDEX, index)
    active = read(ACTIVE)
    active['goldRingOverrideSource'] = relative(SOURCE / 'registration.json')
    save(ACTIVE, active)
    bounds = read(BOUNDS)
    bounds[ITEM] = [box[0] - 256, 256 - box[3], box[2] - 256, 256 - box[1]]
    save(BOUNDS, bounds)
    manifest = copy.deepcopy(before_manifest)
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    record.update(sha256=EXPECTED, source=master.as_posix(), sourceSha256=EXPECTED)
    save(MANIFEST, manifest)
    verify()


def verify(compiled=False):
    registration = read(SOURCE / 'registration.json')
    row = registration['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert read(ACTIVE)['goldRingOverrideSource'] == relative(SOURCE / 'registration.json')
    assert sha(APPROVED) == sha(ROOT / row['source']) == sha(ROOT / row['runtime']) == EXPECTED
    with Image.open(ROOT / row['runtime']) as image:
        assert image.mode == 'RGBA' and image.size == (512, 512)
        assert list(image.getchannel('A').getbbox()) == row['alphaBounds']
    assert sha(CATALOG) == sha(SOURCE / 'before' / relative(CATALOG))
    assert sha(ROOT / (row['runtime'] + '.meta')) == sha(SOURCE / 'before' / (row['runtime'] + '.meta'))
    old_index = read(SOURCE / 'before' / relative(INDEX))
    assert [r for r in read(INDEX)['receipts'] if r['id'] != ITEM] == [r for r in old_index['receipts'] if r['id'] != ITEM]
    old_manifest = read(SOURCE / 'before' / relative(MANIFEST))
    current_manifest = read(MANIFEST)
    assert [r for r in current_manifest['resources'] if r['path'] != row['runtime']] == [r for r in old_manifest['resources'] if r['path'] != row['runtime']]
    registered = next(r for r in current_manifest['resources'] if r['path'] == row['runtime'])
    assert registered['sha256'] == registered['sourceSha256'] == EXPECTED
    baseline, current = read(SOURCE / 'before-assets-sha256.json'), snapshot()
    changed = sorted(p for p in set(baseline) | set(current) if baseline.get(p) != current.get(p))
    assert changed == [row['runtime']], changed
    compiled_icons = []
    if compiled:
        for receipt in read(INDEX)['receipts']:
            uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == sha(ROOT / receipt['runtime']) == receipt['sha256'], str(native)
            compiled_icons.append(dict(id=receipt['id'], sha256=receipt['sha256']))
    result = dict(passed=True, itemId=ITEM, runtimeChanged=changed, unchangedAssets=len(baseline)-1,
                  exactApprovedPngBytes=True, catalogBytesUnchanged=True, metaBytesUnchanged=True,
                  other62ReceiptsUnchanged=True, resourceManifestOnlyTargetUpdated=True,
                  size=[512, 512], alphaBounds=row['alphaBounds'], sha256=EXPECTED, compiledIcons=compiled_icons)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k: v for k, v in result.items() if k != 'compiledIcons'}, ensure_ascii=False))
    if compiled:
        print('PASS:', len(compiled_icons), 'registered equipment PNGs equal compiled PNG bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install', 'verify', 'compiled'])
    action = parser.parse_args().action
    if action == 'install':
        install()
    else:
        verify(action == 'compiled')

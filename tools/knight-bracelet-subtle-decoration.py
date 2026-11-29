"""Install the lightly decorated current knight bracelet with immutable provenance."""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'knight-bracelet-subtle-decoration-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
DELIVERY = ROOT.parent / 'outputs' / VERSION
APPROVED = DELIVERY / '骑士手镯-轻修饰-原图.png'
EXPECTED = '46f2b84d2a2055d243aa55e945e9fb486866bbd9d7eaaf3979168214b4dbc520'
ITEM = 'bracelet-knight-bracelet-8x-20261030'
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


def relative(p):
    return p.relative_to(ROOT).as_posix()


def snapshot():
    return {relative(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}


def package(p):
    image = Image.open(p).convert('RGBA')
    alpha = image.getchannel('A').point(lambda v: 0 if v <= 3 else v)
    image.putalpha(alpha)
    assert alpha.getbbox()
    image = image.crop(alpha.getbbox())
    size = tuple(max(1, round(v * 420 / max(image.size))) for v in image.size)
    image = image.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    final = Image.new('RGBA', (512, 512))
    final.alpha_composite(image, ((512 - size[0]) // 2, (512 - size[1]) // 2))
    return final


def install():
    assert not SOURCE.exists(), 'Immutable revision exists; run verify instead.'
    assert sha(APPROVED) == EXPECTED
    index = read(INDEX)
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    previous = copy.deepcopy(row)
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == previous['sha256']
    assert previous['sha256'] == '309640517fefa978e0902570532a8be6f0b73c49438449b01afdbc72b5f66d18'
    manifest = read(MANIFEST)
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    # This target's manifest still refers to its earlier archived star version.
    # Accept only a hash in the item's recorded immutable receipt chain, and
    # verify that manifest source itself before updating this one target row.
    chain, cursor = [], previous
    while cursor:
        chain.append(cursor['sha256'])
        cursor = cursor.get('previousApprovedReceipt')
    assert record['sha256'] in chain
    assert sha(Path(record['source'])) == record['sourceSha256'] == record['sha256']
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    save(SOURCE / 'before-assets-sha256.json', snapshot())
    originals = [INDEX, ACTIVE, BOUNDS, CATALOG, MANIFEST, target, Path(str(target) + '.meta')]
    originals.extend((ROOT / 'assets/resources/spine/outfits').rglob('human.png.meta'))
    for p in originals:
        dest = SOURCE / 'before' / relative(p)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
    raw = SOURCE / 'generated-original.png'
    shutil.copy2(APPROVED, raw)
    shutil.copy2(DELIVERY / 'prompt.txt', SOURCE / 'prompt.txt')
    shutil.copy2(DELIVERY / 'references/current-knight-bracelet.png', SOURCE / 'edit-target.png')
    master = SOURCE / 'knight-bracelet-512.png'
    image = package(raw)
    image.save(master)
    box = list(image.getchannel('A').getbbox())
    assert max(box[2] - box[0], box[3] - box[1]) == 420, box
    row.update(source=relative(raw), sourceSha256=EXPECTED, master=relative(master), output=relative(master),
               sha256=sha(master), alphaBounds=box, normalization='approved-knight-bracelet-longest420',
               revisionSource=relative(SOURCE / 'registration.json'), previousApprovedReceipt=previous)
    save(SOURCE / 'registration.json', dict(
        version=VERSION, itemId=ITEM, name='骑士手镯',
        authorization='User requested simple decoration of the current in-game knight bracelet gold band.',
        generation='One built-in image_gen edit; zero separately billed API calls.',
        generationCalls=1, billedApiCalls=0, approvedOriginalSha256=EXPECTED,
        edit='Narrow gold border and three sparse shallow gold motifs; retain silver beast-head identity and open-ring design.',
        normalization='Alpha<=3 dust removal, tight crop, premultiplied uniform LANCZOS to longest420, centered512 RGBA; no procedural art repainting.',
        previousReceipt=previous, receipts=[row],
        preserved='Item ID/name/category/tier/attack2-2/rank, catalog bytes, display and drop scale, PNG meta/UUID, all other runtime resources.',
    ))
    shutil.copy2(master, target)
    save(INDEX, index)
    active = read(ACTIVE)
    active['knightBraceletOverrideSource'] = relative(SOURCE / 'registration.json')
    save(ACTIVE, active)
    bounds = read(BOUNDS)
    bounds[ITEM] = [box[0] - 256, 256 - box[3], box[2] - 256, 256 - box[1]]
    save(BOUNDS, bounds)
    record.update(sha256=row['sha256'], source=master.as_posix(), sourceSha256=row['sha256'])
    save(MANIFEST, manifest)
    shutil.copy2(master, DELIVERY / '骑士手镯-轻修饰-512.png')
    verify()


def verify(compiled=False):
    if read(ACTIVE).get('knightLionOverrideSource'):
        import runpy
        print('Following the user-approved thicker lion-head Knight Bracelet revision.')
        runpy.run_path(str(ROOT / 'tools/knight-lion-bracelet-approved.py'))['verify'](compiled)
        return
    row = read(SOURCE / 'registration.json')['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert read(ACTIVE)['knightBraceletOverrideSource'] == relative(SOURCE / 'registration.json')
    assert sha(ROOT / row['source']) == sha(APPROVED) == EXPECTED
    assert sha(ROOT / row['master']) == sha(ROOT / row['runtime']) == row['sha256']
    with Image.open(ROOT / row['master']) as image:
        assert image.mode == 'RGBA' and image.size == (512, 512)
        assert image.tobytes() == package(ROOT / row['source']).tobytes()
        assert list(image.getchannel('A').getbbox()) == row['alphaBounds']
    assert sha(CATALOG) == sha(SOURCE / 'before' / relative(CATALOG))
    assert sha(ROOT / (row['runtime'] + '.meta')) == sha(SOURCE / 'before' / (row['runtime'] + '.meta'))
    old_index = read(SOURCE / 'before' / relative(INDEX))
    assert [r for r in read(INDEX)['receipts'] if r['id'] != ITEM] == [r for r in old_index['receipts'] if r['id'] != ITEM]
    old_manifest, manifest = read(SOURCE / 'before' / relative(MANIFEST)), read(MANIFEST)
    assert [r for r in manifest['resources'] if r['path'] != row['runtime']] == [r for r in old_manifest['resources'] if r['path'] != row['runtime']]
    baseline, current = read(SOURCE / 'before-assets-sha256.json'), snapshot()
    changed = sorted(p for p in set(baseline) | set(current) if baseline.get(p) != current.get(p))
    assert changed == [row['runtime']], changed
    compiled_icons = []
    if compiled:
        for r in read(INDEX)['receipts']:
            uid = read(ROOT / (r['runtime'] + '.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == sha(ROOT / r['runtime']) == r['sha256'], str(native)
            compiled_icons.append(dict(id=r['id'], sha256=r['sha256']))
    result = dict(passed=True, runtimeChanged=changed, unchangedAssets=len(baseline)-1,
                  catalogBytesUnchanged=True, metaBytesUnchanged=True, other62ReceiptsUnchanged=True,
                  reproducibleExport=True, sha256=row['sha256'], alphaBounds=row['alphaBounds'], compiledIcons=compiled_icons)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k: v for k, v in result.items() if k != 'compiledIcons'}, ensure_ascii=False))
    if compiled:
        print('PASS:', len(compiled_icons), 'equipment native PNGs match registered runtime bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install', 'verify', 'compiled'])
    action = parser.parse_args().action
    if action == 'install':
        install()
    else:
        verify(action == 'compiled')

"""Install the approved ring artwork without changing item identity or display scale."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'war-god-ring-local-point-installed-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
ITEM = 'ring-war-god-ring-8x-20261030'
INDEX = ROOT / 'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT / 'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT / 'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
MANIFEST = ROOT / 'resource-manifest.json'
APPROVED = Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-899c8b04-b356-40ef-a038-262366b3a083.png')
EXPECTED_APPROVED = '56dc9fca640e983e0cc0d50eceddcf027216b09c8dff12bb00c1390979c802fa'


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


def package(raw):
    image = Image.open(raw).convert('RGBA')
    # Same export-only dust treatment as the approved preview, never paint the artwork.
    alpha = image.getchannel('A').point(lambda value: 0 if value <= 5 else value)
    image.putalpha(alpha)
    crop = alpha.getbbox()
    assert crop
    image = image.crop(crop)
    size = tuple(max(1, round(value * 420 / max(image.size))) for value in image.size)
    image = image.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    image.putalpha(image.getchannel('A').point(lambda value: 0 if value <= 3 else value))
    final = Image.new('RGBA', (512, 512))
    final.alpha_composite(image, ((512 - size[0]) // 2, (512 - size[1]) // 2))
    return final


def install():
    assert not SOURCE.exists(), 'Immutable revision already exists; run verify instead.'
    assert sha(APPROVED) == EXPECTED_APPROVED, 'Approved attachment changed.'
    index = read(INDEX)
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    previous = json.loads(json.dumps(row))
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == row['sha256']
    baseline = snapshot()
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    save(SOURCE / 'before-assets-sha256.json', baseline)
    backup_files = [INDEX, ACTIVE, BOUNDS, CATALOG, target, Path(str(target) + '.meta')]
    backup_files.extend((ROOT / 'assets/resources/spine/outfits').rglob('human.png.meta'))
    for original in backup_files:
        dest = SOURCE / 'before' / relative(original)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, dest)
    raw = SOURCE / 'approved-original.png'
    shutil.copy2(APPROVED, raw)
    preview = ROOT.parent / 'outputs/war-god-ring-local-point-drop-20261112'
    for original in [preview / 'prompt.txt', preview / 'references/user-image1-local-direction.png', preview / 'references/user-image2-edit-target.png']:
        assert original.is_file(), str(original)
        shutil.copy2(original, SOURCE / original.name)
    output = SOURCE / 'war-god-ring-512.png'
    final = package(raw)
    final.save(output)
    box = list(final.getchannel('A').getbbox())
    assert max(box[2] - box[0], box[3] - box[1]) == 420
    row.update(source=relative(raw), sourceSha256=sha(raw), master=relative(output), output=relative(output),
               sha256=sha(output), alphaBounds=box, normalization='approved-ring-longest420',
               revisionSource=relative(SOURCE / 'registration.json'), previousApprovedReceipt=previous)
    registration = dict(version=VERSION, itemId=ITEM, name=row['name'], generation='Previously approved built-in image_gen output; zero new generation during installation',
                        approvedOriginal=dict(path=relative(raw), sha256=sha(raw)), previousReceipt=previous, receipts=[row],
                        normalization='Approved attachment alpha<=5 dust cutoff; alpha-tight uniform premultiplied LANCZOS to longest420, centered512 RGBA; post-resize alpha<=3 cutoff; no repainting or rotation',
                        preserved='Catalog bytes, item identity/stats, display dimensions, dropIconScale, original PNG meta UUID, other equipment, scripts, maps and save formats')
    save(SOURCE / 'registration.json', registration)
    shutil.copy2(output, target)
    save(INDEX, index)
    active = read(ACTIVE)
    active['warGodRingOverrideSource'] = relative(SOURCE / 'registration.json')
    save(ACTIVE, active)
    bounds = read(BOUNDS)
    bounds[ITEM] = [box[0] - 256, 256 - box[3], box[2] - 256, 256 - box[1]]
    save(BOUNDS, bounds)
    sync_manifest()
    verify()


def sync_manifest():
    """Reconcile this one known asset without certifying unrelated resource records."""
    row = read(SOURCE / 'registration.json')['receipts'][0]
    manifest = read(MANIFEST)
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    if record['sha256'] == row['sha256']:
        return
    assert record['sha256'] == read(SOURCE / 'registration.json')['previousReceipt']['sha256']
    backup = SOURCE / 'before/resource-manifest.json'
    assert not backup.exists(), 'Original manifest backup must remain immutable.'
    shutil.copy2(MANIFEST, backup)
    record.update(sha256=row['sha256'], source=(ROOT / row['master']).as_posix(), sourceSha256=row['sha256'])
    save(MANIFEST, manifest)
    original = read(backup)
    assert {k:v for k,v in manifest.items() if k != 'resources'} == {k:v for k,v in original.items() if k != 'resources'}
    differences = [after['path'] for before, after in zip(original['resources'], manifest['resources']) if before != after]
    assert differences == [row['runtime']], differences


def verify(compiled=False):
    registration = read(SOURCE / 'registration.json')
    row = registration['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert read(ACTIVE)['warGodRingOverrideSource'] == relative(SOURCE / 'registration.json')
    assert sha(ROOT / row['source']) == row['sourceSha256'] == EXPECTED_APPROVED
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == row['sha256']
    image = Image.open(target)
    assert image.mode == 'RGBA' and image.size == (512, 512)
    assert image.tobytes() == package(ROOT / row['source']).tobytes(), 'Export must reproduce from immutable approved source.'
    assert list(image.getchannel('A').getbbox()) == row['alphaBounds']
    assert sha(CATALOG) == sha(SOURCE / 'before' / relative(CATALOG))
    manifest_row = next(r for r in read(MANIFEST)['resources'] if r['path'] == row['runtime'])
    assert manifest_row['sha256'] == manifest_row['sourceSha256'] == row['sha256']
    assert sha(Path(str(target) + '.meta')) == sha(SOURCE / 'before' / relative(Path(str(target) + '.meta')))
    baseline = read(SOURCE / 'before-assets-sha256.json')
    current = snapshot()
    changed = sorted(p for p in set(baseline) | set(current) if baseline.get(p) != current.get(p))
    assert changed == [row['runtime']], changed
    compiled_icons = []
    if compiled:
        for receipt in read(INDEX)['receipts']:
            uid = read(ROOT / (receipt['runtime'] + '.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == sha(ROOT / receipt['runtime']) == receipt['sha256'], str(native)
            compiled_icons.append(dict(id=receipt['id'], sha256=receipt['sha256']))
    result = dict(passed=True, runtimeChanged=changed, unchangedAssets=len(baseline) - 1, catalogBytesUnchanged=True,
                  metaBytesUnchanged=True, sourceReproducible=True, size=[512, 512], alphaBounds=row['alphaBounds'],
                  sha256=row['sha256'], compiledIcons=compiled_icons)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k: v for k, v in result.items() if k != 'compiledIcons'}, ensure_ascii=False))
    if compiled:
        print('PASS:', len(compiled_icons), 'current compiled equipment PNGs match their registered runtime bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install', 'manifest', 'verify', 'compiled'])
    args = parser.parse_args()
    if args.action == 'install':
        install()
    elif args.action == 'manifest':
        sync_manifest()
    else:
        verify(args.action == 'compiled')

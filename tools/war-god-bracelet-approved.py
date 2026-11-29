"""Package the user-approved bracer and replace only the active war-god icon."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'war-god-bracelet-handpaint-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
ITEM = 'bracelet-war-god-bracelet-8x-20261030'
INDEX = ROOT / 'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT / 'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT / 'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
GENERATED = Path('D:/Codex/Home/generated_images/01a1cd6b-390d-7400-855d-b30ae706fa84/exec-760b7466-0f9a-4ff4-ae83-39ecbb2c8a1b.png')


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def relative(path):
    return path.relative_to(ROOT).as_posix()


def install():
    assert not SOURCE.exists(), 'Revision already exists; use verify, never replace its originals.'
    index = read(INDEX)
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    old = json.loads(json.dumps(row))
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == row['sha256']
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    before = SOURCE / 'before'
    before.mkdir()
    for file in [INDEX, ACTIVE, BOUNDS, CATALOG, target, Path(str(target) + '.meta')]:
        dest = before / relative(file)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(file, dest)
    baseline = {relative(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}
    save(SOURCE / 'before-assets-sha256.json', baseline)
    # Creator refreshes old outfit trim metadata even during a one-icon build.
    # Snapshot it so this installation can restore its exact unrelated baseline.
    for file in (ROOT / 'assets/resources/spine/outfits').rglob('human.png.meta'):
        dest = before / relative(file)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(file, dest)
    raw = SOURCE / 'approved-original.png'
    shutil.copy2(GENERATED, raw)
    initial = ROOT / 'art-source/ui/war-god-bracelet-handpaint-20261112'
    references = [
        ('previous-installed-original.png', ROOT / old['source']),
        ('viewpoint-original.png', initial / 'viewpoint-original.png'),
        ('approved-geometry.png', initial / 'approved-geometry.png'),
        ('handpaint-style-reference.png', initial / 'handpaint-style-reference.png'),
    ]
    for name, original in references:
        shutil.copy2(original, SOURCE / name)
    image = Image.open(raw).convert('RGBA')
    alpha = image.getchannel('A').point(lambda value: 0 if value <= 3 else value)
    image.putalpha(alpha)
    crop = alpha.getbbox()
    assert crop
    image = image.crop(crop)
    size = tuple(max(1, round(value * 420 / max(image.size))) for value in image.size)
    image = image.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    final = Image.new('RGBA', (512, 512))
    final.alpha_composite(image, ((512 - size[0]) // 2, (512 - size[1]) // 2))
    master = SOURCE / 'war-god-bracelet-512.png'
    final.save(master)
    box = list(final.getchannel('A').getbbox())
    assert max(box[2] - box[0], box[3] - box[1]) == 420
    row.update(source=relative(raw), sourceSha256=sha(raw), master=relative(master), output=relative(master), sha256=sha(master), alphaBounds=box,
               normalization='handpaint-bracelet-longest420', revisionSource=relative(SOURCE / 'registration.json'), previousApprovedReceipt=old)
    registration = dict(version=VERSION, itemId=ITEM, name=row['name'], generation='Built-in image_gen output requested by user; packaging performs no repainting',
                        normalization='Existing inventory standard: alpha<=3 dust removal, tight crop, uniform premultiplied-alpha LANCZOS to longest420, centered512 RGBA; no repaint or rotation',
                        approvedOriginal=dict(path=relative(raw), sha256=sha(raw)), previousReceipt=old, receipts=[row],
                        preserved='Catalog bytes, equipment ID, stats, icon display settings, dropIconScale, PNG meta UUID, other runtime assets')
    save(SOURCE / 'registration.json', registration)
    shutil.copy2(master, target)
    save(INDEX, index)
    active = read(ACTIVE)
    active['braceletOverrideSource'] = relative(SOURCE / 'registration.json')
    save(ACTIVE, active)
    bounds = read(BOUNDS)
    bounds[ITEM] = [box[0] - 256, 256 - box[3], box[2] - 256, 256 - box[1]]
    save(BOUNDS, bounds)
    verify()


def restore_import_meta():
    baseline = read(SOURCE / 'before-assets-sha256.json')
    restored = []
    for name, expected in baseline.items():
        if not (name.startswith('assets/resources/spine/outfits/') and name.endswith('/human.png.meta')):
            continue
        current, original = ROOT / name, SOURCE / 'before' / name
        if sha(current) == expected:
            continue
        assert original.is_file() and sha(original) == expected, name
        changed_sha = sha(current)
        artifact = REPORT / 'qa-history/creator-auto-meta' / name
        artifact.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(current, artifact)
        shutil.copy2(original, current)
        restored.append(dict(path=name, originalSha256=expected, creatorGeneratedSha256=changed_sha))
    save(REPORT / 'qa-history/creator-meta-restored.json', restored)
    print('Restored', len(restored), 'unrelated Creator metadata files to exact pre-install bytes')


def verify(compiled=False):
    registration = read(SOURCE / 'registration.json')
    row = registration['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert sha(ROOT / row['source']) == row['sourceSha256']
    assert sha(ROOT / row['runtime']) == sha(ROOT / row['master']) == row['sha256']
    image = Image.open(ROOT / row['runtime'])
    assert image.mode == 'RGBA' and image.size == (512, 512)
    assert list(image.getchannel('A').getbbox()) == row['alphaBounds']
    baseline = read(SOURCE / 'before-assets-sha256.json')
    current = {relative(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}
    changes = [p for p in set(baseline) | set(current) if baseline.get(p) != current.get(p)]
    assert changes == [row['runtime']], changes
    assert sha(CATALOG) == sha(SOURCE / 'before' / relative(CATALOG))
    uid = read(ROOT / (row['runtime'] + '.meta'))['uuid']
    native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
    if compiled:
        assert sha(native) == row['sha256'], str(native)
    result = dict(passed=True, runtimeChanged=changes, unchangedAssets=len(baseline) - 1, catalogBytesUnchanged=True,
                  alphaBounds=row['alphaBounds'], size=[512, 512], sha256=row['sha256'], compiled=relative(native) if compiled else None)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install', 'restore-import-meta', 'verify', 'compiled'])
    parser.add_argument('--revision', help='New immutable revision directory for installation')
    parser.add_argument('--generated', type=Path, help='Built-in image_gen output to package')
    args = parser.parse_args()
    command = args.action
    if args.revision:
        assert Path(args.revision).name == args.revision and '/' not in args.revision and '\\' not in args.revision
        VERSION = args.revision
    elif command != 'install':
        pointer = read(ACTIVE).get('braceletOverrideSource')
        if pointer:
            VERSION = read(ROOT / pointer)['version']
    SOURCE = ROOT / 'art-source/ui' / VERSION
    REPORT = ROOT / 'reports' / VERSION
    if args.generated:
        GENERATED = args.generated
    if command == 'install':
        install()
    elif command == 'restore-import-meta':
        restore_import_meta()
    else:
        verify(command == 'compiled')

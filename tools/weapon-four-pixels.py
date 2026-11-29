"""Project hand-held weapon reference-pixel pipeline. Inventory icons are independent.

prepare is a one-time archival import; build always samples those immutable masters.
New authoring dimensions are calculated directly from native reference pixels.
"""
from pathlib import Path
from io import BytesIO
import argparse, hashlib, json, math, shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'weapon-handheld-four-pixels-20261105'
SOURCE = ROOT / 'art-source/weapons' / VERSION
REPORT = ROOT / 'reports' / VERSION
ACTIVE = ROOT / 'art-source/weapons/handheld-active.json'
STANDARD = SOURCE / 'standard.json'
read = lambda p: json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def copy(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def inventory(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in (root / 'assets').rglob('*') if p.is_file()}


def dimensions(length, body_width, multiplier=1):
    assert all(math.isfinite(v) and v > 0 for v in [length, body_width, multiplier])
    pixels = read(STANDARD)['pixelsPerReferencePixel']
    return {'length': math.floor(length * pixels + .5),
            'bodyWidth': math.floor(body_width * multiplier * pixels + .5)}


def prepare():
    assert not STANDARD.exists(), 'Immutable import exists; do not prepare again'
    catalog = read(ROOT / 'assets/resources/data/weapon-catalog.json')
    assert len(catalog['weapons']) == 18
    save(REPORT / 'before-project-assets.json', inventory(ROOT))
    save(REPORT / 'before-demo-assets.json', inventory(ROOT.parent / 'Demo'))
    for rel in ['assets/resources/data/weapon-catalog.json', 'tools/verify-resources.py',
                'tools/crimson-short-redraw.py', 'resource-manifest.json',
                'assets/scripts/DemoGame.ts', 'assets/scripts/EquipmentViews.ts',
                'assets/scripts/WeaponVfxTips.ts', 'assets/scripts/DisplaySettings.ts']:
        copy(ROOT / rel, REPORT / 'before' / rel)
    # This is a one-time calibration of the already approved legacy rig/page.
    # Its native reference extent is now explicit. Production does not consult
    # the old wooden-sword export length or multiply a previous export size.
    standard = {
        'version': VERSION, 'pixelsPerReferencePixel': 4,
        'lengthFormula': 'round(nativeAxisLength * pixelsPerReferencePixel)',
        'bodyWidthFormula': 'round(nativeBodyWidth * bodyWidthMultiplier * pixelsPerReferencePixel)',
        'referenceCanvas': [294, 157.5], 'referenceGrip': [57.75, 94.5],
        'rotationCCW': -78,
        'display': {'method': 'Preserve the existing weighted Spine mesh and normalized UV coordinates.',
                    'meshAttachment': 'archer24',
                    'formula': 'uv = referencePoint / referenceCanvas; worldPoint = existingMesh(uv, pose)',
                    'runtimeCompensationMultiplier': None},
        'wood': {'nativeAxisLength': 63, 'nativeBodyWidth': 3, 'bodyWidthMultiplier': 2},
        'preprocessing': 'Mirror the original reference once; rotate the rigid axis upright, head up. Keep a common native pixel scale; exclude padding and hand pixels from weapon measurements.',
        'legacyArtworkPolicy': 'Preserve approved length/width, shortened handles, removed cords and accepted raster deviations. Import existing artwork into calibrated reference coordinates once; do not restore nominal historical silhouettes.',
        'scope': 'Project hand-held weapons only. Backpack/drop images remain at their current independent 8x reference scale. Demo unchanged.'
    }
    save(STANDARD, standard)
    demo_catalog = read(ROOT.parent / 'Demo/art-source/weapons/catalog.json')
    atlas = read(ROOT.parent / '传奇图鉴/AI索引/战士装备.json')['equipment']
    links = read(ROOT.parent / '传奇图鉴/AI索引/图鉴武器.json')['items']
    rows = []
    for weapon in catalog['weapons']:
        rel = 'assets/resources/' + weapon['texture'] + '.png'
        original = ROOT / rel
        image = Image.open(original)
        assert image.size == (896, 480) and image.mode == 'RGBA'
        master = SOURCE / 'masters' / original.name
        copy(original, master)
        copy(Path(str(original) + '.meta'), REPORT / 'before' / (rel + '.meta'))
        source_entry = next(x for x in demo_catalog['weapons'] if x['id'] == weapon['id'])
        link = next(x for x in links if x['game_id'] == 'weapon-' + weapon['id'])
        reference = next(x for x in atlas if x['id'] == link['catalog_id'])['variants'][0]['stateitem']
        reference_path = ROOT.parent / '传奇图鉴' / reference
        copy(reference_path, SOURCE / 'references' / (weapon['id'] + '.png'))
        metadata = ROOT.parent / 'Demo/art-source/weapons' / weapon['id']
        for item in metadata.glob('*.json'):
            if item.name not in ['protected-before.json']:
                copy(item, SOURCE / 'legacy-measurements' / weapon['id'] / item.name)
        # Project's shorter red blade supersedes Demo's older master.
        if weapon['id'].startswith('crimson-magic'):
            authoring = ROOT / 'art-source/weapons/crimson-short-redraw-20261102'
            for item in ['source.json', 'measurement.json']:
                copy(authoring / item, SOURCE / 'legacy-measurements' / weapon['id'] / ('project-' + item))
        rows.append({**weapon, 'runtime': rel, 'master': master.relative_to(ROOT).as_posix(),
                     'masterSha256': sha(master), 'masterSize': list(image.size),
                     'referenceExtent': standard['referenceCanvas'],
                     'referenceImage': reference, 'referenceSha256': sha(reference_path),
                     'legacyRegistration': source_entry,
                     'alphaEncodingPolicy': 'Interpolate the stored four channels independently; preserve each approved page\'s existing straight/premultiplied convention.'})
    save(SOURCE / 'recipe.json', {'version': VERSION, 'weapons': rows})
    print('Prepared 18 immutable Project pages and reference provenance; wood dimensions:', dimensions(63, 3, 2))


def render(row):
    standard = read(STANDARD)
    master = ROOT / row['master']
    assert sha(master) == row['masterSha256'], 'Immutable master changed'
    source = Image.open(master).convert('RGBA')
    target = tuple(math.floor(v * standard['pixelsPerReferencePixel'] + .5)
                   for v in row['referenceExtent'])
    # Map the original authored field to its reference rectangle, then sample
    # directly at 4 output pixels/reference pixel. No previous output is an input.
    affine = (source.width / target[0], 0, 0, 0, source.height / target[1], 0)
    channels = [c.transform(target, Image.Transform.AFFINE, affine, Image.Resampling.BICUBIC)
                for c in source.split()]
    return Image.merge('RGBA', channels)


def build():
    rows = []
    for row in read(SOURCE / 'recipe.json')['weapons']:
        image = render(row)
        path = SOURCE / 'generated' / Path(row['runtime']).name
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path)
        box = image.getchannel('A').getbbox()
        assert box and box[0] > 0 and box[1] > 0 and box[2] < image.width and box[3] < image.height
        rows.append({'runtime': row['runtime'], 'master': path.relative_to(ROOT).as_posix(),
                     'sha256': sha(path), 'size': list(image.size), 'alphaBounds': list(box),
                     'beforeSha256': row['masterSha256']})
    standard = read(STANDARD)
    save(SOURCE / 'registration.json', {'version': VERSION, 'receipts': rows,
         'standard': STANDARD.relative_to(ROOT).as_posix(),
         'textureGrip': [v * standard['pixelsPerReferencePixel'] for v in standard['referenceGrip']],
         'woodNominal': dimensions(63, 3, 2), 'imageGenerationCalls': 0, 'paidApiCalls': 0})
    print('Built 18 pages at 1176x630; reference grip (57.75,94.5) -> texture grip (231,378)')


def install():
    registration = read(SOURCE / 'registration.json')
    for row in registration['receipts']:
        assert sha(ROOT / row['runtime']) in [row['beforeSha256'], row['sha256']], 'Unrecognized concurrent weapon edit'
    for row in registration['receipts']:
        copy(ROOT / row['master'], ROOT / row['runtime'])
    save(ACTIVE, {'version': VERSION, 'source': (SOURCE / 'registration.json').relative_to(ROOT).as_posix(),
                  'standard': STANDARD.relative_to(ROOT).as_posix(), 'tool': 'tools/weapon-four-pixels.py'})
    print('Installed 18 hand-held pages. Existing IDs, mesh geometry, UVs and backpack images retained.')


def verify():
    registration = read(SOURCE / 'registration.json')
    assert read(ACTIVE)['version'] == VERSION
    for row, recipe in zip(registration['receipts'], read(SOURCE / 'recipe.json')['weapons']):
        assert sha(ROOT / row['runtime']) == sha(ROOT / row['master']) == row['sha256']
        actual = Image.open(ROOT / row['runtime'])
        assert actual.tobytes() == render(recipe).tobytes(), 'Export is not reproducible'
        old_meta = read(REPORT / 'before' / (row['runtime'] + '.meta'))
        meta = read(ROOT / (row['runtime'] + '.meta'))
        assert meta['uuid'] == old_meta['uuid']
        for k in meta['subMetas']:
            assert meta['subMetas'][k]['uuid'] == old_meta['subMetas'][k]['uuid']
    before = read(REPORT / 'before-project-assets.json')
    current = inventory(ROOT)
    changed = [p for p in before if current.get(p) != before[p]]
    allowed = {r['runtime'] for r in registration['receipts']}
    allowed |= {p + '.meta' for p in list(allowed)}
    assert set(changed) <= allowed, changed
    assert current.keys() == before.keys(), 'Unexpected runtime additions/deletions'
    assert inventory(ROOT.parent / 'Demo') == read(REPORT / 'before-demo-assets.json'), 'Demo assets changed'
    save(REPORT / 'scope.json', {'passed': True, 'changed': changed, 'added': [], 'removed': [],
         'unchanged': len(current)-len(changed), 'demoUnchanged': True,
         'allRuntimeTsUnchanged': True, 'backpackAndDropsUnchanged': True,
         'mapsEconomyAndCombatUnchanged': True, 'reproduciblePages': 18})
    print('PASS 18 reproducible hand-held pages; no other runtime changes; Demo unchanged')


def compiled():
    base = ROOT / 'build/web-desktop'
    files = {p.name: p for p in (base / 'assets/resources').rglob('*') if p.is_file()}
    for row in read(SOURCE / 'registration.json')['receipts']:
        uid = read(ROOT / (row['runtime'] + '.meta'))['uuid']
        assert sha(files[uid + '.png']) == row['sha256'], row['runtime']
    names = ['DemoGame.ts', 'EquipmentViews.ts', 'WeaponVfxTips.ts', 'DisplaySettings.ts']
    mappings = {name: [] for name in names}
    for p in base.rglob('*.js.map'):
        data = read(p)
        for name, source in zip(data.get('sources', []), data.get('sourcesContent', [])):
            for file in names:
                if name.replace('\\', '/').endswith('/' + file):
                    mappings[file].append(source)
    for name, sources in mappings.items():
        expected = (ROOT / 'assets/scripts' / name).read_text(encoding='utf-8')
        assert sources and all(s.replace('\r\n', '\n') == expected for s in sources), name
    save(REPORT / 'compiled.json', {'passed': True, 'pngs': 18, 'completeSourceMappings': names})
    print('PASS 18 compiled PNGs and four complete TypeScript mappings')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['prepare', 'build', 'install', 'verify', 'compiled', 'dimensions'])
    parser.add_argument('--length', type=float)
    parser.add_argument('--body-width', type=float)
    parser.add_argument('--multiplier', type=float, default=1)
    args = parser.parse_args()
    if args.action == 'dimensions':
        assert args.length and args.body_width, 'Specify --length and --body-width in native reference pixels'
        print(json.dumps(dimensions(args.length, args.body_width, args.multiplier), ensure_ascii=False))
    else:
        globals()[args.action]()

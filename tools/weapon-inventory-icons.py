"""Deterministic inventory/drop PNGs from Project weapon masters; no image generation.

prepare once; edit recipe.json if needed; build -> inspect comparison.png -> install.
Every build samples the original master, never the previous derived PNG.
"""
from pathlib import Path
from io import BytesIO
import argparse, copy, hashlib, json, math, shutil, uuid
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'weapon-inventory-derived-20261102'
SOURCE = ROOT / 'art-source/weapons' / VERSION
REPORT = ROOT / 'reports' / VERSION
ACTIVE = ROOT / 'art-source/weapons/inventory-icons-active.json'
BAG = ROOT / 'assets/resources/data/backpack-catalog.json'
DEST = ROOT / 'assets/resources/art/backpack/derived-weapons'
ATLAS = ROOT.parent / '传奇图鉴'
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def snapshot(root, folders):
    return {p.relative_to(root).as_posix(): sha(p)
            for folder in folders for p in (root / folder).rglob('*') if p.is_file()}


def prepare():
    assert not (SOURCE / 'recipe.json').exists(), 'Recipe already exists; edit it, do not reset it.'
    REPORT.mkdir(parents=True, exist_ok=True)
    save(REPORT / 'baseline.json', snapshot(ROOT, ['assets']))
    save(REPORT / 'demo-baseline.json', snapshot(ROOT.parent / 'Demo', ['assets', 'tools', 'docs', 'art-source']))
    shutil.copyfile(BAG, REPORT / 'before-catalog.json')
    for name in ['equipment-icon-layout.py', 'equipment-size-browser-test.cjs', 'verify-resources.py', 'crimson-short-redraw.py']:
        shutil.copyfile(ROOT / 'tools' / name, REPORT / ('before-' + name))
    index = read(ATLAS / 'AI索引/图鉴武器.json')['items']
    equipment = read(ATLAS / '精简图鉴数据.json')['equipment']
    rows = []
    for item in read(BAG)['items']:
        if item['kind'] != 'weapon':
            continue
        link = next(x for x in index if x['game_id'] == item['id'])
        ref = next(x for x in equipment if x['id'] == link['catalog_id'])['variants'][0]
        rows.append(dict(id=item['id'], name=item['name'],
                         master='assets/resources/' + item['texture'] + '.png',
                         reference=ref['items'], atlasId=link['catalog_id'],
                         angle=item['displayRotation'],
                         opticalNudge=item.get('displayOffsetAdjustment', [0, 0])))
    save(SOURCE / 'recipe.json', dict(version=VERSION, referencePixels=8, padding=4,
         supersample=4, policy='Uniform fit inside reference alpha bounds x8; preserve master shape and authored angle.',
         opticalNudgeUnits='original master pixels, in rotated x/right y/up axes', weapons=rows))
    print('Prepared', len(rows), 'weapons; immutable Project and Demo baselines saved')


def bounds(image, angle):
    """Exact geometric bounds of every nonzero-alpha pixel square after rotation."""
    alpha = image.getchannel('A')
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    lowx = lowy = float('inf'); highx = highy = -float('inf')
    # Per-row left/right extrema suffice for a linear transform of each pixel square.
    for y in range(image.height):
        row = alpha.crop((0, y, image.width, y + 1)).getbbox()
        if not row:
            continue
        for x in (row[0], row[2]):
            for yy in (y, y + 1):
                px, py = x - image.width / 2, image.height / 2 - yy
                rx, ry = c * px - s * py, s * px + c * py
                lowx, highx = min(lowx, rx), max(highx, rx)
                lowy, highy = min(lowy, ry), max(highy, ry)
    assert math.isfinite(lowx), 'Empty source image'
    return [lowx, lowy, highx, highy]


def render(row, recipe):
    master = ROOT / row['master']
    assert 'derived-weapons' not in master.parts, 'A derived image cannot be a master'
    original = Image.open(master).convert('RGBA')
    reference = Image.open(ATLAS / row['reference']).convert('RGBA')
    rb = reference.getchannel('A').getbbox()
    target = [(rb[2] - rb[0]) * recipe['referencePixels'], (rb[3] - rb[1]) * recipe['referencePixels']]
    b = bounds(original, row['angle'])
    bw, bh = b[2] - b[0], b[3] - b[1]
    size_percent = row.get('sizePercent', 100)
    assert isinstance(size_percent, int) and size_percent > 0, 'sizePercent must be a positive integer'
    icon_scale = size_percent / 100
    scale = min(target[0] / bw, target[1] / bh) * icon_scale
    pad, ss = recipe['padding'], recipe['supersample']
    size = [math.ceil(bw * scale) + 2 * pad, math.ceil(bh * scale) + 2 * pad]
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    c, s = math.cos(math.radians(row['angle'])), math.sin(math.radians(row['angle']))
    ox, oy = cx - size[0] / (2 * scale), cy + size[1] / (2 * scale)
    # One exact equal-X/Y affine transform from the master, sampled in premultiplied alpha.
    affine = (c / (scale * ss), -s / (scale * ss), c * ox + s * oy + original.width / 2,
              s / (scale * ss), c / (scale * ss), s * ox - c * oy + original.height / 2)
    image = original.convert('RGBa').transform(tuple(v * ss for v in size), Image.Transform.AFFINE,
                affine, Image.Resampling.BICUBIC).resize(tuple(size), Image.Resampling.LANCZOS).convert('RGBA')
    ab = image.getchannel('A').getbbox()
    assert ab and ab[0] > 0 and ab[1] > 0 and ab[2] < size[0] and ab[3] < size[1], 'Clipped alpha'
    # Centre actual raster bounds, retaining only the explicitly authored optical nudge.
    nudge = [v * scale for v in row['opticalNudge']]
    offset = [size[0] / 2 - (ab[0] + ab[2]) / 2 + nudge[0],
              (ab[1] + ab[3]) / 2 - size[1] / 2 + nudge[1]]
    buf = BytesIO(); image.save(buf, format='PNG')
    result = dict(**row, masterSha256=sha(master), referenceSha256=sha(ATLAS / row['reference']),
                  referenceAlphaBounds=rb, referenceTarget=target, exportTarget=[v * icon_scale for v in target], sourceSize=list(original.size),
                  rotatedSourceBounds=b, uniformScale=scale, geometricBodySize=[bw * scale, bh * scale],
                  size=size, alphaBounds=ab, displayRotation=0, displayOffset=offset,
                  displayOffsetAdjustment=nudge, sha256=hashlib.sha256(buf.getvalue()).hexdigest(),
                  runtime=(DEST / (row['id'] + '.png')).relative_to(ROOT).as_posix(),
                  output=(SOURCE / 'generated' / (row['id'] + '.png')).relative_to(ROOT).as_posix())
    return image, buf.getvalue(), json.loads(json.dumps(result))


def comparison(rows):
    font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 20)
    small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 15)
    sheet = Image.new('RGB', (1320, 150 + 280 * math.ceil(len(rows) / 3)), '#eee8dc')
    d = ImageDraw.Draw(sheet)
    d.text((24, 18), '武器图标 · 原图代码派生 / 传奇背包轮廓 ×8参考 / 等比不拉伸', font=font, fill='#332b25')
    d.text((24, 55), '每格从左到右：图鉴参考、原母版图标、派生图标。均按112格的0.28倍率显示，仅比较轮廓和尺寸。', font=small, fill='#584e44')
    d.text((24, 85), '参考×独立制作倍率后等比放入；原手持、饰品、装备属性保持。新PNG已旋转，运行时角度为0。', font=small, fill='#584e44')
    for k, row in enumerate(rows):
        x, y = (k % 3) * 440 + 16, (k // 3) * 280 + 140
        d.text((x, y), row['name'], font=font, fill='#332b25')
        ref = Image.open(ATLAS / row['reference']).convert('RGBA')
        ref = ref.crop(ref.getchannel('A').getbbox())
        original = Image.open(ROOT / row['master']).convert('RGBA').rotate(row['angle'], Image.Resampling.BICUBIC, expand=True)
        derived = Image.open(ROOT / row['output']).convert('RGBA')
        for j, (im, density, title) in enumerate([(ref, 8 * .28, '图鉴 ×8参考'), (original, .28, '原母版图标'), (derived, .28, '代码派生')]):
            xx, yy = x + 8 + j * 136, y + 42
            d.rounded_rectangle((xx, yy, xx + 112, yy + 112), radius=8, fill='#3c3430', outline='#a28c60', width=2)
            scaled = im.resize((max(1, round(im.width * density)), max(1, round(im.height * density))), Image.Resampling.LANCZOS)
            sheet.paste(scaled, (xx + (112-scaled.width)//2, yy + (112-scaled.height)//2), scaled)
            d.text((xx, yy + 122), title, font=small, fill='#584e44')
        target = row['referenceTarget']; actual = row['geometricBodySize']
        d.text((x + 8, y + 213), f'参考 {target[0]}×{target[1]} / 主体 {actual[0]:.1f}×{actual[1]:.1f}', font=small, fill='#584e44')
        d.text((x + 8, y + 239), f'制作尺寸 {row.get("sizePercent", 100)}% / 母版角度 {row["angle"]}°', font=small, fill='#584e44')
    sheet.save(REPORT / 'comparison.png')


def build():
    recipe = read(SOURCE / 'recipe.json')
    assert recipe['referencePixels'] > 0 and recipe['padding'] >= 4 and recipe['supersample'] >= 2
    rows = []
    for item in recipe['weapons']:
        _, data, row = render(item, recipe)
        path = ROOT / row['output']; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)
        rows.append(row)
    save(SOURCE / 'registration.json', dict(version=VERSION, generationCount=0, recipe='recipe.json',
         recipeSha256=sha(SOURCE / 'recipe.json'), referencePixels=recipe['referencePixels'],
         geometry='Exact uniform affine; supersampled premultiplied alpha; transparent padding; no sharpening or repaint.',
         weapons=rows))
    comparison(rows)
    print('Built', len(rows), 'PNGs from original masters;', REPORT / 'comparison.png')


def image_meta(row):
    uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/' + row['runtime']))
    meta = copy.deepcopy(read(ROOT / (row['master'] + '.meta')))
    old = meta['uuid']
    meta = json.loads(json.dumps(meta).replace(old, uid))
    meta['uuid'] = uid
    for sub in meta['subMetas'].values():
        sub['displayName'] = row['id']
        if sub['importer'] == 'sprite-frame':
            w, h = row['size']; u = sub['userData']
            u.update(trimType='none', trimX=0, trimY=0, offsetX=0, offsetY=0,
                     width=w, height=h, rawWidth=w, rawHeight=h)
            u.pop('vertices', None)  # Creator regenerates mesh data for the new dimensions.
    return meta


def install():
    verify_outputs()
    registration = read(SOURCE / 'registration.json'); catalog = read(BAG)
    DEST.mkdir(parents=True, exist_ok=True)
    folder_meta = Path(str(DEST) + '.meta')
    if not folder_meta.exists():
        save(folder_meta, dict(ver='1.2.0', importer='directory', imported=True,
             uuid=str(uuid.uuid5(uuid.NAMESPACE_URL, 'Project/derived-weapons')), files=[], subMetas={}, userData={}))
    for row in registration['weapons']:
        runtime = ROOT / row['runtime']; shutil.copyfile(ROOT / row['output'], runtime)
        meta_path = Path(str(runtime) + '.meta'); meta = image_meta(row)
        # Keep Creator's regenerated vertex metadata when the image dimensions are unchanged.
        if meta_path.exists():
            previous = read(meta_path)
            if previous['uuid'] == meta['uuid']:
                for key, sub in meta['subMetas'].items():
                    prior = previous.get('subMetas', {}).get(key, {}).get('userData', {})
                    current = sub.get('userData', {})
                    if 'vertices' in prior and all(prior.get(k) == current.get(k) for k in ['width','height','rawWidth','rawHeight']):
                        current['vertices'] = prior['vertices']
        save(meta_path, meta)
        item = next(i for i in catalog['items'] if i['id'] == row['id'])
        item.update(texture=runtime.relative_to(ROOT / 'assets/resources').with_suffix('').as_posix(),
                    width=row['size'][0], height=row['size'][1], displayRotation=0,
                    displayOffset=row['displayOffset'])
        if any(row['opticalNudge']):
            item['displayOffsetAdjustment'] = row['displayOffsetAdjustment']
        else:
            item.pop('displayOffsetAdjustment', None)
    save(BAG, catalog)
    save(ACTIVE, dict(version=VERSION, source=(SOURCE / 'registration.json').relative_to(ROOT).as_posix(),
                     recipe=(SOURCE / 'recipe.json').relative_to(ROOT).as_posix(), tool='tools/weapon-inventory-icons.py'))
    drop_active = ROOT / 'art-source/effects/equipment-drop-active.json'
    if drop_active.exists():
        drop = read(drop_active)
        drop['iconPresentationVersion'] = VERSION
        drop['iconPresentationSource'] = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
        save(drop_active, drop)
    print('Installed', len(registration['weapons']), 'shared inventory/drop icons; source masters and all runtime TypeScript unchanged')


def verify_outputs():
    recipe = read(SOURCE / 'recipe.json'); registration = read(SOURCE / 'registration.json')
    assert sha(SOURCE / 'recipe.json') == registration['recipeSha256'], 'Recipe changed: run build first'
    assert len(recipe['weapons']) == len(registration['weapons']) > 0
    assert len({r['id'] for r in recipe['weapons']}) == len(recipe['weapons'])
    for spec, expected in zip(recipe['weapons'], registration['weapons']):
        _, data, actual = render(spec, recipe)
        assert actual == expected, spec['id'] + ': stale registration; run build'
        assert (ROOT / expected['output']).read_bytes() == data, spec['id'] + ': non-reproducible PNG'
    return registration


def verify(compiled=False):
    registration = verify_outputs(); catalog = read(BAG)
    before = read(REPORT / 'before-catalog.json')
    assert {k: v for k, v in catalog.items() if k != 'items'} == {k: v for k, v in before.items() if k != 'items'}
    mutable = {'texture', 'width', 'height', 'displayRotation', 'displayOffset', 'displayOffsetAdjustment'}
    rows = {r['id']: r for r in registration['weapons']}
    assert set(rows) == {i['id'] for i in catalog['items'] if i['kind'] == 'weapon'}
    for item, old in zip(catalog['items'], before['items']):
        if item['kind'] != 'weapon':
            assert item == old, item['id']
            continue
        assert {k:v for k,v in item.items() if k not in mutable} == {k:v for k,v in old.items() if k not in mutable}
        r = rows[item['id']]
        assert item['texture'] == Path(r['runtime']).relative_to('assets/resources').with_suffix('').as_posix()
        assert [item['width'], item['height']] == r['size'] and item['displayRotation'] == 0
        assert item['displayOffset'] == r['displayOffset']
        assert sha(ROOT / r['runtime']) == r['sha256']
        for size in (112, 124, 210):
            b = bounds(Image.open(ROOT / r['runtime']).convert('RGBA'), 0)
            for x in (b[0], b[2]):
                assert abs((x + r['displayOffset'][0]) * size / 400) < size / 2 - 2
            for y in (b[1], b[3]):
                assert abs((y + r['displayOffset'][1]) * size / 400 - 2) < size / 2 - 2
        if compiled:
            uid = read(ROOT / (r['runtime'] + '.meta'))['uuid']
            path = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(path) == r['sha256'], path
    print('PASS:', len(rows), 'master-to-output byte reproductions; uniform geometry, stable identities/attributes, unchanged non-weapons, 3 slot sizes' + ('; compiled PNGs identical' if compiled else ''))


def scope():
    baseline = read(REPORT / 'baseline.json'); live = snapshot(ROOT, ['assets'])
    changed = [p for p in baseline if live.get(p) != baseline[p]]
    assert changed == ['assets/resources/data/backpack-catalog.json'], changed
    new = sorted(set(live) - set(baseline))
    assert len(new) == 37 and all(p.startswith('assets/resources/art/backpack/derived-weapons') for p in new), new
    assert snapshot(ROOT.parent / 'Demo', ['assets', 'tools', 'docs', 'art-source']) == read(REPORT / 'demo-baseline.json'), 'Demo changed'
    save(REPORT / 'scope.json', dict(changed=changed, new=new, unchanged=len(baseline)-len(changed),
         runtimeTypeScriptUnchanged=True, allOriginalPngUnchanged=True, DemoUnchanged=True))
    print('PASS: only catalog changed;', len(new), 'new runtime assets;', len(baseline)-len(changed), 'original runtime files unchanged; Demo unchanged')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action', choices=['prepare', 'build', 'install', 'verify', 'compiled', 'scope'])
    args = ap.parse_args()
    if (ROOT/'art-source/ui/inventory-icons-active.json').exists():
        import subprocess,sys
        action='compiled' if args.action=='compiled' else 'verify'
        if args.action in ('prepare','build','install'):
            raise SystemExit('Superseded by 63 generated icons. Use tools/inventory-redesign.py; old derived recipe must not overwrite current art.')
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/inventory-redesign.py'),action]))
    {'prepare': prepare, 'build': build, 'install': install, 'verify': verify,
     'compiled': lambda: verify(True), 'scope': scope}[args.action]()

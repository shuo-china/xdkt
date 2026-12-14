"""Refine native design data; never write runtime game assets or map JSON."""
from pathlib import Path
import collections
import copy
import hashlib
import json
import shutil

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
BASE = 'lost-desert-native-compact-layout-20261113'
REV = 'lost-desert-native-shore-sphinx-20261113'
ART = ROOT / 'art-source/maps' / REV
OUT = ROOT.parent / 'outputs' / REV
REPORT = ROOT / 'reports' / REV
SOURCE = ROOT / 'art-source/maps' / BASE
RATIO = 12.5
SIZE = 2000
PPU = 64


def read(path):
    return json.loads(Path(path).read_text('utf-8-sig'))


def write(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def point(x, y):
    return ((x + 80) * RATIO, (80 - y) * RATIO)


def render(layout, ground, water):
    out = ground.convert('RGBA').copy()
    images = {}
    cache = {}
    for p in sorted(layout['props'], key=lambda p: (p['layer'] != 'rear', p['depth'])):
        aid = p['assetId']
        if aid not in images:
            images[aid] = Image.open(ROOT / 'assets/resources' / (layout['foregroundAssets'][aid]['texture'] + '.png')).convert('RGBA')
        im = images[aid]
        dims = (max(1, round(im.width * p['scale'] * RATIO / PPU)),
                max(1, round(im.height * p['scale'] * RATIO / PPU)))
        key = (aid, dims)
        if key not in cache:
            cache[key] = im.resize(dims, Image.Resampling.LANCZOS)
        x, y = point(*p['worldFoot'])
        at = (round(x - dims[0] * p['pivot'][0]), round(y - dims[1] * p['pivot'][1]))
        sprite = cache[key]
        if p['zone'] == 'native-dust':
            sprite = sprite.copy()
            wet_crop = np.asarray(water.crop((at[0], at[1], at[0] + dims[0], at[1] + dims[1])), dtype=np.float32) / 255
            alpha = np.asarray(sprite.getchannel('A'), dtype=np.float32) * (1 - wet_crop)
            sprite.putalpha(Image.fromarray(np.clip(alpha, 0, 255).astype('uint8')))
        out.alpha_composite(sprite, at)
    return out


def cyclic_curve(points, samples=16):
    result = []
    points = np.asarray(points, dtype=float)
    for i in range(len(points)):
        a, b, c, d = (points[(i + j) % len(points)] for j in [-1, 0, 1, 2])
        for t in np.arange(samples) / samples:
            result.append(.5 * ((2 * b) + (-a + c) * t +
                (2 * a - 5 * b + 4 * c - d) * t * t +
                (-a + 3 * b - 3 * c + d) * t * t * t))
    return result


def right_edge_run(mask):
    values = []
    for row in np.asarray(mask) > 128:
        ids = np.flatnonzero(row)
        if len(ids):
            values.append(int(ids[-1]))
    longest = run = 0
    previous = None
    for x in values:
        run = run + 1 if x == previous else 1
        previous = x
        longest = max(longest, run)
    return longest


def main():
    for folder in [ART, OUT, REPORT, REPORT / 'before', ART / 'references']:
        folder.mkdir(parents=True, exist_ok=True)
    for rel in ['assets/resources/data/maps/lost-desert.json', 'assets/resources/data/map-catalog.json',
                'art-source/maps/lost-desert-active.json', 'art-source/maps/lost-desert-concept-active.json']:
        dst = REPORT / 'before' / rel
        if not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / rel, dst)
    for name, src in [
        ('user-shore-detail.png', 'C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-79778468-ae70-4c90-8d45-8cd1d3e86c6b.png'),
        ('user-early-compact-map.png', 'C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-39fcdeaa-0af1-426c-ae48-fee0931c2ed6.png')]:
        if not (ART / 'references' / name).exists():
            shutil.copy2(src, ART / 'references' / name)
    base = read(SOURCE / 'scene-layout.json')
    design = copy.deepcopy(base)
    ground = Image.open(SOURCE / 'terrain-preview.png').convert('RGBA')
    old_water = Image.open(SOURCE / 'terrain-water-mask.png').convert('L')
    old_image = Image.open(SOURCE / 'desert-native-compact-v2.png').convert('RGBA')
    reproduced = render(base, ground, old_water)
    assert np.array_equal(np.asarray(reproduced), np.asarray(old_image)), 'Source design must reproduce exactly'

    removed = [p for p in design['props'] if p['sourceName'] == 'dec_3' and p['worldFoot'][0] < 0]
    assert len(removed) == 1 and removed[0]['worldFoot'] == [-27, 28]
    design['props'] = [p for p in design['props'] if p['id'] != removed[0]['id']]
    assert sum(p['sourceName'] == 'dec_3' for p in design['props']) == 1

    # Author a curved shore as map geometry, using only native water and sand
    # tile materials. Rebuild the single old source rectangle with native sand.
    zone = next(p for p in design['terrainPatches'] if p['zone'] == 'east-camp-pool')
    box = zone['sourceGroundBox2048']
    dims = (round(zone['widthWorld'] * RATIO),
            round(zone['widthWorld'] * RATIO * (box[3] - box[1]) / (box[2] - box[0])))
    center = point(*zone['centerWorld'])
    at = (round(center[0] - dims[0] / 2), round(center[1] - dims[1] / 2))
    roi = (at[0], at[1], at[0] + dims[0], at[1] + dims[1])
    sand_id = 'desert-n848013598894049798'
    light_id = 'desert-n4933118119709978522'
    water_id = 'desert-7381631796183671858'
    # Resolve the latter material IDs by the frozen original asset registry.
    registry = read(ROOT / 'art-source/maps/lost-desert-ground-details-20261104/original-assets.json')
    byname = {v['name']: 'desert-' + k.replace('-', 'n') for k, v in registry.items()}
    sand_id, light_id, water_id = (byname[n] for n in ['sail_2', 'sail_1', 'water_1'])

    def sample(aid):
        info = design['foregroundAssets'][aid]
        im = Image.open(ROOT / 'assets/resources' / (info['texture'] + '.png')).convert('RGB')
        return np.asarray(im.crop((65, 48, 135, 72)).resize(
            (max(1, round(.7 * RATIO)), max(1, round(.24 * RATIO))), Image.Resampling.LANCZOS))

    yy, xx = np.indices((dims[1], dims[0]))
    def tile(aid):
        im = sample(aid)
        return im[(yy + at[1]) % im.shape[0], (xx + at[0]) % im.shape[1]].astype(float)

    dry, light, wet = tile(sand_id), tile(light_id), tile(water_id)
    controls = [[-3.7, .6], [-3.0, 2.1], [-1.4, 2.8], [.2, 2.6],
                [1.8, 2.1], [3.4, 1.0], [3.7, -.4], [2.7, -1.9],
                [1, -2.6], [-.9, -2.2], [-2.6, -1.7], [-3.8, -.4]]
    high = Image.new('L', (dims[0] * 4, dims[1] * 4))
    pts = [((dims[0] / 2 + x * RATIO) * 4, (dims[1] / 2 - y * RATIO) * 4)
           for x, y in cyclic_curve(controls)]
    ImageDraw.Draw(high).polygon(pts, fill=255)
    mask = high.resize(dims, Image.Resampling.LANCZOS)
    alpha = np.asarray(mask, dtype=float) / 255
    outer = np.asarray(mask.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.3)), dtype=float) / 255
    rim = np.maximum(outer - alpha, 0) * .8
    rgb = dry * (1 - rim[:, :, None]) + light * rim[:, :, None]
    rgb = rgb * (1 - alpha[:, :, None]) + wet * alpha[:, :, None]
    ground.paste(Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).convert('RGBA'), at)
    water_mask = old_water.copy()
    water_mask.paste(mask, at)
    zone.update({'method': 'Authored curved map-shore geometry with original water_1/sail_1/sail_2 tile samples',
                 'shoreControlPointsWorldRelative': controls,
                 'nativeMaterials': [water_id, sand_id, light_id],
                 'replacesStraightCutSourceWater': True})

    # Keep ground details out of the newly rounded water edge. All unrelated
    # props and every other region retain exact data from the prior design.
    blocked = np.asarray(water_mask.filter(ImageFilter.MaxFilter(13))) > 64
    _, nearest = ndimage.distance_transform_edt(blocked, return_indices=True)
    moved = []
    for p in design['props']:
        x, y = point(*p['worldFoot'])
        ix, iy = round(x), round(y)
        if (roi[0] <= ix < roi[2] and roi[1] <= iy < roi[3]
                and blocked[iy, ix] and p['zone'] == 'native-ground-detail'):
            ny, nx = int(nearest[0, iy, ix]), int(nearest[1, iy, ix])
            before = p['worldFoot'][:]
            after = [nx / RATIO - 80, 80 - ny / RATIO]
            p.update({'worldFoot': after, 'x': (after[0] + 80) * PPU,
                      'y': (80 - after[1]) * PPU, 'depth': (80 - after[1]) * PPU})
            moved.append({'id': p['id'], 'before': before, 'after': after})

    design.update({'revision': REV, 'parentRevision': BASE, 'propCount': len(design['props']),
                   'removedNorthwestSphinx': removed[0], 'shoreMovedGroundDetails': moved})
    current = render(design, ground, water_mask)
    current.save(OUT / 'desert-native-refined.png')
    shutil.copy2(OUT / 'desert-native-refined.png', ART / 'desert-native-refined.png')
    ground.save(ART / 'terrain-preview.png')
    water_mask.save(ART / 'terrain-water-mask.png')
    write(ART / 'scene-layout.json', design)
    write(OUT / 'scene-layout.json', design)

    # Answer the size question with identical world-to-display scale: 4 px/unit.
    font_path = 'C:/Windows/Fonts/msyh.ttc'
    font = ImageFont.truetype(font_path, 28)
    small = ImageFont.truetype(font_path, 22)
    comparison = Image.new('RGB', (1776, 1190), (245, 240, 228))
    draw = ImageDraw.Draw(comparison)
    draw.text((24, 14), '同一世界比例：物件显示大小一致', font=font, fill=(52, 44, 34))
    original = Image.open(ROOT / 'art-source/maps/lost-desert-ground-details-20261104/map-overview.jpg').convert('RGB')
    comparison.paste(original.resize((1024, 1024), Image.Resampling.LANCZOS), (24, 100))
    comparison.paste(current.convert('RGB').resize((640, 640), Image.Resampling.LANCZOS), (1096, 100))
    draw.text((24, 60), '游戏原版 256×256', font=small, fill=(52, 44, 34))
    draw.text((1096, 60), '缩小新设计 160×160', font=small, fill=(52, 44, 34))
    draw.text((1096, 766), '每边为原来的62.5%', font=small, fill=(52, 44, 34))
    draw.text((1096, 804), '面积约为原来的39%', font=small, fill=(52, 44, 34))
    draw.text((1096, 842), '仅设计，尚未替换游戏', font=small, fill=(52, 44, 34))
    comparison.save(OUT / 'original-versus-compact-same-scale.png')
    original.copy().save(OUT / 'runtime-original-overview.png')
    crop_box = (at[0] - 80, at[1] - 90, roi[2] + 70, roi[3] + 70)
    old_image.crop(crop_box).save(OUT / 'shore-before.png')
    current.crop(crop_box).save(OUT / 'shore-after.png')
    metrics = {'parentReproductionPixelDifference': 0,
               'removedSphinxCount': len(removed), 'remainingSphinxCount': 1,
               'movedGroundDetails': moved, 'shoreROI': list(roi),
               'rightShoreVerticalPixelRunBefore': right_edge_run(old_water.crop(roi)),
               'rightShoreVerticalPixelRunAfter': right_edge_run(mask),
               'worldSizeComparison': {'runtime': [256, 256], 'design': [160, 160],
                                       'pixelsPerWorldUnit': 4, 'displaySizes': [[1024, 1024], [640, 640]]},
               'runtimeWrites': []}
    write(REPORT / 'design-metrics.json', metrics)
    print(json.dumps({'preview': str(OUT / 'desert-native-refined.png'),
                      'comparison': str(OUT / 'original-versus-compact-same-scale.png'),
                      'props': len(design['props']), **metrics}, ensure_ascii=False))


if __name__ == '__main__':
    main()

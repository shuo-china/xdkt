"""Author a design-only compact desert with the game's existing sprite kit.

No runtime asset/catalog/map edits. Terrain uses sampled native sand and
relocated native water pixels; foreground PNGs are referenced unchanged.
"""
from pathlib import Path
import collections
import hashlib
import json
import math
import random
import shutil
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
REV = 'lost-desert-native-compact-layout-20261113'
ART = ROOT / 'art-source/maps' / REV
REPORT = ROOT / 'reports' / REV
OUT = ROOT.parent / 'outputs' / REV
WORLD = 160
HALF = WORLD / 2
PPU = 64
PREVIEW = 2000
RATIO = PREVIEW / WORLD
VERSION = 'v2'
USER = Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-1f7269b3-b82f-4088-ab38-39907ce29815.png')


def read(path):
    return json.loads(Path(path).read_text('utf-8-sig'))


def write(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def point(x, y):
    return ((x + HALF) * RATIO, (HALF - y) * RATIO)


def assemble():
    for folder in [ART, REPORT, OUT, REPORT / 'before', ART / 'references']:
        folder.mkdir(parents=True, exist_ok=True)
    for relative in ['assets/resources/data/maps/lost-desert.json',
                     'assets/resources/data/map-catalog.json',
                     'art-source/maps/lost-desert-active.json',
                     'art-source/maps/lost-desert-concept-active.json']:
        src = ROOT / relative
        dst = REPORT / 'before' / relative
        if src.exists() and not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
    if not (ART / 'references/user-native-map.png').exists():
        shutil.copy2(USER, ART / 'references/user-native-map.png')
    source = read(REPORT / 'before/assets/resources/data/maps/lost-desert.json')
    native = read(ROOT / 'art-source/maps/lost-desert-ground-details-20261104/original-assets.json')
    scene = source['scene']
    assets = scene['assets']
    byname = collections.defaultdict(list)
    names = {}
    images = {}
    for key, a in native.items():
        aid = 'desert-' + key.replace('-', 'n')
        byname[a['name']].append(aid)
        names[aid] = a['name']
        images[aid] = Image.open(ROOT / 'assets/resources' / (assets[aid]['texture'] + '.png')).convert('RGBA')
    rng = random.Random(1311160)
    props = []
    keepout = []
    waters = []
    landmarks = []
    asset_checks = []
    for aid, a in assets.items():
        path = ROOT / 'assets/resources' / (a['texture'] + '.png')
        asset_checks.append({'path': str(path.relative_to(ROOT)), 'sha256': sha(path),
                             'matchesRecordedSHA': sha(path) == a['sha256']})
    assert all(a['matchesRecordedSHA'] for a in asset_checks)

    source_scales = collections.defaultdict(collections.Counter)
    for original in scene['props']:
        if original.get('role') == 'original-adapted':
            source_scales[original['assetId']][original['scale']] += 1

    def add(name, x, y, scale=None, zone='detail', layer='objects', solid=None, aid=None):
        aid = aid or rng.choice(byname[name])
        if scale is None:
            scale = source_scales[aid].most_common(1)[0][0] if source_scales[aid] else .64
        im = images[aid]
        box = im.getchannel('A').point(lambda v: 255 if v >= 96 else 0).getbbox()
        foot = [(box[0] + box[2]) / 2, box[3]]
        pivot = [foot[0] / im.width, foot[1] / im.height] if layer == 'objects' else [.5, .5]
        p = {'id': f'desert-design-{len(props):04}', 'assetId': aid,
             'sourceName': name, 'worldFoot': [x, y],
             'x': (x + HALF) * PPU, 'y': (HALF - y) * PPU,
             'scale': scale, 'pivot': pivot, 'rotation': 0,
             'layer': layer, 'depth': (HALF - y) * PPU, 'zone': zone}
        props.append(p)
        if solid is None:
            solid = name.startswith(('stone_', 'dec_', 'shizhu_')) or name in ['jinzita', 'tree_1', 'bone_1', 'grass_4', 'grass_6']
        if solid:
            w = im.width * scale / PPU
            rx = max(.3, w * (.12 if name == 'tree_1' else .26))
            ry = max(.3, min(1.1, rx * .45))
            p['draftFootprint'] = [rx, ry]
            keepout.append((x, y, rx, ry))
        return p

    # Native ground is inspected for water regions. Only source pixels from each
    # water body and its immediate shore are relocated; no painted paths.
    oldground = Image.new('RGB', (2048, 2048), tuple(scene['background']))
    for c in scene['floorChunks']:
        im = Image.open(ROOT / 'assets/resources' / (c['texture'] + '.png')).convert('RGB')
        oldground.paste(im.resize((128, 128), Image.Resampling.LANCZOS),
                        (round(c['x'] / 8), round(c['y'] / 8)))
    oldrgb = np.asarray(oldground, dtype=float)
    wet = (oldrgb[:, :, 1] > oldrgb[:, :, 0] * 1.13) & (oldrgb[:, :, 2] > oldrgb[:, :, 0] * 1.13)
    labels, count = ndimage.label(wet)
    sizes = np.bincount(labels.ravel())
    ordered = sorted(range(1, count + 1), key=lambda a: sizes[a], reverse=True)
    dry = images[byname['sail_2'][0]].crop((65, 48, 135, 72)).convert('RGB')
    tex = np.asarray(dry.resize((max(1, round(.7 * RATIO)), max(1, round(.24 * RATIO))), Image.Resampling.LANCZOS))
    yy, xx = np.indices((PREVIEW, PREVIEW))
    ground = Image.fromarray(tex[yy % tex.shape[0], xx % tex.shape[1]]).convert('RGBA')
    water_mask = Image.new('L', (PREVIEW, PREVIEW))
    patches = []

    def water(label, center, width, zone):
        ys, xs = np.where(labels == label)
        pad = 24
        box = [max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad),
               min(2048, int(xs.max()) + pad + 1), min(2048, int(ys.max()) + pad + 1)]
        pixels = oldground.crop(box).convert('RGBA')
        mask = Image.fromarray((labels[box[1]:box[3], box[0]:box[2]] == label).astype('uint8') * 255)
        alpha = mask.filter(ImageFilter.MaxFilter(39)).filter(ImageFilter.GaussianBlur(6))
        pixels.putalpha(alpha)
        dims = [round(width * RATIO), round(width * RATIO * pixels.height / pixels.width)]
        pixels = pixels.resize(dims, Image.Resampling.LANCZOS)
        ox, oy = point(*center)
        position = [round(ox - dims[0] / 2), round(oy - dims[1] / 2)]
        ground.alpha_composite(pixels, position)
        wm = mask.resize(dims, Image.Resampling.NEAREST)
        water_mask.paste(wm, position, wm)
        waters.append({'centerWorld': list(center), 'widthWorld': width,
                       'heightWorld': dims[1] / RATIO, 'zone': zone})
        patches.append({'zone': zone, 'nativeComponent': label, 'sourceGroundBox2048': box,
                        'centerWorld': list(center), 'widthWorld': width,
                        'method': 'source water and shore pixels resampled uniformly; feathered source-ground edge'})

    water(ordered[0], (-40, 37), 46, 'northwest-oasis')
    water(ordered[1], (-39, -31), 39, 'southwest-oasis')
    water(ordered[3], (57, -25), 12, 'east-camp-pool')
    water(ordered[4], (55, 16), 7, 'east-ruins-pool')

    # Very soft native dust patches frame each landmark. Their distribution does
    # not trace lanes, rings or a painted connection between the zones.
    dust_groups = [(-35, 15, 18, 6), (33, 46, 22, 11), (37, 4, 21, 13),
                   (37, -31, 23, 12), (11, -47, 20, 10), (-38, -53, 20, 8),
                   (-58, 56, 12, 8), (-6, 57, 14, 7), (-59, -2, 10, 11),
                   (-2, -4, 16, 10), (56, -53, 10, 8)]
    for cx, cy, rx, ry in dust_groups:
        for i in range(5):
            x, y = cx + rng.uniform(-rx * .55, rx * .55), cy + rng.uniform(-ry * .65, ry * .65)
            add('storm_1' if i % 3 else 'storm_2', x, y, 1.92,
                zone='native-dust', layer='rear', solid=False)

    def landmark(name, label, at):
        landmarks.append({'id': name, 'label': label, 'world': list(at)})

    landmark('northwest-oasis', '西北绿洲遗迹', (-27, 30))
    landmark('pyramids', '三金字塔与东狮身像', (36, 42))
    landmark('central-sand', '中央开阔沙地', (-3, 0))
    landmark('east-ruins', '石门与断柱遗迹', (38, 6))
    landmark('southwest-oasis', '西南绿洲', (-39, -31))
    landmark('camp', '东南矮屋营地', (39, -29))
    landmark('obelisks', '南侧方尖碑', (9, -48))
    landmark('southwest-bones', '西南骨骸空地', (-46, -52))

    add('jinzita', 37, 45, 1.92, 'pyramids')
    add('jinzita', 22, 55, .96, 'pyramids')
    add('jinzita', 50, 43, .96, 'pyramids')
    add('dec_3', 29, 29, .8319999694824219, 'pyramids')
    add('dec_3', -27, 28, .96, 'northwest-ruins')
    for x, y in [(-35, 28), (-19, 29), (-30, 21), (21, 28), (37, 28)]:
        add('dec_2', x, y, zone='sphinx-columns')
    for x, y in [(29, 24), (-27, 22), (15, 49), (51, 40)]:
        add('fire_1', x, y, zone='sphinx-braziers', solid=False)

    # Broken ruin groups, not a fully closed room or a line of road tiles.
    for name, x, y in [('shizhu_1', 24, 11), ('shizhu_2', 33, 15),
                       ('shizhu_1', 44, 10), ('shizhu_2', 47, 1),
                       ('shizhu_1', 34, -7), ('shizhu_2', 22, -4),
                       ('shizhu_2', 31, 21), ('shizhu_2', 44, 20),
                       ('shizhu_2', 19, 44), ('shizhu_2', 24, 44)]:
        add(name, x, y, zone='east-ruins')
    for name, x, y in [('dec_2', 20, 4), ('dec_1', 26, -1), ('dec_2', 41, 6),
                       ('dec_1', 42, -5), ('dec_2', 49, 6), ('dec_7', 36, 4)]:
        add(name, x, y, zone='east-ruins')
    for cx, cy, total in [(31, 6, 40), (41, -1, 22), (-27, 25, 12), (31, 33, 10), (15, -48, 24)]:
        for _ in range(total):
            add(rng.choice(['brick_1', 'brick_2', 'brick_3', 'brick_4', 'brick_5', 'brick_6']),
                cx + rng.uniform(-5, 5), cy + rng.uniform(-3, 3),
                zone='local-ruin-paving', layer='rear', solid=False)
    for x, y in [(26, -24), (39, -22), (49, -33), (34, -39), (22, -34),
                 (45, -44), (25, -45)]:
        add('dec_4', x, y, zone='camp')
    for x, y in [(30, -28), (42, -32), (19, -29), (-20, 19)]:
        add('dec_6', x, y, zone='camp')
    for x, y in [(26, -28), (40, -27), (34, -43)]:
        add('fire_2', x, y, zone='camp', solid=False)

    for x, y in [(-2, -43), (9, -39), (21, -44), (1, -54), (16, -55),
                 (-8, -56), (25, -58)]:
        add('dec_5', x, y, zone='obelisks')
    for x, y in [(-7, -47), (26, -51), (9, -58)]:
        add('dec_2', x, y, zone='obelisks')
    add('dec_7', 8, -50, zone='obelisks')
    add('stone_4', 27, -55, zone='obelisks')

    for x, y, sc in [(-47, -51, .8319999694824219), (-23, 9, .64),
                       (55, 1, .64), (-55, 16, .4479999923706055)]:
        add('bone_1', x, y, sc, 'large-bones')
    # Existing visual crack retained as scenery only, with no portal hook.
    add('liexi_3', 37, 48, .96, 'concealed-source-crack', solid=False)

    def wet_at(x, y):
        px, py = point(x, y)
        return 0 <= px < PREVIEW and 0 <= py < PREVIEW and water_mask.getpixel((int(px), int(py))) > 64

    # Trees on dry banks and small groups, with no surrounding green lawn tiles.
    trees = [(-59, 39), (-54, 29), (-48, 24), (-37, 23), (-27, 42), (-23, 46),
             (-60, 49), (-48, 50), (-55, -24), (-53, -35), (-48, -42),
             (-37, -44), (-25, -34), (-24, -22), (-43, -17),
             (53, -17), (64, -23), (59, -33), (51, -32), (59, 22),
             (-1, 61), (-65, -52), (51, -59)]
    for x, y in trees:
        if not wet_at(x, y):
            add('tree_1', x, y, zone='oasis-trees')
    for cx, cy in [(-38, 18), (-62, 9), (-14, 44), (8, 24),
                   (63, 36), (50, -8), (8, -22), (-51, -58), (-9, -63),
                   (-65, -11), (61, -49), (-3, 62)]:
        n = rng.randint(4, 8)
        for i in range(n):
            x = cx + (i - n / 2) * 2.1
            y = cy + math.sin(i * 1.3) * 1.7
            if not wet_at(x, y):
                add(rng.choice(['stone_1', 'stone_2', 'stone_3']), x, y, zone='broken-rock-group')

    # Perimeter keeps native rock scale instead of squeezing the old wall.
    for axis in range(4):
        count = math.ceil(146 / 1.8)
        for i in range(count):
            t = -73 + (i + .5) * 146 / count
            x, y = [(t, 73), (73, t), (-t, -73), (-73, -t)][axis]
            x += rng.uniform(-.18, .18)
            y += rng.uniform(-.18, .18)
            add(rng.choice(['stone_1', 'stone_2', 'stone_3']), x, y, zone='perimeter')

    # Variable clustered vegetation/ground details, not a grid or path border.
    micro_names = ['sha_1', 'sha_2', 'sha_3', 'tukuai_1', 'grass_1', 'grass_2',
                   'grass_3', 'grass_4', 'grass_5', 'grass_6', 'ni_1', 'ni_2',
                   'bone_2', 'bone_3', 'flower_1']
    weights = [12, 12, 11, 10, 15, 6, 8, 4, 4, 3, 7, 2, 3, 3, 1]
    detail_positions = []
    for _ in range(5500):
        if len(detail_positions) >= 1480:
            break
        x, y = rng.uniform(-68, 68), rng.uniform(-68, 68)
        if wet_at(x, y):
            continue
        if any(((x - cx) / (rx + 1.0)) ** 2 + ((y - cy) / (ry + .7)) ** 2 < 1
               for cx, cy, rx, ry in keepout):
            continue
        if any((x - px) ** 2 + (y - py) ** 2 < .95 ** 2 for px, py in detail_positions):
            continue
        name = rng.choices(micro_names, weights)[0]
        rear = name.startswith(('sha_', 'ni_', 'tukuai_', 'bone_'))
        add(name, x, y, zone='native-ground-detail', layer='rear' if rear else 'objects')
        detail_positions.append((x, y))

    # Water-local source overlays and floating wood retain rare native pieces.
    for name, x, y in [('wood_1', -41, 37), ('wood_2', -47, -30),
                       ('water_2', -37, 34), ('water_3', -34, -29),
                       ('water_6', -44, 35), ('water_10', -39, -33)]:
        for aid in byname[name]:
            add(name, x, y, zone='water-native-detail', solid=False, aid=aid)

    old_used = {p['assetId'] for p in scene['props']}
    used = {p['assetId'] for p in props}
    assert old_used <= used, f'Missing native types: {old_used - used}'
    # Render from native RGBA sprite pixels, no camera warp or code-painted art.
    canvas = ground.copy()
    cache = {}
    source_scale = RATIO / PPU
    for p in sorted(props, key=lambda p: (p['layer'] != 'rear', p['depth'])):
        aid = p['assetId']
        im = images[aid]
        dims = (max(1, round(im.width * p['scale'] * source_scale)),
                max(1, round(im.height * p['scale'] * source_scale)))
        key = (aid, dims)
        if key not in cache:
            cache[key] = im.resize(dims, Image.Resampling.LANCZOS)
        x, y = point(*p['worldFoot'])
        at = (round(x - dims[0] * p['pivot'][0]), round(y - dims[1] * p['pivot'][1]))
        sprite = cache[key]
        if p['zone'] == 'native-dust':
            sprite = sprite.copy()
            wet_crop = np.asarray(water_mask.crop((at[0], at[1], at[0] + dims[0], at[1] + dims[1])), dtype=np.float32) / 255
            dry_alpha = np.asarray(sprite.getchannel('A'), dtype=np.float32) * (1 - wet_crop)
            sprite.putalpha(Image.fromarray(np.clip(dry_alpha, 0, 255).astype('uint8')))
        canvas.alpha_composite(sprite, at)
    ground.save(ART / 'terrain-preview.png')
    water_mask.save(ART / 'terrain-water-mask.png')
    canvas.save(OUT / f'desert-native-compact-{VERSION}.png')
    shutil.copy2(OUT / f'desert-native-compact-{VERSION}.png', ART / f'desert-native-compact-{VERSION}.png')
    design = {'revision': REV, 'status': 'design preview; not installed', 'world': [WORLD, WORLD],
              'sourceWorld': [source['width'], source['height']], 'art_source': 'existing',
              'camera': 'Unchanged native sprite view; no camera warp, free rotation or nonuniform prop scale',
              'sourcePixelsPerWorldUnit': PPU, 'previewPixels': [PREVIEW, PREVIEW],
              'foregroundAssets': assets, 'props': props, 'terrainPatches': patches,
              'landmarks': landmarks, 'pathPolicy': 'Continuous open sand, no painted narrow paths',
              'sourceUsedForegroundTypes': len(old_used), 'allSourceForegroundTypesRetained': old_used <= used,
              'usedForegroundTypes': len(used), 'propCount': len(props),
              'runtimeWrites': [], 'collisionStatus': 'Not authored or validated; design data must not replace a runtime map.',
              'sourceAssetChecks': asset_checks,
              'terrainPolicy': 'Native sand tile sample, relocated native water/shore pixels, native dust RGBA overlays. Source PNG files unmodified.',
              'userReference': 'references/user-native-map.png', 'userReferenceSHA256': sha(USER)}
    write(ART / 'scene-layout.json', design)
    write(OUT / 'scene-layout.json', design)
    print(json.dumps({'revision': REV, 'preview': str(OUT / f'desert-native-compact-{VERSION}.png'),
                      'props': len(props), 'types': len(used), 'sourceTypesRetained': len(old_used),
                      'landmarks': len(landmarks), 'runtimeWrites': []}, ensure_ascii=False))


if __name__ == '__main__':
    assert len(sys.argv) < 2 or sys.argv[1] == 'assemble'
    assemble()

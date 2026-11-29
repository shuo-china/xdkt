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
REV = 'lost-desert-native-new-design-20261113'
ART = ROOT / 'art-source/maps' / REV
REPORT = ROOT / 'reports' / REV
OUT = ROOT.parent / 'outputs' / REV
WORLD = 160
HALF = WORLD / 2
PPU = 64
PREVIEW = 2000
RATIO = PREVIEW / WORLD
VERSION = 'v1'
USER = Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-39fcdeaa-0af1-426c-ae48-fee0931c2ed6.png')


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
    rng = random.Random(131116061)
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

    def water(center, controls, zone):
        # Shoreline is authored map geometry. Every material is sampled from
        # the unchanged native water/sand tiles, not a painted new art style.
        controls = np.asarray(controls, dtype=float)
        points = []
        for i in range(len(controls)):
            a, b, c, d = (controls[(i + j) % len(controls)] for j in [-1, 0, 1, 2])
            for t in np.arange(20) / 20:
                v = .5 * ((2*b) + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t)
                points.append(point(center[0] + v[0], center[1] + v[1]))
        high = Image.new('L', (PREVIEW * 2, PREVIEW * 2))
        from PIL import ImageDraw
        ImageDraw.Draw(high).polygon([(x*2, y*2) for x, y in points], fill=255)
        mask = high.resize((PREVIEW, PREVIEW), Image.Resampling.LANCZOS)
        alpha = np.asarray(mask, dtype=np.float32)[:, :, None] / 255
        outside = np.asarray(mask.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.1)), dtype=np.float32)[:, :, None] / 255
        bank = np.maximum(outside - alpha, 0) * .68
        def material(name):
            im = images[byname[name][0]].crop((65,48,135,72)).convert('RGB')
            im = np.asarray(im.resize((max(1,round(.7*RATIO)),max(1,round(.24*RATIO))),Image.Resampling.LANCZOS))
            return im[yy % im.shape[0], xx % im.shape[1]].astype(np.float32)
        rgb = np.asarray(ground.convert('RGB'), dtype=np.float32)
        rgb = rgb*(1-bank) + material('sail_1')*bank
        rgb = rgb*(1-alpha) + material('water_1')*alpha
        ground.paste(Image.fromarray(np.clip(rgb,0,255).astype('uint8')).convert('RGBA'), (0,0))
        npmask = np.maximum(np.asarray(water_mask), np.asarray(mask))
        water_mask.paste(Image.fromarray(npmask), (0,0))
        patches.append({'zone':zone,'centerWorld':list(center),
                        'shoreControlPointsWorldRelative':controls.tolist(),
                        'materials':[byname[n][0] for n in ['sail_2','sail_1','water_1']],
                        'method':'Curved map-data shore, native water/sand tile samples; no source-rectangle cut edge'})

    water((40,40), [(-15,2),(-13,8),(-8,11),(-2,10),(4,11),(12,6),
                    (14,-1),(11,-7),(4,-10),(-3,-8),(-8,-6),(-11,-2)], 'northeast-oasis')
    water((-41,-35), [(-15,3),(-10,8),(-3,9),(3,6),(8,7),(14,2),
                      (10,-3),(3,-6),(-3,-10),(-9,-8),(-12,-3)], 'southwest-oasis')
    water((55,-13), [(-5,0),(-4,2.5),(-1,3.2),(3,2.5),(5,0),(4,-2),(1,-3),(-3,-2)], 'east-small-pool')
    water((-6,50), [(-4,0),(-3,2),(-.5,2.7),(2.6,1.8),(4,-.3),(2,-2.2),(-1,-2.4)], 'north-small-pool')

    # Very soft native dust patches frame each landmark. Their distribution does
    # not trace lanes, rings or a painted connection between the zones.
    dust_groups = [(-41,43,25,13), (40,43,22,10), (-36,-10,23,14),
                   (38,-40,23,12), (0,4,22,19), (-48,-52,18,8),
                   (1,62,18,6), (-62,17,10,12), (63,10,8,19),
                   (3,-54,16,8)]
    for cx, cy, rx, ry in dust_groups:
        for i in range(5):
            x, y = cx + rng.uniform(-rx * .55, rx * .55), cy + rng.uniform(-ry * .65, ry * .65)
            add('storm_1' if i % 3 else 'storm_2', x, y, 1.92,
                zone='native-dust', layer='rear', solid=False)

    def landmark(name, label, at):
        landmarks.append({'id': name, 'label': label, 'world': list(at)})

    landmark('pyramids', '西北金字塔群', (-41,43))
    landmark('northeast-oasis', '东北绿洲', (39,40))
    landmark('central-ruins', '中央独像与断门遗迹', (0,5))
    landmark('camp', '西侧矮屋营地', (-37,-10))
    landmark('southwest-oasis', '西南绿洲', (-41,-35))
    landmark('obelisks', '东南方尖碑', (38,-40))
    landmark('east-pool', '东侧小水洼', (55,-13))
    landmark('south-open', '南侧开阔沙地', (-2,-40))

    add('jinzita', -41,42,1.92,'pyramids')
    add('jinzita', -58,51,.96,'pyramids')
    add('jinzita', -23,46,.96,'pyramids')
    add('dec_3', 0,14,.8319999694824219,'central-ruins')
    for x, y in [(-7,14),(7,15),(-10,7),(10,8),(3,-5)]:
        add('dec_2', x, y, zone='sphinx-columns')
    for x, y in [(0,9),(-48,38),(-27,40),(3,-10)]:
        add('fire_1', x, y, zone='sphinx-braziers', solid=False)

    # Broken ruin groups, not a fully closed room or a line of road tiles.
    for name, x, y in [('shizhu_1',-16,4),('shizhu_1',14,4),('shizhu_1',-2,-12),
                       ('shizhu_2',-14,18),('shizhu_2',14,17),('shizhu_2',-10,-6),
                       ('shizhu_2',11,-8),('shizhu_2',-7,26),('shizhu_2',3,26),('shizhu_2',-28,41)]:
        add(name,x,y,zone='central-ruins')
    for name,x,y in [('dec_2',-18,-2),('dec_1',-3,0),('dec_2',17,-6),
                      ('dec_1',8,-6),('dec_2',18,9),('dec_7',3,0)]:
        add(name,x,y,zone='central-ruins')
    for cx,cy,total in [(0,1,45),(-9,8,22),(-35,-9,18),(-41,39,10),(38,-40,24)]:
        for _ in range(total):
            add(rng.choice(['brick_1', 'brick_2', 'brick_3', 'brick_4', 'brick_5', 'brick_6']),
                cx + rng.uniform(-5, 5), cy + rng.uniform(-3, 3),
                zone='local-ruin-paving', layer='rear', solid=False)
    for x,y in [(-45,-2),(-35,1),(-25,-3),(-49,-13),(-35,-13),(-21,-16),(-22,-23)]:
        add('dec_4', x, y, zone='camp')
    for x,y in [(-40,-7),(-29,-12),(-52,-18),(-20,-28)]:
        add('dec_6', x, y, zone='camp')
    for x,y in [(-45,-6),(-34,-5),(-26,-20)]:
        add('fire_2', x, y, zone='camp', solid=False)

    for x,y in [(29,-33),(39,-29),(48,-34),(25,-46),(37,-46),(49,-45),(40,-54)]:
        add('dec_5', x, y, zone='obelisks')
    for x,y in [(24,-39),(54,-43),(31,-53)]:
        add('dec_2', x, y, zone='obelisks')
    add('dec_7',38,-41,zone='obelisks')
    add('stone_4',51,-54,zone='obelisks')

    for x,y,sc in [(-57,-49,.8319999694824219),(50,14,.64),
                    (-1,-39,.64),(-16,54,.4479999923706055)]:
        add('bone_1', x, y, sc, 'large-bones')
    # Existing visual crack retained as scenery only, with no portal hook.
    add('liexi_3',-41,45,.96,'concealed-source-crack',solid=False)

    def wet_at(x, y):
        px, py = point(x, y)
        return 0 <= px < PREVIEW and 0 <= py < PREVIEW and water_mask.getpixel((int(px), int(py))) > 64

    # Trees on dry banks and small groups, with no surrounding green lawn tiles.
    trees = [(23,45),(29,53),(42,55),(56,45),(57,33),(44,27),(30,29),
             (-58,-30),(-52,-24),(-40,-23),(-28,-27),(-23,-39),(-37,-48),(-52,-45),
             (-59,-11),(-17,-7),(-59,-56),(49,-7),(61,-13),(58,-19),
             (-12,55),(2,51),(13,48),(-58,22),(62,8),(14,-57)]
    for x, y in trees:
        if not wet_at(x, y):
            add('tree_1', x, y, zone='oasis-trees')
    for cx,cy in [(-62,24),(-30,22),(4,60),(61,25),(29,12),
                  (-60,1),(15,-28),(-6,-60),(59,-57),(-57,-60),
                  (62,-1),(-5,-25)]:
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
    for name,x,y in [('wood_1',40,39),('wood_2',-44,-35),
                     ('water_2',37,38),('water_3',-39,-34),
                     ('water_6',43,37),('water_10',-43,-37)]:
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
              'terrainPolicy': 'Native sand/water tile samples on freshly authored curved map-data shorelines, native dust RGBA overlays. Source PNG files unmodified.',
              'userReference': 'references/user-native-map.png', 'userReferenceSHA256': sha(USER)}
    write(ART / 'scene-layout.json', design)
    write(OUT / 'scene-layout.json', design)
    print(json.dumps({'revision': REV, 'preview': str(OUT / f'desert-native-compact-{VERSION}.png'),
                      'props': len(props), 'types': len(used), 'sourceTypesRetained': len(old_used),
                      'landmarks': len(landmarks), 'runtimeWrites': []}, ensure_ascii=False))


if __name__ == '__main__':
    assert len(sys.argv) < 2 or sys.argv[1] == 'assemble'
    assemble()

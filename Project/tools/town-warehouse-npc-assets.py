"""Pack the approved veteran still and square warehouse emblem for Cocos."""
import argparse
import hashlib
import json
from pathlib import Path
import uuid
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / 'assets/resources'
MAP = RES / 'data/maps/mengzhong.json'
NPCS = RES / 'data/mengzhong-npcs.json'
MAP_ART = RES / 'maps/mengzhong-npc-grounding-bestiary-book-20261205'
UI_ART = RES / 'art/mengzhong-approved-service-icons-20261205'
ID = 'warehouse-veteran-npc'


def dump(path, data, compact=False):
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':') if compact else None,
                      indent=None if compact else 2)
    path.write_bytes((text + '\n').encode('utf-8'))


def matte_bounds(path):
    image = Image.open(path).convert('RGBA')
    alpha = image.getchannel('A').point(lambda n: n if n >= 16 else 0)
    image.putalpha(alpha)
    bounds = alpha.getbbox()
    assert bounds, f'Empty asset: {path}'
    return image.crop(bounds)


def metadata(path, source, width, height):
    dest = path.with_suffix('.png.meta')
    data = json.loads(source.read_text(encoding='utf8'))
    old = data['uuid']
    new = json.loads(dest.read_text(encoding='utf8'))['uuid'] if dest.exists() else str(uuid.uuid4())
    data = json.loads(json.dumps(data).replace(old, new))
    for sub in data['subMetas'].values():
        sub['displayName'] = path.stem
        if sub['importer'] == 'sprite-frame':
            sub['userData'].update(width=width, height=height, rawWidth=width, rawHeight=height,
                                   trimX=0, trimY=0, offsetX=0, offsetY=0, trimType='none')
    dump(dest, data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('character', type=Path)
    ap.add_argument('icon', type=Path)
    args = ap.parse_args()
    # The same 256-pixel body height and 121 source-unit footprint as town peers.
    figure = matte_bounds(args.character)
    width = round(figure.width * 256 / figure.height)
    figure = figure.resize((width, 256), Image.Resampling.LANCZOS)
    padded_w, padded_h = width + 12, 286
    foot = 262
    opacity = Image.new('L', (padded_w, padded_h))
    ImageDraw.Draw(opacity).ellipse((23, foot-7, padded_w-23, foot+8), fill=87)
    ground = Image.new('RGBA', opacity.size, (43, 29, 20, 0))
    ground.putalpha(opacity.filter(ImageFilter.GaussianBlur(4)))
    ground.alpha_composite(figure, (6, 6))
    character = MAP_ART / f'{ID}.png'
    ground.save(character, optimize=True)
    metadata(character, MAP_ART / 'plaza-recycler-npc-shadow-blink.png.meta', padded_w, padded_h)

    icon = matte_bounds(args.icon)
    ratio = 136 / max(icon.size)
    icon = icon.resize(tuple(round(n*ratio) for n in icon.size), Image.Resampling.LANCZOS)
    assert .75 <= icon.width/icon.height <= 1.27, 'Chest silhouette should be close to square'
    symbol = Image.new('RGBA', (160, 160))
    symbol.alpha_composite(icon, ((160-icon.width)//2, (160-icon.height)//2))
    target = UI_ART / 'warehouse.png'
    symbol.save(target, optimize=True)
    metadata(target, UI_ART / 'recycle.png.meta', 160, 160)

    asset = dict(texture=f'maps/{MAP_ART.name}/{ID}', width=padded_w, height=padded_h,
                 sha256=hashlib.sha256(character.read_bytes()).hexdigest())
    scale = 121/256
    d = json.loads(MAP.read_text(encoding='utf8'))
    scene = d['scene']
    inn = next(node for node in scene['props'] if node['assetId'] == 'town-inn')
    # South of the inn's left front, on open grass.
    x, y = 5374, 3980
    assert y > inn['y']
    grid = d['collisionGrid']
    for row_offset in range(-4, 5):
        row = int(y/scene['sourceHeight']*grid['rows'])+row_offset
        col = int(x/scene['sourceWidth']*grid['columns'])
        assert grid['passable'][row][col-4:col+5] == '111111111', 'Placement not on walkable ground'
    prop = dict(assetId=ID, x=x, y=y, width=padded_w*scale, height=padded_h*scale,
                scale=scale, depth=y, pivot=[.5, foot/padded_h], role='npc', rotation=0,
                flipX=False, layer='objects', editorId=ID)
    scene['assets'][ID] = asset
    scene['props'] = [node for node in scene['props'] if node['assetId'] != ID] + [prop]
    scene['visibleTownNpcAssetIds'] = list(dict.fromkeys([*scene['visibleTownNpcAssetIds'], ID]))
    dump(MAP, d, compact=True)

    services = json.loads(NPCS.read_text(encoding='utf8'))
    entry = dict(id='warehouse', assetId=ID, name='仓库管理员', functionId='warehouse',
                 functionTitle='仓库', icon='warehouse', bubbleHeadX=.56)
    services['npcs'] = [node for node in services['npcs'] if node['id'] != 'warehouse'] + [entry]
    dump(NPCS, services)
    print(json.dumps({'placed': prop, 'iconSize': list(icon.size), 'artSource': 'host_image'}))


if __name__ == '__main__':
    main()

"""Pack the approved guard frames for the field using the same D2 body scale as Niutoumo."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from PIL import Image


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
ORIGINAL = PROJECT / 'art-source/originals/niumoGuard'
NAME = 'NiumoGuardFrames'
GEOMETRY = 2
BORDER = 3


def read(path):
    return json.loads(path.read_text('utf-8-sig'))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pack(output):
    registration = read(ORIGINAL / 'stage/registration.json')
    previous = read(HERE / 'registration.json')['guardPreviousFiles']
    key = 'assets/resources/spine/niumo-guard-frames/' + NAME + 'Pixels.json'
    skeleton = read(HERE.parent / 'frame-runtime-masters' / previous[key] / Path(key).name)
    skeleton['animations'].pop('hurt', None)  # The four authored actions have distinct source frames.
    # D2's horn reaches row 0. Its forward hoof ends on row 82; the checkerboard below is the cast shadow.
    calibration = read(HERE / 'guard-calibration.json')
    top, bottom = calibration['bodyTopY'], calibration['soleBottomExclusiveY']
    assert (top, bottom) == (0, 83)
    first = registration['entries'][0]
    source_height = first['bounds'][3] - first['bounds'][1]
    target = (bottom - top) * 2
    # Half a texel of sampling compensation leaves 166 visible rows after the alpha cutoff.
    scale = (target + 0.5) / source_height
    width, height = registration['canvasWH']
    scaled = (math.ceil(width * scale), math.ceil(height * scale))
    ox, oy = (n * scale for n in registration['anchorCanvasXY'])
    tiles, attachments = {}, {}
    visible_bounds = {}
    for frame in registration['entries']:
        name = frame['name']
        path = ORIGINAL / 'prepared' / frame['source'].replace('\\', '/').split('/prepared/')[-1]
        assert sha(path) == frame['sourceSha256'], name
        with Image.open(path) as image:
            assert image.size == (width, height)
            # A common padded canvas and exact sampling box preserve the fractional root and
            # use precisely the same scale on both axes, including attack reach and the fallen pose.
            canvas = Image.new('RGBA', (width + 4, height + 4))
            canvas.paste(image, (0, 0))
        box = (0, 0, scaled[0] / scale, scaled[1] / scale)
        small = canvas.resize(scaled, Image.Resampling.LANCZOS, box=box)
        alpha = small.getchannel('A').point(lambda value: value if value >= 32 else 0)
        small.putalpha(alpha)
        small.paste((0, 0, 0, 0), (0, 0, *small.size), alpha.point(lambda value: 0 if value else 255))
        bounds = alpha.getbbox()
        assert bounds is not None, name
        left, up, right, down = bounds
        tile = small.crop(bounds)
        visible_bounds[name] = bounds
        tiles[name] = tile
        attachments[name] = dict(type='region', path=name, x=(left + right - 2 * ox),
                                 y=2 * oy - up - down, width=tile.width * GEOMETRY,
                                 height=tile.height * GEOMETRY)
    positions = {}
    x = y = row_height = 0
    for name in sorted(tiles, key=lambda key: -tiles[key].height):
        tile = tiles[name]
        if x + tile.width + 2 * BORDER > 1024:
            x, y, row_height = 0, y + row_height, 0
        positions[name] = (x + BORDER, y + BORDER)
        x += tile.width + 2 * BORDER
        row_height = max(row_height, tile.height + 2 * BORDER)
    aw = max(x + tiles[n].width + BORDER for n, (x, _) in positions.items())
    ah = y + row_height
    aw, ah = (math.ceil(n / 4) * 4 for n in (aw, ah))
    assert max(aw, ah) <= 2048
    atlas = Image.new('RGBA', (aw, ah))
    lines = [NAME + '.png', f'size: {aw},{ah}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, tile in tiles.items():
        tx, ty = positions[name]
        atlas.paste(tile, (tx, ty))
        lines += [name, '  rotate: false', f'  xy: {tx}, {ty}', f'  size: {tile.width}, {tile.height}',
                  f'  orig: {tile.width}, {tile.height}', '  offset: 0, 0', '  index: -1']
    skeleton['skeleton'].update(width=scaled[0] * GEOMETRY, height=scaled[1] * GEOMETRY)
    skeleton['skins'][0]['attachments']['frame'] = attachments

    boxes = list(visible_bounds.values())
    measured = tiles[first['name']].height
    assert measured == target
    counts = {action: sum(n.startswith(action + '_') for n in tiles) for action in skeleton['animations']}
    assert counts == {'idle': 12, 'move': 12, 'attack': 12, 'die': 8}
    metrics = dict(height=target * GEOMETRY, width=tiles[first['name']].width * GEOMETRY, shadowX=0,
                   shadowWidth=round(200 * target * GEOMETRY / source_height),
                   previewBounds=[(min(b[0] for b in boxes) - ox) * GEOMETRY, (oy - max(b[3] for b in boxes)) * GEOMETRY,
                                  (max(b[2] for b in boxes) - ox) * GEOMETRY, (oy - min(b[1] for b in boxes)) * GEOMETRY])
    proof = dict(art_source='existing', reference=calibration['reference'], referenceSha256=calibration['referenceSha256'],
                 catalogId='appr-203', direction='D2 right', bodyTopY=top, soleBottomExclusiveY=bottom,
                 sourceFrameRegistration=(ORIGINAL / 'stage/registration.json').relative_to(PROJECT).as_posix(),
                 sourceRegistrationSha256=sha(ORIGINAL / 'stage/registration.json'),
                 sourceFrameCount=len(tiles), sourceBodyHeight=source_height, scale=scale,
                 targetTextureHeight=target, measuredTextureHeight=measured, geometryPerTexturePixel=GEOMETRY,
                 scaledFootAnchor=[ox, oy], atlasSize=[aw, ah], actions=counts, metrics=metrics)
    output.mkdir(parents=True, exist_ok=True)
    atlas.save(output / (NAME + '.png'), optimize=True)
    (output / (NAME + 'Pixels.atlas')).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    write(output / (NAME + 'Pixels.json'), skeleton)
    write(output / 'guard-calibration.json', proof)
    print(counts, (aw, ah), metrics, 'measured texture height', measured)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Destination for the candidate atlas, skeleton and calibration record')
    pack(parser.parse_args().output)


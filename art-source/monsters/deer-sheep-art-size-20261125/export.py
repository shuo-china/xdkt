"""Export the existing, keyed HD poses at their new native size and fixed foot origin."""
import argparse
import hashlib
import json
import math
import re
import sys
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageChops

PROJECT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(PROJECT / 'tools'))
from animal_frame_art import ART_SCALE, resize_rig

OUTPUTS = PROJECT.parent / 'outputs'
DEER = OUTPUTS / 'deer-four-actions-20261113'
SHEEP = OUTPUTS / 'sheep-video-install-20261113'
REGION = re.compile(r'^(\w+)\s+rotate: false\s+xy: (\d+), (\d+)\s+size: (\d+), (\d+)\s+orig: (\d+), (\d+)\s+offset: 0, 0', re.M)


@lru_cache(None)
def read_json(path):
    return json.loads(path.read_bytes())


def read_master(path):
    data = (PROJECT / path).read_bytes()
    if hashlib.sha256(data).hexdigest() != Path(path).parent.name:
        raise ValueError('Changed source master ' + path)
    return data


def registered(crop, size, pos, frame_size, scale):
    # Use the original registration at both resolutions, including its subpixel
    # motion represented by the attack mesh. A new per-frame pivot would cause jitter.
    extent = tuple(round(n * scale) for n in size)
    tile = Image.new('RGBA', tuple(round(n * scale) for n in frame_size))
    corner = tuple(round(n * scale) for n in pos)
    if min(corner) < 0 or any(x + n > limit for x, n, limit in zip(corner, extent, tile.size)):
        raise ValueError('Pose exceeds its registered frame')
    tile.alpha_composite(crop.resize(extent, Image.Resampling.LANCZOS), corner)
    return tile


def translated_crop(image, ratio, origin, foot, canvas, scale):
    x, y, right, bottom = image.getbbox()
    size = (round((right - x) * ratio), round((bottom - y) * ratio))
    pos = (round(foot[0] + (x - origin[0]) * ratio), round(foot[1] + (y - origin[1]) * ratio))
    return registered(image.crop((x, y, right, bottom)), size, pos, canvas, scale)


def death_cell(path, index):
    with Image.open(path) as sheet:
        w, h = sheet.size
        col, row = index % 4, index // 4
        return sheet.crop((round(col*w/4), round(row*h/2), round((col+1)*w/4), round((row+1)*h/2))).convert('RGBA')


def deer_tile(action, index, canvas, scale):
    if action == 'die' and index:
        cell = death_cell(OUTPUTS/'deer-death-generated-20261113/deer-death-sheet.png', index)
        arr = np.array(cell)
        _, labels, stats, _ = cv2.connectedComponentsWithStats((arr[:,:,3] > 32).astype('uint8'), 8)
        mask = (labels == 1 + np.argmax(stats[1:,cv2.CC_STAT_AREA])).astype('uint8')
        arr[:,:,3] *= cv2.dilate(mask, np.ones((3,3), np.uint8))
        arr[:,:,3][arr[:,:,3] < 16] = 0
        return translated_crop(Image.fromarray(arr), 96/315, (193,[407,384][index//4]), (100,144), canvas, scale)
    if action == 'die':
        action = 'idle'  # The accepted death entry is the standing pose.
    if action == 'attack':
        frame = read_json(PROJECT/'art-source/monsters/deer-video-strike-20261119/video-cut.json')['frames'][index]['sourceFrame']
    else:
        frame = read_json(DEER/'choices.json')[action]['indices'][index]
    top, ground = {'idle':(176,654), 'move':(174,660), 'attack':(180,650)}[action]
    with Image.open(DEER/'keyed'/action/f'{frame:03d}.png') as im:
        return translated_crop(im, 96/(ground-top), (600,ground), (100,144), canvas, scale)


def sheep_tile(action, index, canvas, scale):
    if action == 'die':
        cell = death_cell(OUTPUTS/'sheep-death-20261113/transparent.png', index)
        cell.putalpha(cell.getchannel('A').point(lambda a: a if a > 32 else 0))
        crop = cell.crop(cell.getbbox())
        return registered(crop, (canvas[0]-4, canvas[1]-4), (2,2), canvas, scale)
    x, top, right, ground = read_json(SHEEP/'keyed-info.json')[action]['bounds'][0]
    ratio, center = 94/(ground-top), (right+x)/2
    if action == 'idle':
        # The 51-frame idle has one continuous, subpixel registration.
        frame = 9 + index
        affine = (1/(scale*ratio), 0, center-80/ratio, 0, 1/(scale*ratio), ground-110/ratio)
        with Image.open(SHEEP/'keyed/idle'/f'{frame:03d}.png') as im:
            return im.transform(tuple(round(n*scale) for n in canvas), Image.Transform.AFFINE, affine, Image.Resampling.BICUBIC)
    frame = read_json(SHEEP/'choices.json')[action]['indices'][index]
    with Image.open(SHEEP/'keyed'/action/f'{frame:03d}.png') as im:
        return translated_crop(im, ratio, (center,ground), (80,110), canvas, scale)


def pack(tiles):
    padded = sorted(tiles, key=lambda key: -tiles[key].height)
    widest = max(im.width for im in tiles.values()) + 4
    choices = []
    for columns in range(1, 2048//widest + 1):
        limit = columns * widest
        positions = {}
        x = y = row_height = 0
        for key in padded:
            w, h = tiles[key].size
            if x + w + 4 > limit:
                y += row_height
                x = row_height = 0
            positions[key] = (x+2, y+2)
            x += w+4
            row_height = max(row_height, h+4)
        height = math.ceil((y + row_height)/4)*4
        width = math.ceil(max(positions[k][0] + tiles[k].width + 2 for k in tiles)/4)*4
        if height <= 2048:
            choices.append((width * height, width, height, positions))
    _, width, height, positions = min(choices, key=lambda item: item[:2])
    page = Image.new('RGBA', (width,height))
    for key, tile in tiles.items():
        page.paste(tile, positions[key])
    return page, positions


def format_rig(rig):
    text = json.dumps(rig, indent=2, ensure_ascii=False)
    for field in ('uvs','triangles','vertices'):
        text = re.sub(r'("' + field + r'": )(\[[^\]]+\])',
                      lambda m: m[1] + json.dumps(json.loads(m[2]), separators=(',',':')), text)
    return text + '\n'


def export(kind, out):
    spec = read_json(Path(__file__).with_name('registration.json'))['animals'][kind]
    scale = ART_SCALE[kind]
    assert spec['artScale'] == scale
    original = spec['previousMasters']
    atlas_name = next(n for n in original if n.endswith('.atlas'))
    rig_name = next(n for n in original if n.endswith('.json'))
    atlas = read_master(original[atlas_name]).decode().replace('\r\n', '\n')
    page_name = atlas.strip().splitlines()[0]
    read_master(original[page_name])
    old_page = Image.open(PROJECT/original[page_name]).convert('RGBA')
    original_rig = json.loads(read_master(original[rig_name]))
    tiles = {}
    render = deer_tile if kind == 'deer' else sheep_tile
    for name, x, y, w, h, ow, oh in REGION.findall(atlas):
        x, y, w, h, ow, oh = map(int, (x,y,w,h,ow,oh))
        assert (w,h) == (ow,oh)
        action, number = name.split('_')
        base = render(action, int(number), (w,h), 1)
        accepted = old_page.crop((x,y,x+w,y+h))
        # Verify the HD source and its registration against every accepted frame.
        diff = ImageChops.difference(base.convert('RGBa'), accepted.convert('RGBa'))
        if max(high for low, high in diff.getextrema()) > 1:
            raise ValueError(f'{kind}/{name}: HD source does not reproduce the accepted pose: {diff.getextrema()}')
        tiles[name] = render(action, int(number), (w,h), scale)
    assert set(tiles) == set(original_rig['skins'][0]['attachments']['frame'])
    page, positions = pack(tiles)
    lines = ['', page_name, f'size: {page.width},{page.height}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, tile in tiles.items():
        x, y = positions[name]
        lines += [name, '  rotate: false', f'  xy: {x}, {y}', f'  size: {tile.width}, {tile.height}',
                  f'  orig: {tile.width}, {tile.height}', '  offset: 0, 0', '  index: -1']
    out.mkdir(parents=True, exist_ok=True)
    page.save(out/page_name, compress_level=9)
    (out/atlas_name).write_text('\n'.join(lines)+'\n', encoding='utf-8')
    (out/rig_name).write_text(format_rig(resize_rig(original_rig, scale)), encoding='utf-8')
    print(f'{kind}: {len(tiles)} HD poses, {page.width} x {page.height}, art x{scale}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    arguments = parser.parse_args()
    for animal in ART_SCALE:
        export(animal, arguments.destination/(animal + '-frames'))

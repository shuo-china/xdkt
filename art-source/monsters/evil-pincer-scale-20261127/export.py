"""Export the four existing evil pincer actions at 120% of their authored size."""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageChops, ImageOps

PROJECT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(PROJECT / 'tools'))
from animal_frame_art import resize_rig

SCALE = 1.2
PREFIX = 'EvilCentipedeFrames'
MASTERS = PROJECT / 'art-source/monsters/frame-runtime-masters'
OLD_FILES = {
    PREFIX + '-h4-p000.png': '21e6fdc63bbac1541f71b67e77308144b04ed4f6d92053d62d7202ea1729b674',
    PREFIX + 'Pixels.atlas': 'fc34f7e8a1e26aab2888a881b63eea383cde9096b3a881124cc7f23b8d4d5ad4',
    PREFIX + 'Pixels.json': '567e0dc67be598027aabc8f24caa74611e5f135828ffe73db7dd0cd6298ae982',
}
REGION = re.compile(r'^(\w+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)', re.M)


def old_file(name):
    digest = OLD_FILES[name]
    path = MASTERS / digest / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Old master changed: {name}')
    return path


def clean(image):
    # Same alpha threshold and minimum component area as the original four-action export.
    pixels = np.array(image)
    count, labels, stats, _ = cv2.connectedComponentsWithStats((pixels[:, :, 3] > 32).astype('uint8'), 8)
    keep = np.zeros(count, dtype=bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= 8
    pixels[:, :, 3][~keep[labels]] = 0
    return Image.fromarray(pixels)


def source_frames(keyed):
    ratio = 164 / 680
    for action in ('idle', 'move', 'attack'):
        for i in range(12):
            with Image.open(keyed / action / f'{i:02}.png') as image:
                yield f'{action}_{i:02}', clean(image.convert('RGBA')), ratio
    source = PROJECT / 'art-source/monsters/evil-pincer-four-actions-20261113/sources/death.png'
    with Image.open(source) as sheet:
        for i in range(8):
            col, row = i % 4, i // 4
            cell = clean(sheet.crop((col * sheet.width // 4, row * sheet.height // 2,
                                     (col + 1) * sheet.width // 4, (row + 1) * sheet.height // 2)).convert('RGBA'))
            if i == 0:
                left, _, right, _ = cell.getbbox()
                death_ratio = 962 * ratio / (right - left)
            yield f'die_{i:02}', cell, death_ratio


def export_tile(image, ratio, accepted, name):
    # Reconstruct the accepted crop first, including the two transparent border pixels.
    width, height = (round(n * ratio) for n in image.size)
    old = clean(image.resize((width, height), Image.Resampling.LANCZOS))
    left, top, right, bottom = old.getbbox()
    base = ImageOps.expand(old.crop((left, top, right, bottom)), border=2)
    if base.size != accepted.size or ImageChops.difference(base.convert('RGBa'), accepted.convert('RGBa')).getbbox(alpha_only=False):
        raise ValueError(f'Keyed source or crop differs from the accepted texture: {name}')
    # Sample that same rectangle directly from the HD source so its origin relative
    # to the foot stays the same even when the texture dimensions round to integers.
    dx, dy = image.width / width, image.height / height
    pad = 16
    box = (pad + (left - 2) * dx, pad + (top - 2) * dy,
           pad + (right + 2) * dx, pad + (bottom + 2) * dy)
    size = tuple(round(n * SCALE) for n in base.size)
    return clean(ImageOps.expand(image, border=pad).resize(size, Image.Resampling.LANCZOS, box))


def export(keyed, destination):
    png, atlas, rig = OLD_FILES
    pattern = old_file(atlas).read_text(encoding='utf-8')
    regions = {name: tuple(map(int, rect)) for name, *rect in REGION.findall(pattern)}
    page = Image.open(old_file(png)).convert('RGBA')
    tiles = {}
    for name, image, ratio in source_frames(keyed):
        x, y, w, h = regions[name]
        tiles[name] = export_tile(image, ratio, page.crop((x, y, x + w, y + h)), name)
    assert regions.keys() == tiles.keys()
    positions = {}
    x = y = row_height = 0
    for name in sorted(tiles, key=lambda n: -tiles[n].height):
        w, h = tiles[name].size
        if x + w > 1536:
            x = 0
            y += row_height
            row_height = 0
        positions[name] = (x, y)
        x += w
        row_height = max(row_height, h)
    width = max(positions[n][0] + tile.width for n, tile in tiles.items())
    packed = Image.new('RGBA', (width, y + row_height))
    lines = [png, f'size: {packed.width},{packed.height}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, tile in tiles.items():
        x, y = positions[name]
        packed.paste(tile, (x, y))
        lines.extend([name, '  rotate: false', f'  xy: {x}, {y}', f'  size: {tile.width}, {tile.height}',
                      f'  orig: {tile.width}, {tile.height}', '  offset: 0, 0', '  index: -1'])
    destination.mkdir(parents=True, exist_ok=True)
    packed.save(destination / png, compress_level=9)
    (destination / atlas).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    original = json.loads(old_file(rig).read_bytes())
    resized = resize_rig(original, SCALE)
    assert resized['animations'] == original['animations']
    (destination / rig).write_text(json.dumps(resized, indent=2) + '\n', encoding='utf-8')
    print(f'Verified {len(tiles)} original frames. Exported {packed.width}x{packed.height}, geometry x{SCALE}.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--keyed', type=Path, default=Path.home() / 'evil-pincer-integration-20261113')
    args = parser.parse_args()
    export(args.keyed, args.destination)

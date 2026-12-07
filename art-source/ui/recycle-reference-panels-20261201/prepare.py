"""Extract interactive surfaces and clean the live data areas in the two supplied panels."""

import hashlib
import json
import shutil
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
RESOURCES = PROJECT / 'assets/resources'
MANUAL = Image.open(SOURCE / 'manual-reference.png').convert('RGB')
SETTINGS = Image.open(SOURCE / 'settings-reference.png').convert('RGB')
PIECES = {}


def add(name, image, origin=(0, 0)):
    PIECES[name] = (image.convert('RGBA'), origin)


def cut(name, reference, paper, bounds):
    add(name, reference.crop(bounds), bounds[:2])
    # Keep an opaque overlap below the sprite edge so bilinear filtering cannot expose the world.
    x, y, right, bottom = bounds
    paper.paste((0, 0, 0, 0), (x+4, y+4, right-4, bottom-4))


def clean_paper(image, bounds, fade):
    """Interpolate lighting from clear edges, then restore grain from the local paper."""
    x, y, right, bottom = bounds
    rgb = np.array(image.convert('RGB'), dtype=np.float32)
    sample = 8
    top = np.median(rgb[y-sample:y, x:right], axis=0)[None, :, :]
    lower = np.median(rgb[bottom:bottom+sample, x:right], axis=0)[None, :, :]
    vertical = np.linspace(0, 1, bottom-y)[:, None, None]
    fill = cv2.GaussianBlur(np.float32(top*(1-vertical) + lower*vertical), (0, 0), 9)
    grain_patch = np.array(MANUAL.crop((83, 1349, 1021, 1395)), dtype=np.float32)
    grain = grain_patch - cv2.GaussianBlur(grain_patch, (0, 0), 2)
    rows, cols = np.indices((bottom-y, right-x))
    tile_y, grain_y = np.divmod(rows+y, grain.shape[0])
    tile_x, grain_x = np.divmod(cols+x, grain.shape[1])
    grain_y = np.where(tile_y % 2, grain.shape[0]-1-grain_y, grain_y)
    grain_x = np.where(tile_x % 2, grain.shape[1]-1-grain_x, grain_x)
    fill += grain[grain_y, grain_x]
    distance = np.minimum.reduce([rows, bottom-y-1-rows, cols, right-x-1-cols])
    opacity = np.clip(distance / fade, 0, 1)[:, :, None]
    patch = rgb[y:bottom, x:right]
    image.paste(Image.fromarray(np.uint8(np.clip(patch*(1-opacity)+fill*opacity, 0, 255))), (x, y))


def erase_caption(pixels, bounds):
    x, y, right, bottom = bounds
    left_color = np.median(pixels[y:bottom, x-7:x, :3], axis=1)
    right_color = np.median(pixels[y:bottom, right:right+7, :3], axis=1)
    t = np.linspace(0, 1, right-x)[None, :, None]
    pixels[y:bottom, x:right, :3] = left_color[:, None]*(1-t) + right_color[:, None]*t


def grey_track(pixels):
    rgb = pixels[:, :, :3].astype(float)
    r, g, b = np.moveaxis(rgb, -1, 0)
    weight = np.clip((g-r-1)/10, 0, 1) * np.clip((g-b-4)/16, 0, 1)
    gray = np.clip(.85*g + 48, 0, 245)
    muted = gray[:, :, None] * np.array([1, 1.01, .96])
    pixels[:, :, :3] = np.rint(rgb*(1-weight[:, :, None]) + muted*weight[:, :, None])


def checkbox(name, reference, bounds, donor, mode):
    x, y, right, bottom = bounds
    original = np.array(reference.crop(bounds), dtype=float)
    patch = np.array(donor.resize((right-x, bottom-y), Image.Resampling.LANCZOS), dtype=float)
    # Feather only the surrounding card, leaving the rim and its shadow intact.
    rows, cols = np.indices(patch.shape[:2])
    edge = np.minimum.reduce([rows, bottom-y-1-rows, cols, right-x-1-cols])
    blend = np.clip(edge / (3 if right-x < 70 else 5), 0, 1)[:, :, None]
    surround = edge < 4
    shift = np.median(original[surround] - patch[surround], axis=0)
    patch += shift * np.clip((16-edge)/10, 0, 1)[:, :, None]
    if mode == 'partial':
        # Use the original amber face and the original check stroke's highlights for the dash.
        h, w = patch.shape[:2]
        x1, x2, y1, y2 = round(w*.175), round(w*.81), round(h*.19), round(h*.81)
        rows_color = np.median(patch[y1:y2, x1-2:x1+1], axis=1)
        patch[y1:y2, x1:x2] = rows_color[:, None]
        start, end, mid = round(w*.29), round(w*.72), round(h*.49)
        for row, color in enumerate([[255, 241, 185], [255, 236, 162], [255, 224, 140], [223, 127, 25]]):
            patch[mid+row, start:end] = color
    add(name, Image.fromarray(np.uint8(np.clip(original*(1-blend)+patch*blend, 0, 255))), (x, y))


manual_paper = MANUAL.convert('RGBA')
settings_paper = SETTINGS.convert('RGBA')
for area, fade in [((42, 526, 1058, 921), 8), ((48, 936, 270, 1001), 7),
                   ((420, 1105, 482, 1174), 4), ((654, 1105, 815, 1178), 4)]:
    clean_paper(manual_paper, area, fade)

cut('manual-status', MANUAL, manual_paper, (43, 45, 1059, 169))
pill_bounds = (318, 71, 504, 142)
pill_off = np.array(MANUAL.crop(pill_bounds))
erase_caption(pill_off, (36, 10, 156, 58))
grey_track(pill_off)
add('manual-status-off', Image.fromarray(pill_off), pill_bounds[:2])

cut('auto-status', SETTINGS, settings_paper, (46, 58, 1135, 216))
switch_bounds = (807, 77, 1111, 199)
switch_on = SETTINGS.crop(switch_bounds)
switch_off = np.array(switch_on.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
erase_caption(switch_off, (160, 27, 230, 89))
grey_track(switch_off)
original = np.array(switch_on, dtype=float)
rows, cols = np.indices(original.shape[:2])
edge = np.minimum.reduce([rows, original.shape[0]-1-rows, cols, original.shape[1]-1-cols])
blend = np.clip(edge / 6, 0, 1)[:, :, None]
add('auto-switch-off', Image.fromarray(np.uint8(original*(1-blend) + switch_off*blend)), switch_bounds[:2])

cut('manual-tier-heading', MANUAL, manual_paper, (79, 197, 1023, 270))
cut('auto-tier-heading', SETTINGS, settings_paper, (73, 403, 1109, 480))
cut('protection', SETTINGS, settings_paper, (48, 238, 1134, 374))
cut('reward-heading', MANUAL, manual_paper, (89, 1009, 1013, 1071))
cut('clear', MANUAL, manual_paper, (877, 930, 1057, 1014))
cut('recycle-button', MANUAL, manual_paper, (245, 1207, 857, 1344))
cut('save-button', SETTINGS, settings_paper, (254, 1110, 929, 1274))
cut('recycle-diamond', MANUAL, manual_paper, (311, 1093, 413, 1190))
cut('recycle-gold', MANUAL, manual_paper, (545, 1093, 649, 1190))

checked = SETTINGS.crop((448, 553, 540, 643))
empty = SETTINGS.crop((448, 744, 540, 834))
manual_columns = [(43, 376), (384, 718), (726, 1060)]
manual_rows = [(291, 394), (401, 507)]
manual_check_x = [292, 632, 974]
manual_check_y = [312, 422]
settings_columns = [(42, 581), (599, 1140)]
settings_rows = [(509, 687), (700, 878), (891, 1069)]
settings_check_x = [448, 1011]
settings_check_y = [553, 744, 934]
for i in range(6):
    mx, mr = manual_columns[i % 3]
    my, mb = manual_rows[i // 3]
    cut(f'manual-tier-{i}', MANUAL, manual_paper, (mx, my, mr, mb))
    cx, cy = manual_check_x[i % 3], manual_check_y[i // 3]
    for state in ('checked', 'partial'):
        checkbox(f'manual-{state}-{i}', MANUAL, (cx, cy, cx+60, cy+61), checked, state)
    sx, sr = settings_columns[i % 2]
    sy, sb = settings_rows[i // 2]
    cut(f'auto-tier-{i}', SETTINGS, settings_paper, (sx, sy, sr, sb))
    cx, cy = settings_check_x[i % 2], settings_check_y[i // 2]
    alternate = 'empty' if i < 2 else 'checked'
    checkbox(f'auto-{alternate}-{i}', SETTINGS, (cx, cy, cx+92, cy+90), empty if i < 2 else checked, alternate)

add('selection', Image.open(SOURCE.parent / 'recycle-reference-body-20261201/selected-cell.png'))

width = 2048
atlas = Image.new('RGBA', (width, width))
x = y = 2
row_height = 0
frames = {}
for name, (piece, origin) in sorted(PIECES.items(), key=lambda pair: -pair[1][0].height):
    w, h = piece.size
    if x+w+2 > width:
        x, y, row_height = 2, y+row_height+4, 0
    # Extrude the sampled edge into the atlas gutters for linear filtering.
    padded = np.pad(np.array(piece), ((2, 2), (2, 2), (0, 0)), mode='edge')
    atlas.paste(Image.fromarray(padded), (x-2, y-2))
    frames[name] = [x, y, w, h, *origin]
    x += w+4
    row_height = max(row_height, h)
assert y+row_height+2 <= width
atlas = atlas.crop((0, 0, width, y+row_height+2))


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


receipts = []
old_source = SOURCE.parent / 'recycle-reference-body-20261201'
for filename, image, directory in (
    ('recycle-body-paper.png', manual_paper, 'art'),
    ('recycle-settings-paper.png', settings_paper, 'art'),
    ('recycle-body-controls.png', atlas, 'art'),
    ('recycle-body-frames.json', None, 'data'),
):
    master = SOURCE / filename
    runtime = RESOURCES / directory / filename
    if image:
        image.save(master, optimize=True)
    else:
        dump(master, frames)
    shutil.copyfile(master, runtime)
    meta_name = filename + '.meta'
    is_settings = filename == 'recycle-settings-paper.png'
    template = old_source / ('recycle-body-paper.png.meta' if is_settings else meta_name)
    data = json.loads(template.read_text(encoding='utf-8'))
    if is_settings:
        unique = str(uuid.uuid5(uuid.NAMESPACE_URL, SOURCE.name + '/' + filename))
        data = json.loads(json.dumps(data).replace(data['uuid'], unique).replace('recycle-body-paper', 'recycle-settings-paper'))
    if image:
        w, h = image.size
        user = data['subMetas']['f9941']['userData']
        user.update(width=w, height=h, rawWidth=w, rawHeight=h)
        x, y = w/2, h/2
        user['vertices'].update(rawPosition=[-x, -y, 0, x, -y, 0, -x, y, 0, x, y, 0],
                                uv=[0, h, w, h, 0, 0, w, 0], minPos=[-x, -y, 0], maxPos=[x, y, 0])
    dump(SOURCE / meta_name, data)
    shutil.copyfile(SOURCE / meta_name, runtime.with_name(meta_name))
    for source, target in ((master, runtime), (SOURCE / meta_name, runtime.with_name(meta_name))):
        receipts.append({'master': source.relative_to(PROJECT).as_posix(), 'runtime': target.relative_to(PROJECT).as_posix(), 'sha256': sha(source)})

dump(SOURCE / 'source.json', {
    'revision': SOURCE.name,
    'references': {name: sha(SOURCE / name) for name in ('manual-reference.png', 'settings-reference.png')},
    'artSource': 'User-supplied panel artwork and the existing game selection overlay',
    'receipts': receipts,
})

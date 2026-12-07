"""Adapt the approved reference controls to sit directly on the shared navigation paper."""

import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
PREVIOUS = SOURCE.parent / 'recycle-reference-panels-20261201'
ATLAS_NAME = 'recycle-body-controls.png'
FRAMES_NAME = 'recycle-body-frames.json'
old_atlas = Image.open(PREVIOUS / ATLAS_NAME).convert('RGBA')
old_frames = json.loads((PREVIOUS / FRAMES_NAME).read_text(encoding='utf-8'))


def rounded_matte(piece, bounds, radius):
    factor = 4
    matte = Image.new('L', (piece.width*factor, piece.height*factor))
    x, y, right, bottom = bounds
    ImageDraw.Draw(matte).rounded_rectangle((x*factor, y*factor, right*factor-1, bottom*factor-1),
                                           radius*factor, fill=255)
    piece.putalpha(matte.resize(piece.size, Image.Resampling.LANCZOS))
    return piece


def heading_matte(piece):
    """Separate the text and gold divider ink from the original pale paper."""
    rgb = np.array(piece, dtype=np.float32)[:, :, :3]
    t = np.linspace(0, 1, piece.height, dtype=np.float32)[:, None, None]
    top = np.median(rgb[:4], axis=0)
    bottom = np.median(rgb[-4:], axis=0)
    # The manual clear-button shadow touches the top edge of the reward crop.
    drift = np.median(top-bottom, axis=0)
    paper = bottom + drift*(1-t)
    alpha = np.clip((np.max(paper-rgb, axis=2)-8)/20, 0, 1)
    # Only the title uses the full height. The rules and diamonds occupy the central band.
    title_left, title_right = (358, 589) if piece.width == 944 else (355, 572)
    trim = (piece.height-33)//2
    alpha[:trim, :title_left] = alpha[:trim, title_right:] = 0
    alpha[-trim:, :title_left] = alpha[-trim:, title_right:] = 0
    aa = alpha[:, :, None]
    unblended = np.clip((rgb-paper*(1-aa))/np.maximum(aa, .001), 0, 255)
    return Image.fromarray(np.uint8(np.rint(np.dstack((unblended, alpha*255)))))


def treatment(key, piece):
    w, h = piece.size
    if key.startswith('manual-tier-') and key[-1].isdigit():
        return rounded_matte(piece, (2, 2, w-2, h-2), 23)
    rounded = {
        'manual-status': ((2, 2, w-2, h-3), 28),
        'auto-status': ((3, 3, w-3, h-4), 36),
        'protection': ((3, 2, w-3, h-2), 37),
        'clear': ((5, 5, w-4, h-3), 36),
        'recycle-button': ((5, 5, w-5, h-3), 27),
        'save-button': ((5, 4, w-5, h-3), 29),
        'recycle-diamond': ((3, 3, w-3, h-3), 15),
        'recycle-gold': ((3, 3, w-3, h-3), 15),
    }
    if key in rounded:
        return rounded_matte(piece, *rounded[key])
    if key.endswith('-heading'):
        return heading_matte(piece)
    return piece


width, limit = 1536, 1536
atlas = Image.new('RGBA', (width, limit))
frames = {}
x = y = 2
row_height = 0
for key, (left, top, w, h, *placement) in old_frames.items():
    if key.startswith(('auto-tier-', 'auto-empty-', 'auto-checked-')):
        continue
    piece = treatment(key, old_atlas.crop((left, top, left+w, top+h)))
    if x+w+2 > width:
        x, y, row_height = 2, y+row_height+4, 0
    assert y+h+2 <= limit, key
    padded = np.pad(np.array(piece), ((2, 2), (2, 2), (0, 0)), mode='edge')
    atlas.paste(Image.fromarray(padded), (x-2, y-2))
    frames[key] = [x, y, w, h, *placement]
    x += w+4
    row_height = max(row_height, h)
atlas = atlas.crop((0, 0, width, y+row_height+2))


def write(path, data):
    path.write_bytes((json.dumps(data, indent=2, ensure_ascii=False)+'\n').encode('utf-8'))


atlas.save(SOURCE / ATLAS_NAME, optimize=True)
write(SOURCE / FRAMES_NAME, frames)
meta_name = ATLAS_NAME + '.meta'
meta = json.loads((PREVIOUS / meta_name).read_text(encoding='utf-8'))
geometry = meta['subMetas']['f9941']['userData']
w, h = atlas.size
x, y = w/2, h/2
geometry.update(width=w, height=h, rawWidth=w, rawHeight=h)
geometry['vertices'].update(rawPosition=[-x, -y, 0, x, -y, 0, -x, y, 0, x, y, 0],
                            uv=[0, h, w, h, 0, 0, w, 0], minPos=[-x, -y, 0], maxPos=[x, y, 0])
write(SOURCE / meta_name, meta)
shutil.copyfile(PREVIOUS / (FRAMES_NAME+'.meta'), SOURCE / (FRAMES_NAME+'.meta'))

previous = json.loads((PREVIOUS / 'source.json').read_text(encoding='utf-8'))
receipts = []
for entry in previous['receipts']:
    runtime = PROJECT / entry['runtime']
    master = SOURCE / runtime.name
    if master.exists():
        shutil.copyfile(master, runtime)
        entry = {**entry, 'master':master.relative_to(PROJECT).as_posix(),
                 'sha256':hashlib.sha256(master.read_bytes()).hexdigest()}
    receipts.append(entry)
write(SOURCE / 'source.json', {'revision':SOURCE.name, 'artSource':'Approved reference control crops and shared navigation paper',
                              'previousSource':(PREVIOUS / 'source.json').relative_to(PROJECT).as_posix(), 'receipts':receipts})

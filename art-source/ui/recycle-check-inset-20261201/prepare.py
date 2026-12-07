"""Split the existing recycle selection graphic into its cyan rim and gold badge."""

import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
PREVIOUS = SOURCE.parent / 'recycle-common-popup-20261201'
ATLAS = 'recycle-body-controls.png'
FRAMES = 'recycle-body-frames.json'


def write_json(path, data):
    path.write_bytes((json.dumps(data, indent=2, ensure_ascii=False)+'\n').encode('utf-8'))


def paste_region(atlas, piece, x, y):
    # Extend the edge in the existing atlas gutters for linear filtering.
    padded = np.pad(np.asarray(piece), ((2, 2), (2, 2), (0, 0)), mode='edge')
    atlas.paste(Image.fromarray(padded), (x-2, y-2))


def smoothstep(values):
    amount = np.clip(values, 0, 1)
    return amount*amount*(3-2*amount)


atlas = Image.open(PREVIOUS / ATLAS).convert('RGBA')
frames = json.loads((PREVIOUS / FRAMES).read_bytes())
x, y, width, height, *_ = frames['selection']
selection = np.asarray(atlas.crop((x, y, x+width, y+height)), dtype=np.float32)
assert (width, height) == (145, 145)

# Recover the covered corner from the opposite side of the same cyan rim.
mirrored = np.zeros_like(selection)
mirrored[:, :144] = selection[:, :144][:, ::-1]
rows, cols = np.indices((height, width))
transition = (smoothstep((cols-80)/6)*smoothstep((rows-80)/6))[:, :, None]
original_alpha = selection[:, :, 3:] / 255
mirrored_alpha = mirrored[:, :, 3:] / 255
alpha = original_alpha*(1-transition) + mirrored_alpha*transition
rgb = selection[:, :, :3]*original_alpha*(1-transition) + mirrored[:, :, :3]*mirrored_alpha*transition
recovered = np.concatenate((rgb/np.maximum(alpha, .001), alpha*255), axis=2)
rim = np.where(transition == 0, selection, recovered)

# Preserve the orange outline and cream glints. Remove blue pixels mixed in at the old edge.
badge = selection[86:142, 86:142].copy()
badge_r, _, badge_b, _ = np.moveaxis(badge, -1, 0)
radius = np.hypot(cols[86:142, 86:142]-113.5, rows[86:142, 86:142]-113.5)
edge = smoothstep((badge_r-badge_b-12)/37)
badge[:, :, 3] *= np.where(radius < 24.5, 1, edge)
badge[:, :, 3] *= 1-smoothstep((radius-27.5)/1.25)
badge_image = Image.fromarray(np.uint8(np.rint(badge)))

paste_region(atlas, Image.fromarray(np.uint8(np.rint(rim))), x, y)
badge_x = x+width+4
badge_slot = atlas.crop((badge_x-2, y-2, badge_x+badge_image.width+2, y+badge_image.height+2))
assert badge_slot.getchannel('A').getbbox() is None
paste_region(atlas, badge_image, badge_x, y)
frames['selection-check'] = [badge_x, y, badge_image.width, badge_image.height, 0, 0]

atlas.save(SOURCE / ATLAS, optimize=True)
write_json(SOURCE / FRAMES, frames)
previous = json.loads((PREVIOUS / 'source.json').read_bytes())
receipts = []
for entry in previous['receipts']:
    runtime = PROJECT / entry['runtime']
    master = SOURCE / runtime.name
    if runtime.name in (ATLAS, FRAMES):
        data = master.read_bytes()
        runtime.write_bytes(data)
        entry = {**entry, 'master':master.relative_to(PROJECT).as_posix(), 'sha256':hashlib.sha256(data).hexdigest()}
    receipts.append(entry)
write_json(SOURCE / 'source.json', {'revision':SOURCE.name, 'artSource':'Existing recycle selection graphic',
                                   'previousSource':(PREVIOUS / 'source.json').relative_to(PROJECT).as_posix(),
                                   'receipts':receipts})

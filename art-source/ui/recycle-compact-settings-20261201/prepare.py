"""Use the manual status row as the settings face and extract both states of the switch."""

import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
PREVIOUS = SOURCE.parent / 'recycle-check-inset-20261201'
ATLAS = 'recycle-body-controls.png'
FRAMES = 'recycle-body-frames.json'


def write_json(path, data):
    path.write_bytes((json.dumps(data, indent=2, ensure_ascii=False)+'\n').encode('utf-8'))


def extract(atlas, frame):
    x, y, width, height, *_ = frame
    return atlas.crop((x, y, x+width, y+height))


def paste(atlas, image, x, y):
    pixels = np.pad(np.asarray(image), ((2, 2), (2, 2), (0, 0)), mode='edge')
    atlas.paste(Image.fromarray(pixels), (x-2, y-2))


def remove_labels(piece):
    pixels = np.array(piece, dtype=np.float32)
    for left, top, right, bottom in [(270, 18, 470, 110), (827, 20, 996, 108)]:
        left_color = np.median(pixels[top:bottom, left-7:left, :3], axis=1)[:, None]
        right_color = np.median(pixels[top:bottom, right:right+7, :3], axis=1)[:, None]
        fraction = np.linspace(0, 1, right-left)[None, :, None]
        surface = left_color*(1-fraction)+right_color*fraction
        rows, cols = np.indices((bottom-top, right-left))
        distance = np.minimum.reduce([rows, bottom-top-1-rows, cols, right-left-1-cols])
        alpha = np.clip(distance/8, 0, 1)[:, :, None]
        area = pixels[top:bottom, left:right, :3]
        area[:] = area*(1-alpha)+surface*alpha
    return Image.fromarray(np.uint8(np.rint(pixels)))


def switch_matte(image, enabled):
    factor = 4
    matte = Image.new('L', (image.width*factor, image.height*factor))
    draw = ImageDraw.Draw(matte)
    track = (6, 7, 296, 115) if enabled else (7, 7, 298, 115)
    knob = (187, 5, 296, 118) if enabled else (7, 5, 117, 118)
    draw.rounded_rectangle(tuple(v*factor for v in track), radius=52*factor, fill=255)
    draw.ellipse(tuple(v*factor for v in knob), fill=255)
    image.putalpha(matte.resize(image.size, Image.Resampling.LANCZOS))
    return image


atlas = Image.open(PREVIOUS / ATLAS).convert('RGBA')
frames = json.loads((PREVIOUS / FRAMES).read_bytes())
manual = extract(atlas, frames['manual-status'])
auto = extract(atlas, frames['auto-status'])
off = extract(atlas, frames['auto-switch-off'])
ax, ay, aw, ah, page_x, page_y = frames['auto-status']
ox, oy, ow, oh, off_left, off_top = frames['auto-switch-off']
left, top = off_left-page_x, off_top-page_y
on = auto.crop((left, top, left+ow, top+oh))

atlas.paste((0, 0, 0, 0), (ax-2, ay-2, ax+aw+2, ay+ah+2))
paste(atlas, remove_labels(manual), ax, ay)
frames['auto-status'] = [ax, ay, *frames['manual-status'][2:]]
paste(atlas, switch_matte(off, False), ox, oy)
frames['auto-switch-off'] = [ox, oy, ow, oh, 0, 0]
px, py, pw, *_ = frames['protection']
nx, ny = px+pw+4, py
assert nx+ow+2 <= atlas.width
assert atlas.crop((nx-2, ny-2, nx+ow+2, ny+oh+2)).getchannel('A').getbbox() is None
paste(atlas, switch_matte(on, True), nx, ny)
frames['auto-switch-on'] = [nx, ny, ow, oh, 0, 0]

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
write_json(SOURCE / 'source.json', {'revision':SOURCE.name, 'artSource':'Existing manual status row and settings switch',
                                   'previousSource':(PREVIOUS / 'source.json').relative_to(PROJECT).as_posix(),
                                   'receipts':receipts})

"""Export the approved ImageGen button art to the game's existing sprite geometry."""

import hashlib
import json
from pathlib import Path
import uuid

from PIL import Image, ImageOps


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
REVISION = SOURCE.name
ART = PROJECT / 'assets/resources/art'
RUNTIME = ART / REVISION
ORIGINAL = ART / 'equipment-detail-faithful'
LANCZOS = Image.Resampling.LANCZOS
REGIONS = {
    'primary': (103, 223, 745, 443),
    'secondary': (115, 585, 748, 794),
    'danger': (790, 223, 1433, 443),
    'close': (943, 522, 1261, 846),
}


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def sprite_id(name):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f'legend-project/{REVISION}/{name}'))


def crop_button(sheet, region):
    cropped = sheet.crop(region)
    cropped.putalpha(cropped.getchannel('A').point(lambda value: min(255, max(0, (value - 8) * 255 / 237))))
    return cropped


def fitted_face(image, width, height, cap):
    # Keep the two shoulders at the original corner scale. Stretch only the flat middle.
    native_width = round(image.width * height / image.height)
    resized = image.resize((native_width, height), LANCZOS)
    face = Image.new('RGBA', (width, height))
    face.paste(resized.crop((0, 0, cap, height)), (0, 0))
    face.paste(resized.crop((cap, 0, native_width - cap, height)).resize((width - cap * 2, height), LANCZOS), (cap, 0))
    face.paste(resized.crop((native_width - cap, 0, native_width, height)), (width - cap, 0))
    return face


def export_sprite(name, image, inset):
    width, height = image.size
    png = RUNTIME / (name + '.png')
    image.save(png, optimize=True)
    sample = ORIGINAL / 'action-matte-primary.png.meta'
    meta = json.loads(sample.read_text(encoding='utf-8'))
    meta = json.loads(json.dumps(meta).replace(meta['uuid'], sprite_id(name)).replace('action-matte-primary', name))
    frame = meta['subMetas']['f9941']['userData']
    left, right, top, bottom = -width / 2, width / 2, height / 2, -height / 2
    frame.update(width=width, height=height, rawWidth=width, rawHeight=height,
                 borderLeft=inset, borderRight=inset)
    frame['vertices'].update(rawPosition=[left, bottom, 0, right, bottom, 0, left, top, 0, right, top, 0],
                             uv=[0, height, width, height, 0, 0, width, 0], minPos=[left, bottom, 0], maxPos=[right, top, 0])
    write_json(png.with_suffix('.png.meta'), meta)


def run():
    RUNTIME.mkdir(exist_ok=True)
    directory_meta = json.loads(ORIGINAL.with_suffix('.meta').read_text(encoding='utf-8'))
    directory_meta['uuid'] = sprite_id('directory')
    write_json(RUNTIME.with_suffix('.meta'), directory_meta)
    sheet = Image.open(SOURCE / 'blank-art.png')
    buttons = {name: crop_button(sheet, region) for name, region in REGIONS.items()}
    for name in ('primary', 'secondary', 'danger'):
        export_sprite(name, fitted_face(buttons[name], 52, 64, 15), 15)
    primary = fitted_face(buttons['primary'], 52, 64, 15)
    disabled = ImageOps.colorize(primary.convert('L'), '#363637', '#c6c6c8')
    disabled.putalpha(primary.getchannel('A'))
    export_sprite('disabled', disabled, 15)
    export_sprite('close', buttons['close'].resize((108, 108), LANCZOS), 0)
    socket = Image.open(ART / 'navigation-copper-strip.png').crop((260, 0, 486, 200)).convert('RGBA')
    socket.alpha_composite(buttons['close'].resize((130, 133), LANCZOS), (48, 9))
    export_sprite('navigation-close', socket, 0)

    receipt = Image.new('RGBA', (108, 108))
    receipt.paste(buttons['close'].resize((105, 105), LANCZOS), (2, 2))
    receipt_path = PROJECT / 'web/loading/action-close.webp'
    receipt.save(receipt_path, lossless=True)

    products = [*sorted(RUNTIME.glob('*.png')), receipt_path]
    receipts = []
    for path in products:
        master = SOURCE / path.name
        master.write_bytes(path.read_bytes())
        receipts.append({'runtime': path.relative_to(PROJECT).as_posix(),
                         'master': master.relative_to(PROJECT).as_posix(), 'sha256': sha(path)})
    write_json(SOURCE / 'source.json', {
        'revision': REVISION, 'method': 'Built-in ImageGen edit and deterministic sprite export',
        'approved': {'file': 'approved.png', 'sha256': sha(SOURCE / 'approved.png')},
        'productionSource': {'file': 'blank-art.png', 'sha256': sha(SOURCE / 'blank-art.png')},
        'receipts': receipts,
    })


if __name__ == '__main__':
    run()

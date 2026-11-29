"""Pack the authored rightward wave into the existing six-cell Cocos texture."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps


SOURCE = Path(__file__).resolve().parent
CELL = 724
REGISTRATION = json.loads((SOURCE.parent / 'cisha-hitline-20261101' / 'wave-center-registration.json').read_text())


def bright_front(frame):
    pixels = np.asarray(frame, dtype=np.float64)
    luminance = pixels[:, :, :3] @ [0.2126, 0.7152, 0.0722]
    alpha = pixels[:, :, 3] / 255
    y, x = np.where((alpha > 0.5) & (luminance > 170))
    front = x >= x.min() + 0.8 * (x.max() - x.min())
    y, x = y[front], x[front]
    weights = (alpha[y, x] * luminance[y, x]) ** 2
    return np.array([np.average(x, weights=weights), np.average(y, weights=weights)])


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


if __name__ == '__main__':
    original = Image.open(SOURCE / 'generated.png').convert('RGBA')
    assert original.size == (CELL * 3, CELL)
    atlas = Image.new('RGBA', (CELL * 3, CELL * 2))
    rows = []
    for index, width in enumerate([445, 545, 550]):
        tile = original.crop((index * CELL, 0, (index + 1) * CELL, CELL))
        # The generator's broad low-opacity haze is separate from the painted blade.
        # Remap the native matte smoothly so the blade keeps its antialiased perimeter.
        tile.putalpha(tile.getchannel('A').point(lambda a: round(255 * max(0, a - 112) / 143)))
        tile = tile.crop(tile.getbbox())
        size = (width, round(tile.height * width / tile.width))
        tile = tile.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
        target = np.array(REGISTRATION['frames'][index]['core'])
        x, y = np.rint(target - bright_front(tile)).astype(int)
        assert x >= 1 and y >= 1 and x + tile.width < CELL and y + tile.height < CELL
        cell = Image.new('RGBA', (CELL, CELL))
        cell.paste(tile, (int(x), int(y)))
        measured = bright_front(cell)
        assert np.max(np.abs(measured - target)) <= 0.51
        atlas.paste(cell, (index * CELL, 0))
        atlas.paste(ImageOps.mirror(cell), (index * CELL, CELL))
        rows.append(dict(brightFront=measured.tolist(), target=target.tolist(), bounds=cell.getbbox()))

    atlas.save(SOURCE / 'atlas.png', optimize=True)
    receipt = dict(art_source='host_image', route='built-in image_gen', raw='generated.png',
                   rawSha256=sha(SOURCE / 'generated.png'), previousSha256=sha(SOURCE / 'before.png'),
                   runtime='assets/resources/art/cisha-extension.png',
                   master='art-source/skills/cisha-topheroes-20261123/atlas.png',
                   sha256=sha(SOURCE / 'atlas.png'), cellSize=CELL, frameMs=85, frames=rows)
    (SOURCE / 'source.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')

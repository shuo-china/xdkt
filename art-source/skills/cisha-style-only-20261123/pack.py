"""Transfer painted RGB onto the original Cisha frames without resampling their geometry."""
from pathlib import Path
import hashlib
import json

import numpy as np
from PIL import Image
from scipy import ndimage


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
BASE = HERE.parent / 'cisha-topheroes-20261123' / 'before.png'
PAINT = HERE / 'generated-right.png'
CELL = 724
LUMA = np.array([0.2126, 0.7152, 0.0722])


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bright_front(cell):
    alpha = cell[..., 3] / 255.
    luminance = cell[..., :3] @ LUMA
    y, x = np.where((alpha > .5) & (luminance > 170))
    cut = x.min() + .8 * (x.max() - x.min())
    front = x >= cut
    x, y = x[front], y[front]
    weights = (alpha[y, x] * luminance[y, x]) ** 2
    return cut, np.array([np.average(x, weights=weights), np.average(y, weights=weights)])


def match_luminance(rgb, target):
    """Keep the painted hue within gamut while reaching the original highlight value."""
    value = rgb @ LUMA
    darken = (target / np.maximum(value, 1e-8))[..., None]
    lighten = ((target - value) / np.maximum(255 - value, 1e-8))[..., None]
    return np.where((target < value)[..., None], rgb * darken, rgb + (255 - rgb) * lighten)


def transfer(old, paint):
    original = old[..., :3].astype(float)
    colors = paint[..., :3].astype(float)
    labels, _ = ndimage.label(old[..., 3] >= 64)
    largest = np.bincount(labels.ravel())[1:].argmax() + 1
    # Isolated sparks, filaments and haze keep their original treatment. Only the
    # continuous blade gets painted. Its original alpha remains the sole silhouette.
    body = ndimage.gaussian_filter((labels == largest).astype(float), 3)
    coverage = (body * paint[..., 3] / 255.)[..., None]
    brush = original + coverage * (colors - original)

    # The bright forward band defined by the existing hitline registration keeps
    # its light distribution. Ease into it from the fully painted inner blade.
    cut, old_core = bright_front(old)
    ramp = np.clip((np.arange(CELL) - cut + 48) / 48, 0, 1)
    factor = (ramp * ramp * (3 - 2 * ramp))[None, :, None]
    original_light = original @ LUMA
    painted = brush + factor * (match_luminance(brush, original_light) - brush)
    result = old.copy()
    result[..., :3] = np.rint(np.clip(painted, 0, 255)).astype(np.uint8)
    # Protect the exact threshold used by the existing bright-front measurement.
    crossed = ((result[..., :3] @ LUMA > 170) != (original_light > 170))
    restore = crossed & (ramp[None, :] == 1)
    result[restore] = old[restore]
    _, new_core = bright_front(result)
    assert np.linalg.norm(new_core - old_core) < .1, (old_core, new_core)
    return result, {'originalCore': old_core.tolist(), 'styledCore': new_core.tolist()}


if __name__ == '__main__':
    assert sha(BASE) == 'f3fc5c12bec9ba3acfc9c9cc631b38b601faed69b203ddf53c82a239e6e2ac91'
    original = np.array(Image.open(BASE).convert('RGBA'))
    material = np.array(Image.open(PAINT).convert('RGBA'))
    assert original.shape == (2*CELL, 3*CELL, 4) and material.shape == (CELL, 3*CELL, 4)
    atlas = original.copy()
    frames = []
    for i in range(3):
        columns = slice(i*CELL, (i+1)*CELL)
        right, measurement = transfer(original[:CELL, columns], material[:, columns])
        assert np.array_equal(original[:CELL, columns][:, ::-1], original[CELL:, columns])
        atlas[:CELL, columns], atlas[CELL:, columns] = right, right[:, ::-1]
        frames.append(measurement)
    assert np.array_equal(original[..., 3], atlas[..., 3])
    Image.fromarray(atlas).save(HERE / 'atlas.png', optimize=True)
    record = dict(art_source='host_image', route='built-in image_gen', master=(HERE / 'atlas.png').relative_to(PROJECT).as_posix(),
                  runtime='assets/resources/art/cisha-extension.png', sha256=sha(HERE / 'atlas.png'),
                  original=BASE.relative_to(PROJECT).as_posix(), originalSha256=sha(BASE), paintSha256=sha(PAINT),
                  alphaChangedPixels=0, atlasSize=[3*CELL, 2*CELL], frameMs=85, frames=frames)
    (HERE / 'source.json').write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')

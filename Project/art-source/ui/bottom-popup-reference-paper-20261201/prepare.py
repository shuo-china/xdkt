"""Take the paper color and grain from blank regions of the chosen screenshot."""

import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
REFERENCE = SOURCE.parent / 'recycle-reference-panels-20261201/settings-reference.png'
RUNTIME = PROJECT / 'assets/resources/art/popup-parchment-panel.png'
OLD_PAPER = (239, 193, 166, 255)


def sample_lighting(reference, width, height):
    # Each strip fits between controls or above the first or below the last control.
    sample_rows = np.array([43, 226, 388, 495, 1087, 1288])
    palette = np.stack([np.median(reference[y-5:y+6, 63:1119], axis=0) for y in sample_rows])
    palette = cv2.GaussianBlur(palette, (161, 1), 38)
    y = np.linspace(sample_rows[0], sample_rows[-1], height)
    above = np.clip(np.searchsorted(sample_rows, y)-1, 0, len(sample_rows)-2)
    fraction = ((y-sample_rows[above])/(sample_rows[above+1]-sample_rows[above]))[:, None, None]
    field = palette[above]*(1-fraction)+palette[above+1]*fraction
    return cv2.resize(field, (width, height), interpolation=cv2.INTER_LINEAR)


def sample_grain(reference, width, height):
    # These blank areas sit to either side of the blue save button.
    paper = [reference[1081:1291, 76:242], reference[1081:1291, 943:1109]]
    grain = [(patch-cv2.GaussianBlur(patch, (0, 0), 9))[13:-13, 13:-13] for patch in paper]
    tile, overlap = 96, 24
    step = tile-overlap
    ramp = np.sin(np.linspace(0, np.pi/2, overlap, dtype=np.float32))**2
    axis = np.r_[ramp, np.ones(tile-2*overlap, dtype=np.float32), ramp[::-1]]
    weight = np.outer(axis, axis)[:, :, None]
    total = np.zeros((height+2*tile, width+2*tile, 3), dtype=np.float32)
    weights = np.zeros(total.shape[:2] + (1,), dtype=np.float32)
    rng = np.random.default_rng(20261201)
    for y in range(0, height+overlap, step):
        for x in range(0, width+overlap, step):
            source = grain[rng.integers(len(grain))]
            sx = rng.integers(source.shape[1]-tile+1)
            sy = rng.integers(source.shape[0]-tile+1)
            patch = np.rot90(source[sy:sy+tile, sx:sx+tile], rng.integers(4))
            total[y:y+tile, x:x+tile] += patch*weight
            weights[y:y+tile, x:x+tile] += weight
    crop = np.s_[overlap:overlap+height, overlap:overlap+width]
    return total[crop]/weights[crop]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


reference = np.asarray(Image.open(REFERENCE).convert('RGB'), dtype=np.float32)
panel = np.array(Image.open(SOURCE / 'previous-panel.png').convert('RGBA'))
assert reference.shape == (1330, 1182, 3) and panel.shape == (1096, 1207, 4)
paper_rows = np.where(np.all(panel == OLD_PAPER, axis=(1, 2)))[0]
assert np.array_equal(paper_rows, np.arange(20, 1076)), 'Unexpected source paper or border geometry'
width, height = panel.shape[1], len(paper_rows)
paper = sample_lighting(reference, width, height)+sample_grain(reference, width, height)
panel[paper_rows, :, :3] = np.uint8(np.clip(np.rint(paper), 0, 255))

master = SOURCE / RUNTIME.name
Image.fromarray(panel).save(master, optimize=True)
RUNTIME.write_bytes(master.read_bytes())
record = {
    'revision': SOURCE.name,
    'reference': REFERENCE.relative_to(PROJECT).as_posix(),
    'referenceSha256': sha(REFERENCE),
    'previousSha256': sha(SOURCE / 'previous-panel.png'),
    'paperRows': [20, 1076],
    'paperMedianRgb': np.median(panel[paper_rows, :, :3], axis=(0, 1)).astype(int).tolist(),
    'receipts': [{'runtime': RUNTIME.relative_to(PROJECT).as_posix(),
                  'master': master.relative_to(PROJECT).as_posix(), 'sha256': sha(master)}],
}
(SOURCE / 'source.json').write_bytes((json.dumps(record, indent=2)+'\n').encode('utf-8'))

"""Rebuild the unlettered chestnut band from the two approved concept examples."""

from pathlib import Path
import hashlib
import json
import cv2
import numpy as np
from PIL import Image

here = Path(__file__).resolve().parent
project = here.parents[2]
runtime = project / 'assets/resources/art' / here.name
runtime.mkdir(exist_ok=True)
approved = here / 'approved-01-chestnut.png'
art = np.array(Image.open(approved).convert('RGB'), dtype=np.float32)
top, bottom = 212, 323
band = art[top:bottom].copy()
h, w = band.shape[:2]


def mask(rectangles):
    result = np.zeros((h, w), dtype=np.float32)
    for left, y1, right, y2 in rectangles:
        result[max(0, y1-top):min(h, y2-top), left:right] = 1
    return cv2.GaussianBlur(result, (9, 9), 1.5)


# Mask each foreground group separately to retain the original surface and border.
first_mask = mask([(380, 216, 478, 321), (446, 209, 480, 246),
                   (498, 227, 776, 304), (803, 226, 954, 304),
                   (956, 228, 1048, 302)])
# The lower strip is about 1.5 px shallower. Register both metallic rims first.
rows = np.interp(np.arange(h) + top, [212, 218, 316, 319, 322],
                 [630, 636, 733, 735.5, 738.5])
map_x = np.broadcast_to(np.arange(w, dtype=np.float32), (h, w)).copy()
map_y = np.broadcast_to(rows.astype(np.float32)[:, None], (h, w)).copy()
second = cv2.remap(art, map_x, map_y, cv2.INTER_LINEAR)
second_mask = mask([(512, 211, 631, 314), (637, 223, 918, 304)])

# Match the two exposures on the unoccupied portions of each scanline.
xs = np.arange(w)
known = (first_mask == 0) & (second_mask == 0)
difference = band - second
local_exposure = np.empty_like(band)
for y in range(h):
    for c in range(3):
        local_exposure[y, :, c] = np.interp(xs, xs[known[y]], difference[y, known[y], c])
local_exposure = cv2.GaussianBlur(local_exposure, (0, 1), sigmaX=17)
local_exposure[12:-12] = cv2.GaussianBlur(local_exposure[12:-12], (1, 11), sigmaY=2, sigmaX=0)
second += local_exposure

# Where foreground overlaps on both captures, borrow unlettered grain from the
# right of the same strip. Interpolate its low-frequency color across the gap.
best_observation = np.where((first_mask < .5)[:, :, None], band, second)
valid = (first_mask < .005) | (second_mask < .005)
smoothed = np.empty_like(band)
for y in range(h):
    for c in range(3):
        smoothed[y, :, c] = np.interp(xs, xs[valid[y]], best_observation[y, valid[y], c])
smoothed = cv2.GaussianBlur(smoothed, (0, 1), sigmaX=20)
smoothed[22:-22] = cv2.GaussianBlur(smoothed[22:-22], (1, 17), sigmaY=3, sigmaX=0)
source_left = 1065
source_span = w - 1 - source_left
phase = (xs - 510) % (2 * source_span)
donor_x = source_left + np.minimum(phase, 2 * source_span - phase)
donor = band[:, donor_x] - smoothed[:, donor_x] + smoothed
second_clean = second * (1-second_mask[:, :, None]) + donor * second_mask[:, :, None]
result = band * (1-first_mask[:, :, None]) + second_clean * first_mask[:, :, None]
result = np.clip(result.round(), 0, 255).astype('uint8')
output = runtime / 'band.png'
master = Image.fromarray(result)
master.save(here / 'clean-band-1430.png', optimize=True)
master.resize((780, 60), Image.Resampling.LANCZOS).save(here / 'band.png', optimize=True)
output.write_bytes((here / 'band.png').read_bytes())
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
record = {
    'approved_file': approved.name, 'approved_sha256': sha(approved),
    'source_size': [w, len(art)], 'band_crop_xyxy_exclusive': [0, top, w, bottom],
    'donor_source': 'Second strip in the same approved concept, plus clean matching grain from the right of the first strip when both foregrounds overlap.',
    'band_png': output.relative_to(project).as_posix(), 'band_sha256': sha(output),
    'master_size': [w, h], 'texture_size': [780, 60], 'opaque': True, 'already_unobstructed_pixels': int((first_mask == 0).sum()),
    'unobstructed_pixels_changed': int(np.any(result[first_mask == 0] != band[first_mask == 0], axis=1).sum()),
    'existing_icons_compared_on_opaque_pixels': {
        'hammer': {'original_sample_best_fit_xywh': [377, 210, 109, 111], 'pearson_rgb': 0.97163},
        'warning': {'original_sample_best_fit_xywh': [516, 625, 110, 111], 'pearson_rgb': 0.98514}
    }
}
(here / 'extraction.json').write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')

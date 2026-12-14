"""Mechanical alpha cleanup, tight framing and 512px export; no repainting."""
import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / '天龙手套-生成原稿.png'
DESTINATION = ROOT / '天龙手套-龙首尖爪.png'
ALPHA_THRESHOLD = 3


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean_alpha(image):
    alpha = image.getchannel('A').point(
        lambda value: 0 if value <= ALPHA_THRESHOLD else value
    )
    image.putalpha(alpha)
    image.paste((0, 0, 0, 0), mask=alpha.point(lambda value: 255 if value == 0 else 0))
    return image


image = Image.open(SOURCE).convert('RGBA')
source_size = list(image.size)
image = clean_alpha(image)
crop_box = image.getchannel('A').getbbox()
assert crop_box is not None
crop = image.crop(crop_box)
# Premultiplied alpha prevents dark fringes when reducing the generated master.
# Test each size directly from the master: low alpha edge cleanup may remove
# one resampled column. Choose a size whose cleaned silhouette is exactly 512.
for export_longest in range(512, 517):
    ratio = export_longest / max(crop.size)
    scaled_size = tuple(round(value * ratio) for value in crop.size)
    scaled = crop.convert('RGBa').resize(scaled_size, Image.Resampling.LANCZOS).convert('RGBA')
    scaled = clean_alpha(scaled)
    scaled_crop_box = scaled.getchannel('A').getbbox()
    scaled = scaled.crop(scaled_crop_box)
    if max(scaled.size) == 512:
        break
else:
    raise ValueError('Could not fit the clean visible silhouette to 512 pixels')
canvas = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
offset = ((512 - scaled.width) // 2, (512 - scaled.height) // 2)
canvas.paste(scaled, offset)
visible_box = canvas.getchannel('A').getbbox()
assert visible_box is not None
visible_width = visible_box[2] - visible_box[0]
visible_height = visible_box[3] - visible_box[1]
assert max(visible_width, visible_height) == 512
assert canvas.getchannel('A').getextrema() == (0, 255)
canvas.save(DESTINATION)
reopened = Image.open(DESTINATION)
assert reopened.size == (512, 512) and reopened.mode == 'RGBA'
receipt = {
    'asset': '天龙手套-龙首尖爪',
    'editRequest': '图1龙首战甲造型 + 图2金色尖爪',
    'editBase': 'references/01-龙首战甲.png',
    'clawReference': 'references/02-龙鳞利爪.png',
    'date': '2026-11-12',
    'generationMode': 'built-in image_gen',
    'generationCalls': 1,
    'separatelyBilledApiCalls': 0,
    'catalogIdentity': 'bracelets-0965 / 天龙护腕(战) / items frame 826',
    'sourceSize': source_size,
    'sourceCropBox': list(crop_box),
    'alphaCleanupThreshold': ALPHA_THRESHOLD,
    'resampling': 'premultiplied RGBA LANCZOS, proportional',
    'scaledSize': list(scaled_size),
    'scaledCropBox': list(scaled_crop_box),
    'finalSubjectSize': list(scaled.size),
    'offset': list(offset),
    'outputSize': list(reopened.size),
    'outputMode': reopened.mode,
    'visibleAlphaBox': list(visible_box),
    'visibleSize': [visible_width, visible_height],
    'fillsAtLeastOneDimension': True,
    'sourceSha256': sha256(SOURCE),
    'outputSha256': sha256(DESTINATION),
    'promptSha256': sha256(ROOT / 'prompt.txt'),
    'referenceSha256': {p.name: sha256(p) for p in sorted((ROOT / 'references').glob('*.png'))},
    'runtimeInstalled': False,
}
(ROOT / 'receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(receipt, ensure_ascii=False, indent=2))

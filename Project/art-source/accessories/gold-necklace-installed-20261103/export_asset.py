from pathlib import Path
from PIL import Image
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parent
SOURCE = Path('E:/game/传奇图鉴/06_共享与待确认素材/items/frames/000222.png')
GENERATED = Path('D:/Codex/Home/generated_images/01a1a1bb-0354-7b90-a8ce-a0ab8f9e29f9/exec-30e8040f-3fba-4a32-bf47-bf8553cf9ed6.png')
FINAL = ROOT / '金项链.png'

original = Image.open(SOURCE).convert('RGBA')
source_bbox = original.getchannel('A').getbbox()
target = tuple((source_bbox[i + 2] - source_bbox[i]) * 8 for i in (0, 1))
generated = Image.open(GENERATED).convert('RGBA')
generated_bbox = generated.getchannel('A').getbbox()
# Mechanical delivery sizing only. Artwork and transparency come from image_gen.
final = generated.crop(generated_bbox).convert('RGBa').resize(target, Image.Resampling.LANCZOS).convert('RGBA')
final.save(FINAL)
shutil.copy2(GENERATED, ROOT / 'generated-original.png')
shutil.copy2(SOURCE, ROOT / 'original-items-000222.png')
check = Image.open(FINAL).convert('RGBA')
assert check.size == (192, 168)
assert check.getchannel('A').getbbox() == (0, 0, 192, 168)
assert check.getchannel('A').getextrema() == (0, 255)
metadata = {
    'item': '金项链',
    'catalog_entry': 'E:/game/传奇图鉴.html',
    'catalog_record': 'E:/game/传奇图鉴/AI索引/图鉴项链.json',
    'catalog_id': 'necklaces-0027',
    'source': str(SOURCE),
    'source_image_type': 'items',
    'source_canvas': original.size,
    'source_alpha_bbox': source_bbox,
    'source_body_size': [24, 21],
    'scale': 8,
    'final_canvas': check.size,
    'final_alpha_bbox': check.getchannel('A').getbbox(),
    'references': [
        'E:/game/outputs/mir-accessory-prompt-20261030/references/王室戒指.png',
        'E:/game/outputs/mir-accessory-prompt-20261030/references/兽牙项链.png',
    ],
    'generation': 'built-in image_gen, transparent_background=true',
    'generated_canvas': generated.size,
    'generated_alpha_bbox': generated_bbox,
    'postprocessing': 'Trim generated alpha bounds; resize to exact requested body dimensions with premultiplied-alpha Lanczos; no padding.',
    'prompt': 'prompt.txt',
    'final': str(FINAL),
    'sha256': hashlib.sha256(FINAL.read_bytes()).hexdigest(),
}
(ROOT / 'source.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(metadata, ensure_ascii=False, indent=2))

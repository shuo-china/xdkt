from pathlib import Path
from PIL import Image
import hashlib
import json
import shutil

OUT = Path(__file__).resolve().parent
SOURCE = Path('E:/game/传奇图鉴/02_装备/名称参考图/绿色项链_items_240.png')
GENERATED = Path('D:/Codex/Home/generated_images/01a1a1ba-b361-7f00-b7ad-48feeb2e9358/exec-e363be90-0a1e-4f94-ace4-a756e1a318ee.png')
REFS = [Path('E:/game/outputs/mir-accessory-prompt-20261030/references') / n for n in ['王室戒指.png', '兽牙项链.png']]

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

source = Image.open(SOURCE).convert('RGBA')
source_bbox = source.getchannel('A').getbbox()
target = ((source_bbox[2] - source_bbox[0]) * 8, (source_bbox[3] - source_bbox[1]) * 8)
raw = Image.open(GENERATED).convert('RGBA')
raw_bbox = raw.getchannel('A').getbbox()
# The requested tight dimensions are set independently on both axes.
# Premultiplied alpha keeps transparent-edge colors clean during downsampling.
final = raw.crop(raw_bbox).convert('RGBa').resize(target, Image.Resampling.LANCZOS).convert('RGBA')
dest = OUT / '绿色项链.png'
final.save(dest)
assert final.size == (216, 224)
assert final.getchannel('A').getbbox() == (0, 0, 216, 224)
assert final.getchannel('A').getextrema() == (0, 255)
shutil.copy2(GENERATED, OUT / 'generated-original.png')
ref_dir = OUT / 'references'
ref_dir.mkdir(exist_ok=True)
for path in [SOURCE, *REFS]:
    shutil.copy2(path, ref_dir / path.name)
record = {
    'item': '绿色项链',
    'tool': 'built-in image_gen',
    'generation_calls': 1,
    'source': str(SOURCE),
    'source_sha256': sha(SOURCE),
    'source_canvas': source.size,
    'source_alpha_bbox_xyxy_exclusive': source_bbox,
    'source_subject_size': [27, 28],
    'scale': 8,
    'target_size': target,
    'style_references': [{'path': str(p), 'sha256': sha(p)} for p in REFS],
    'generated_source': str(GENERATED),
    'generated_size': raw.size,
    'generated_alpha_bbox': raw_bbox,
    'postprocessing': 'Crop to alpha>0 bounds, resize to exact requested width and height with premultiplied-alpha Lanczos; preserve transparency.',
    'final': str(dest),
    'final_alpha_bbox': final.getchannel('A').getbbox(),
    'final_sha256': sha(dest),
}
(OUT / 'source.json').write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'size': final.size, 'alpha_bbox': final.getchannel('A').getbbox(), 'sha256': sha(dest)}))

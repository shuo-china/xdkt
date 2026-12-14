from pathlib import Path
import hashlib
import json
import shutil
from PIL import Image

OUT = Path(__file__).resolve().parent
RAW = Path('D:/Codex/Home/generated_images/01a1ce15-167f-7663-9dc5-9f788c5a63e2/exec-80502450-bbf8-4f8d-85a1-492345bb6129.png')
CATALOG = Path('E:/game/传奇图鉴')

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def copy_once(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        assert sha(src) == sha(dst), f'Preserved file differs: {dst}'
    else:
        shutil.copy2(src, dst)

copy_once(RAW, OUT / 'generated-original.png')
references = [
    (CATALOG / '06_共享与待确认素材/items/frames/000766.png', '雷霆护腕-items-000766.png'),
    (Path('E:/game/outputs/mir-thunder-accessories-8x-20261030/sources/雷霆护腕-原图主体-8倍查看.png'), '雷霆护腕-原图8倍查看.png'),
    (Path('E:/game/outputs/mir-accessory-prompt-20261030/references/王室戒指.png'), '王室戒指.png'),
    (Path('E:/game/outputs/mir-accessory-prompt-20261030/references/兽牙项链.png'), '兽牙项链.png'),
]
receipts = []
for src, name in references:
    target = OUT / 'references' / name
    copy_once(src, target)
    receipts.append({'source': str(src), 'copy': str(target), 'sha256': sha(target)})

catalog = json.loads((CATALOG / 'AI索引/战士装备.json').read_text(encoding='utf-8-sig'))
entry = next(e for e in catalog['equipment'] if e['name'] == '雷霆护腕')
(OUT / 'catalog-source.json').write_text(json.dumps(entry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

im = Image.open(OUT / 'generated-original.png').convert('RGBA')
alpha = im.getchannel('A').point(lambda a: 0 if a <= 8 else a)
im.putalpha(alpha)
crop_box = alpha.getbbox()
assert crop_box
subject = im.crop(crop_box)
w, h = subject.size
scale = 512 / max(w, h)
target_size = (round(w * scale), round(h * scale))
# Premultiplied resampling preserves smooth dark outlines on transparent edges.
subject = subject.convert('RGBa').resize(target_size, Image.Resampling.LANCZOS).convert('RGBA')
subject.putalpha(subject.getchannel('A').point(lambda a: 0 if a <= 3 else a))
final = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
position = ((512 - subject.width) // 2, (512 - subject.height) // 2)
final.paste(subject, position)
final_path = OUT / '雷霆手套.png'
final.save(final_path)

check = Image.open(final_path)
bbox = check.getchannel('A').getbbox()
assert check.mode == 'RGBA' and check.size == (512, 512)
assert bbox and (bbox[2] - bbox[0] == 512 or bbox[3] - bbox[1] == 512), bbox
assert check.getchannel('A').getextrema() == (0, 255)
report = {
    'asset': '雷霆手套',
    'catalog_reference_name': '雷霆护腕',
    'catalog_id': entry['id'],
    'catalog_image_kind': 'items (backpack)',
    'catalog_icon_index': 766,
    'generation_mode': 'built-in image_gen',
    'generation_calls': 1,
    'separately_billed_api_calls': 0,
    'prompt': str(OUT / 'prompt.txt'),
    'references': receipts,
    'raw': {'path': str(OUT / 'generated-original.png'), 'sha256': sha(OUT / 'generated-original.png'), 'size': [1254, 1254]},
    'export': {'path': str(final_path), 'sha256': sha(final_path), 'size': list(check.size), 'mode': check.mode, 'alpha_bbox': list(bbox), 'subject_size': [bbox[2] - bbox[0], bbox[3] - bbox[1]], 'source_crop': list(crop_box), 'resample': 'premultiplied LANCZOS, uniform scale', 'alpha_cleanup': 'raw alpha <= 8 and exported alpha <= 3 set to 0'},
    'runtime_installed': False,
}
(OUT / 'receipt.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(report['export'], ensure_ascii=False, indent=2))

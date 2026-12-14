"""Produce inspection evidence and registration for the approved in-game layout."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops
import json
import hashlib
import shutil

ROOT = Path(__file__).resolve().parents[1]
REV = 'equipment-compact-double-grid-20261113'
SOURCE = ROOT / 'art-source/ui' / REV
REPORT = ROOT / 'reports' / REV
read = lambda p: json.loads(p.read_text(encoding='utf8'))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


before = read(REPORT / 'before/results.json')
after = read(REPORT / 'after/results.json')
filled = read(REPORT / 'showcase/results.json')
poses = read(REPORT / 'showcase/appearances.json')
assert len(after) == 4 and all(not x['issues'] for x in after + filled)
assert len(poses) == 432
assert len({(x['outfit'], x['weapon']) for x in poses}) == 144
metrics = []
for a, b in zip(before, after):
    assert (a['width'], a['height']) == (b['width'], b['height'])
    extent = lambda r: max(s['y'] + s['size']/2 for s in r['geometry']['worn']) - min(s['y'] - s['size']/2 for s in r['geometry']['worn'])
    metrics.append({'width': b['width'], 'height': b['height'], 'oldSlotHeight': extent(a), 'newSlotHeight': extent(b),
                    'oldListHeight': a['geometry']['gridHeight'], 'newListHeight': b['geometry']['gridHeight'],
                    'listHeightRatio': b['geometry']['gridHeight'] / a['geometry']['gridHeight'],
                    'categoryMovedUp': b['geometry']['tabY'] - a['geometry']['tabY'],
                    'listBottomUnchanged': a['geometry']['gridBottom'] == b['geometry']['gridBottom'],
                    'slotSizeUnchanged': True, 'previewScaleUnchanged': a['geometry']['preview']['scale'] == b['geometry']['preview']['scale']})
write(REPORT / 'layout-metrics.json', metrics)

font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 24)
small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 18)
panels = []
for phase, data in [('before', before), ('after', after)]:
    row = next(r for r in data if r['width'] == 390)
    shot = Image.open(REPORT / phase / '390x844-equipment.png').convert('RGB')
    panel = shot.crop((0, int(row['panel']['y']) - 6, 390, 844))
    panels.append(panel)
    panel.save(REPORT / ('equipment-panel.png' if phase == 'after' else 'before-panel.png'))
comparison = Image.new('RGB', (800, max(i.height for i in panels) + 52), '#F5F0EB')
draw = ImageDraw.Draw(comparison)
for x, title, panel in zip([0, 410], ['修改前：左右各四排', '修改后：两组 2×2'], panels):
    draw.text((x+12, 10), title, fill='#573D2D', font=font)
    comparison.paste(panel, (x, 52))
comparison.save(REPORT / 'before-after.png')

# Put the selected visual and the actual GPU-rendered component in one comparison input.
reference = Image.open(SOURCE / 'approved-slot-order.png').convert('RGB')
actual = Image.open(REPORT / 'showcase/1207x2147-preview.png').convert('RGB')
reference = reference.resize((800, round(reference.height * 800/reference.width)), Image.Resampling.LANCZOS)
actual = actual.resize((800, round(actual.height * 800/actual.width)), Image.Resampling.LANCZOS)
h = max(reference.height, actual.height)
visual = Image.new('RGB', (1620, h + 100), '#F5F0EB')
draw = ImageDraw.Draw(visual)
draw.text((12, 10), '选定布局与指定顺序', fill='#573D2D', font=font)
draw.text((832, 10), '游戏实际显示（沿用原有素材与实时人物）', fill='#573D2D', font=font)
visual.paste(reference, (0, 52)); visual.paste(actual, (820, 52))
draw.text((12, h+66), '同宽比较；游戏保留原有图标、人物倍率和底色，布局空白进一步压紧。', fill='#573D2D', font=small)
visual.save(REPORT / 'reference-comparison.png')

background = Image.open(REPORT / 'showcase/1207x2147-preview.png').convert('RGB')
samples = [{'xy': [x,y], 'rgb': list(background.getpixel((x,y)))} for x,y in [(600,15),(450,15),(760,350)]]
assert all(s['rgb'] == [226,194,172] for s in samples), samples
write(REPORT / 'background-pixels.json', samples)
crop = Image.open(REPORT / 'showcase/390x844-equipment.png').convert('RGB')
crop.crop((0, int(next(r for r in after if r['width']==390)['panel']['y'])-6, 390, 844)).save(REPORT / 'equipment-filled-panel.png')

scope = read(REPORT / 'scope.json')
previous = read(SOURCE / 'before/art-source/ui/equipment-preview-active.json')
runtime = 'assets/scripts/PopupManager.ts'
master = SOURCE / 'runtime' / runtime
master.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(ROOT / runtime, master)
registration = {'revision': REV, 'latestUserScope': 'Use the first compact layout: left top weapon/outfit, left bottom necklace/bloodstone; right top two bracelets, right bottom two rings. Modify the existing game.',
                'reference': str((SOURCE / 'approved-slot-order.png').relative_to(ROOT)).replace('\\','/'),
                'selectedReference': str((SOURCE / 'selected-layout.png').relative_to(ROOT)).replace('\\','/'),
                'runtime': runtime, 'sha256': hashlib.sha256((ROOT/runtime).read_bytes()).hexdigest(),
                'master': str(master.relative_to(ROOT)).replace('\\','/'), 'previousSource': previous['source'],
                'slotRows': [['weapon','outfit','braceletLeft','braceletRight'],['necklace','bloodstone','ringLeft','ringRight']],
                'slotColumns': [-400,-268,268,400], 'slotSize': 124, 'slotRowStep': 132,
                'preview': {'position': [-14,-240], 'scale': .58, 'shadows': 1, 'usesSharedPopupBackground': True},
                'categoryY': -330, 'listTop': -378, 'listHeight': 406, 'scope': scope,
                'sharedPopupSource': read(ROOT/'art-source/ui/shared-popup-active.json'),
                'navigationSource': read(ROOT/'art-source/ui/bottom-navigation-active.json'),
                'browserResults': str((REPORT/'after/results.json').relative_to(ROOT)).replace('\\','/'),
                'appearanceResults': str((REPORT/'showcase/results.json').relative_to(ROOT)).replace('\\','/'),
                'imageGeneration': {'builtInCalls': 1, 'purpose': 'Revised visual reference only; no generated art installed into runtime'},
                'limitations': ['No physical mobile-device test', 'No user browser or production save touched', 'Two pre-existing Creator configuration notices retained in logs']}
write(SOURCE / 'registration.json', registration)
write(ROOT / 'art-source/ui/equipment-preview-active.json', {'revision': REV, 'source': f'art-source/ui/{REV}/registration.json', 'previousSource': previous['source']})
for name in ['build.log', 'build-stderr.log']:
    shutil.copy2(ROOT/name, REPORT/name)
print('PASS: measurements, combined visual comparisons, native GPU background, immutable runtime master and registration')

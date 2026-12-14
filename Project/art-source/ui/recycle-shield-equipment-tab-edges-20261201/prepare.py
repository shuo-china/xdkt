"""Resize the protection shield and separate equipment tabs from their old paper."""

import hashlib
import json
import shutil
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
RESOURCES = PROJECT / 'assets/resources/art'
PREVIOUS = SOURCE.parent / 'recycle-tier-colors-20261201'
FRAMES = SOURCE.parent / 'recycle-compact-settings-20261201/recycle-body-frames.json'
RECYCLE_ATLAS = 'recycle-body-controls.png'
TAB_SOURCE = RESOURCES / 'equipment-tabs-selected-20261115.png'
TAB_ATLAS = 'equipment-tab-faces.png'


def json_write(path, value):
    path.write_bytes((json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode('utf-8'))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def extract_face(rgb, background, opaque_distance):
    """Recover the main shape and remove the original paper color from soft edges."""
    rgb = rgb.astype(np.float32)
    difference = np.max(np.abs(rgb-background), axis=2)
    strong = np.uint8(difference>22)
    contours, _ = cv2.findContours(strong, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    shape = np.zeros_like(strong)
    cv2.drawContours(shape, [max(contours, key=cv2.contourArea)], -1, 1, cv2.FILLED)
    kernel = np.ones((3, 3), np.uint8)
    inside = cv2.erode(shape, kernel, borderType=cv2.BORDER_REPLICATE).astype(bool)
    support = cv2.dilate(shape, kernel, borderType=cv2.BORDER_REPLICATE)
    coverage = np.where(inside, 1, np.clip((difference-8)/(opaque_distance-8), 0, 1)*support)[:, :, None]
    color = np.clip((rgb-background*(1-coverage))/np.maximum(coverage, .001), 0, 255)
    return Image.fromarray(np.uint8(np.rint(np.concatenate((color, coverage*255), axis=2))))


def inset_atlas(atlas, face, x, y):
    pixels = np.pad(np.asarray(face), ((2, 2), (2, 2), (0, 0)), mode='edge')
    atlas.paste(Image.fromarray(pixels), (x-2, y-2))


atlas = Image.open(PREVIOUS / RECYCLE_ATLAS).convert('RGBA')
coordinates = json.loads(FRAMES.read_bytes())
ax, ay, aw, ah, *_ = coordinates['protection']
notice = atlas.crop((ax, ay, ax+aw, ay+ah))
shield_rect = (42, 13, 151, 124)
area = np.array(notice.crop(shield_rect))
rgb = area[:, :, :3]
left = np.median(rgb[:, :5], axis=1)[:, None, :]
right = np.median(rgb[:, -5:], axis=1)[:, None, :]
x = np.linspace(0, 1, area.shape[1], dtype=np.float32)[None, :, None]
background = left*(1-x)+right*x
shield = extract_face(rgb, background, 95)
old_matte = shield.getchannel('A')
old_x, old_y, right_x, bottom_y = old_matte.getbbox()
source_width, source_height = right_x-old_x, bottom_y-old_y
shield = shield.crop(old_matte.getbbox()).resize((round(.88*source_width), round(.88*source_height)), Image.Resampling.LANCZOS)
replace = old_matte.point(lambda value: 255 if value else 0).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.9))
backdrop = area.copy()
backdrop[:, :, :3] = np.uint8(np.rint(background))
cleaned = Image.composite(Image.fromarray(backdrop), Image.fromarray(area), replace)
cleaned.alpha_composite(shield, (old_x+(source_width-shield.width)//2, old_y+(source_height-shield.height)//2))
notice.paste(cleaned, shield_rect[:2])
inset_atlas(atlas, notice, ax, ay)
atlas.save(SOURCE / RECYCLE_ATLAS, optimize=True)

tab_source = Image.open(TAB_SOURCE).convert('RGBA')
tabs = Image.new('RGBA', (160, 110))
for (x, y, w, h), top, opaque_distance in [((30,1217,148,51), 2, 116), ((187,1217,155,51), 57, 90)]:
    crop = np.asarray(tab_source.crop((x,y,x+w,y+h)))[:, :, :3]
    edge_samples = np.concatenate((crop[:5, :8], crop[:5, -8:], crop[-5:, :8], crop[-5:, -8:]), axis=0)
    paper = np.median(edge_samples, axis=(0,1)).astype(np.float32)
    inset_atlas(tabs, extract_face(crop, paper, opaque_distance), 2, top)
tabs.save(SOURCE / TAB_ATLAS, optimize=True)

template = json.loads(TAB_SOURCE.with_suffix('.png.meta').read_bytes())
asset_uuid = str(uuid.uuid5(uuid.NAMESPACE_URL, SOURCE.name+'/'+TAB_ATLAS))
meta = json.loads(json.dumps(template).replace(template['uuid'], asset_uuid).replace(TAB_SOURCE.stem, Path(TAB_ATLAS).stem))
meta['userData']['hasAlpha'] = True
meta['subMetas']['6c48a']['userData'].update(wrapModeS='clamp-to-edge', wrapModeT='clamp-to-edge')
json_write(SOURCE / (TAB_ATLAS+'.meta'), meta)

previous = json.loads((PREVIOUS / 'source.json').read_bytes())
receipts = [entry for entry in previous['receipts'] if Path(entry['runtime']).name != RECYCLE_ATLAS]
for name in (RECYCLE_ATLAS, TAB_ATLAS, TAB_ATLAS+'.meta'):
    master = SOURCE / name
    runtime = RESOURCES / name
    shutil.copyfile(master, runtime)
    receipts.append({'master':master.relative_to(PROJECT).as_posix(),
                     'runtime':runtime.relative_to(PROJECT).as_posix(), 'sha256':sha(master)})
json_write(SOURCE / 'source.json', {'revision':SOURCE.name, 'previousSource':(PREVIOUS/'source.json').relative_to(PROJECT).as_posix(),
                                   'tabSourceSha256':sha(TAB_SOURCE), 'shieldPixelsBefore':[source_width,source_height],
                                   'shieldPixelsAfter':list(shield.size), 'receipts':receipts})

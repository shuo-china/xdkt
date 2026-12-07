"""Tint the six recycle cards with the hues of the current game equipment frames."""

import colorsys
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
PREVIOUS = SOURCE.parent / 'recycle-compact-settings-20261201'
ATLAS = 'recycle-body-controls.png'
FRAMES = 'recycle-body-frames.json'
EQUIPMENT = SOURCE.parent / 'equipment-tianlong-brick-20261201/equipment-slot-art.png'
TIERS = ('入门', '成长', '进阶', '名器', '王者', '天龙')
FRAME_ORIGINS = ((2, 2), (202, 2), (402, 2), (2, 202), (202, 202), (402, 402))
LIGHTNESS = (.86, .87, .87, .87, .85, .855)
SATURATION = (.46, .52, .70, .65, .79, .52)


def write_json(path, data):
    path.write_bytes((json.dumps(data, ensure_ascii=False, indent=2)+'\n').encode('utf-8'))


def extract(image, frame):
    x, y, w, h, *_ = frame
    return image.crop((x, y, x+w, y+h))


def store(image, patch, frame):
    x, y, *_ = frame
    padded = np.pad(np.asarray(patch), ((2, 2), (2, 2), (0, 0)), mode='edge')
    image.paste(Image.fromarray(padded), (x-2, y-2))


def round_mask(size, rect, radius):
    ratio = 4
    mask = Image.new('L', (size[0]*ratio, size[1]*ratio))
    ImageDraw.Draw(mask).rounded_rectangle(tuple(i*ratio for i in rect), radius*ratio, fill=255)
    return np.asarray(mask.resize(size, Image.Resampling.LANCZOS), dtype=np.float32) / 255


def card_tint(face, box, color):
    rgba = np.asarray(face).copy()
    rgb = rgba[:, :, :3].astype(np.float32)
    height, width = rgb.shape[:2]
    y, x = np.mgrid[-1:1:complex(height), -1:1:complex(width)]
    rows, cols = np.indices((height, width))
    features = np.stack((np.ones_like(x), x, y, x*y, x*x, y*y), axis=-1)
    paper_columns = ((cols>=14)&(cols<=25)) | ((cols>=99)&(cols<=108)) | ((cols>=209)&(cols<=241)) | ((cols>=310)&(cols<=318))
    samples = paper_columns&(rows>=12)&(rows<=height-13)&(rgb[:, :, 0]>=241)
    fit = np.linalg.lstsq(features[samples], rgb[samples], rcond=None)[0]
    paper = features @ fit
    detail = np.max(np.abs(rgb-paper), axis=2)

    # The original gem has sharp dark edges. Fill its silhouette to preserve its highlights.
    gem = np.uint8((cols>=25)&(cols<=104)&(rows>=12)&(rows<=height-10)&(detail>17))
    contours, _ = cv2.findContours(gem, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    gem[:] = 0
    cv2.drawContours(gem, [max(contours, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    gem = cv2.GaussianBlur(cv2.dilate(gem, np.ones((3, 3), np.uint8)), (3, 3), .6)/255
    ink = np.clip((detail-6)/14, 0, 1)*((cols>=106)&(cols<=207)&(rows>=14)&(rows<=height-13))
    bx, by, bw, bh = box
    checkbox = round_mask(face.size, (bx+3, by+3, bx+bw-3, by+bh-3), 12)
    paper_mask = np.asarray(face.getchannel('A').filter(ImageFilter.MinFilter(15)).filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32)/255
    weight = paper_mask*(1-np.maximum.reduce([gem, ink, checkbox]))
    delta = np.asarray(color)-paper[height//2, width//2]
    rgba[:, :, :3] = np.uint8(np.clip(np.rint(rgb+delta*weight[:, :, None]), 0, 255))
    return Image.fromarray(rgba)


atlas = Image.open(PREVIOUS / ATLAS).convert('RGBA')
frames = json.loads((PREVIOUS / FRAMES).read_bytes())
equipment = np.asarray(Image.open(EQUIPMENT).convert('RGB'))
palette = {}
for i, tier in enumerate(TIERS):
    sx, sy = FRAME_ORIGINS[i]
    sampled = np.median(equipment[sy+60:sy+130, sx+60:sx+130], axis=(0, 1))
    hue, _, _ = colorsys.rgb_to_hls(*(sampled/255))
    color = [round(c*255) for c in colorsys.hls_to_rgb(hue, LIGHTNESS[i], SATURATION[i])]
    palette[tier] = {'equipmentRgb': sampled.astype(int).tolist(), 'cardRgb': color}
    face_frame = frames[f'manual-tier-{i}']
    check_frame = frames[f'manual-checked-{i}']
    left, top = check_frame[4]-face_frame[4], check_frame[5]-face_frame[5]
    w, h = check_frame[2:4]
    face = card_tint(extract(atlas, face_frame), (left, top, w, h), color)
    store(atlas, face, face_frame)
    substrate = np.asarray(face.crop((left, top, left+w, top+h)), dtype=np.float32)
    for state in ('checked', 'partial'):
        frame = frames[f'manual-{state}-{i}']
        original = np.asarray(extract(atlas, frame), dtype=np.float32)
        # Keep the amber check itself and let the newly tinted paper meet all four edges.
        matte = round_mask((w, h), (3, 3, w-3, h-3), 12)[:, :, None]
        composed = Image.fromarray(np.uint8(np.rint(substrate*(1-matte)+original*matte)))
        store(atlas, composed, frame)

master = SOURCE / ATLAS
atlas.save(master, optimize=True)
previous = json.loads((PREVIOUS / 'source.json').read_bytes())
receipts = []
for entry in previous['receipts']:
    runtime = PROJECT / entry['runtime']
    if runtime.name == ATLAS:
        data = master.read_bytes()
        runtime.write_bytes(data)
        entry = {**entry, 'master':master.relative_to(PROJECT).as_posix(), 'sha256':hashlib.sha256(data).hexdigest()}
    receipts.append(entry)
write_json(SOURCE / 'source.json', {'revision':SOURCE.name, 'artSource':'Existing recycle cards and equipment palette',
                                   'previousSource':(PREVIOUS / 'source.json').relative_to(PROJECT).as_posix(),
                                   'paletteSource':EQUIPMENT.relative_to(PROJECT).as_posix(),
                                   'paletteSourceSha256':hashlib.sha256(EQUIPMENT.read_bytes()).hexdigest(),
                                   'palette':palette, 'receipts':receipts})

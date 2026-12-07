"""Prepare the approved section art while reserving space for live numbers."""
from pathlib import Path
import json
from math import copysign, hypot

from PIL import Image, ImageDraw


HERE = Path(__file__).resolve().parent
APPROVED = HERE.parent / 'equipment-detail-sage-20261205' / 'approved-reference.png'
SOURCE = Image.open(APPROVED).convert('RGB')
ATLAS = Image.new('RGBA', (704, 408))

# The approved strips have slightly different dimensions and corner radii.
ROWS = {
    'basic': ((195, 685, 893, 766), 20, (743, 874, 696, 753), (221, 405, 694, 755)),
    'additional': ((195, 883, 893, 965), 21, (690, 880, 895, 951), (221, 463, 890, 957)),
}


def clear_live_text(crop, box, spans):
    left, top, _, _ = box
    for start, end, first, last in spans:
        for y in range(first, last):
            left_color = SOURCE.getpixel((start - 2, y))
            right_color = SOURCE.getpixel((end + 2, y))
            for x in range(start, end + 1):
                t = (x - start + 2) / (end - start + 4)
                rgb = tuple(round(a + (b - a) * t) for a, b in zip(left_color, right_color))
                crop.putpixel((x - left, y - top), (*rgb, 255))


def clear_outline(crop, radius):
    """Extend the adjacent fill over the stroke without moving the silhouette."""
    fill = crop.copy()
    w, h = crop.size
    center_x, center_y = (w - 1) / 2, (h - 1) / 2
    for y in range(h):
        dy = max(0, abs(y - center_y) - (h / 2 - radius))
        for x in range(w):
            dx = max(0, abs(x - center_x) - (w / 2 - radius))
            distance = hypot(dx, dy)
            if distance <= radius - 4:
                continue
            shift = (distance - radius + 6) / distance
            inner_x = round(x - copysign(dx * shift, x - center_x))
            inner_y = round(y - copysign(dy * shift, y - center_y))
            crop.putpixel((x, y), fill.getpixel((inner_x, inner_y)))


def row_art(section, keep_label):
    box, radius, number, label = ROWS[section]
    crop = SOURCE.crop(box).convert('RGBA')
    clear_live_text(crop, box, [number] if keep_label else [number, label])
    clear_outline(crop, radius)

    # Preserve the contour while allowing the reference fill to run to the edge.
    w, h = crop.size
    scale = 8
    alpha = Image.new('L', (w * scale, h * scale))
    ImageDraw.Draw(alpha).rounded_rectangle((0, 0, w * scale - 1, h * scale - 1),
                                            radius=radius * scale, fill=255)
    crop.putalpha(alpha.resize(crop.size, Image.Resampling.BOX))
    return crop


def heading_art(box):
    left, top, right, bottom = box
    crop = Image.new('RGBA', (right - left, bottom - top))
    for y in range(top, bottom):
        t = (y - top) / (bottom - top)
        for x in range(left, right):
            rgb = SOURCE.getpixel((x, y))
            before = SOURCE.getpixel((x, top - 6))
            after = SOURCE.getpixel((x, bottom + 6))
            paper = tuple(round(a + (b - a) * t) for a, b in zip(before, after))
            difference = sum(weight * (b - a) for weight, a, b in zip((.21, .72, .07), rgb, paper))
            alpha = min(255, max(0, round((difference - 5) * 8)))
            if alpha:
                crop.putpixel((x - left, y - top), (*rgb, alpha))
    return crop


def paste_with_bleed(art, x, y):
    # A SpriteFrame's UVs reach the rect edges. Give bilinear filtering the
    # same fill beyond each edge instead of the transparent black gutter.
    w, h = art.size
    pad = 2
    rows = Image.new('RGBA', (w + pad * 2, h))
    rows.paste(art.crop((0, 0, 1, h)).resize((pad, h), Image.Resampling.NEAREST), (0, 0))
    rows.paste(art, (pad, 0))
    rows.paste(art.crop((w - 1, 0, w, h)).resize((pad, h), Image.Resampling.NEAREST), (w + pad, 0))
    ATLAS.paste(rows, (x - pad, y))
    ATLAS.paste(rows.crop((0, 0, w + pad * 2, 1)).resize((w + pad * 2, pad), Image.Resampling.NEAREST),
                (x - pad, y - pad))
    ATLAS.paste(rows.crop((0, h - 1, w + pad * 2, h)).resize((w + pad * 2, pad), Image.Resampling.NEAREST),
                (x - pad, y + h))


def pack():
    frames = {}
    for name, art, x, y in [
        ('reference-row-basic', row_art('basic', False), 3, 3),
        ('reference-row-additional', row_art('additional', False), 3, 89),
        ('reference-row-attack', row_art('basic', True), 3, 176),
        ('reference-row-critical', row_art('additional', True), 3, 262),
        ('reference-heading-basic', heading_art((195, 604, 439, 665)), 3, 346),
        ('reference-heading-additional', heading_art((195, 800, 439, 861)), 252, 346),
    ]:
        if name.startswith('reference-row-'):
            paste_with_bleed(art, x, y)
        else:
            ATLAS.paste(art, (x, y))
        frames[name] = {'texture': 'reference-rows', 'rect': [x, y, *art.size]}
    ATLAS.save(HERE / 'reference-rows.png', optimize=True)
    (HERE / 'frames.json').write_text(json.dumps(frames, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    pack()

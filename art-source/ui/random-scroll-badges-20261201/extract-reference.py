from pathlib import Path
import hashlib, json
import cv2
import numpy as np
from PIL import Image

out = Path('E:/game/outputs/random-scroll-badges-20261201')
atlas = Image.new('RGBA', (96, 48))
items = {
    'stock': {'crop': (40, 4, 78, 43), 'center': (58.95, 22.45), 'radius': (16.25, 16.45), 'at': (4, 4)},
    'purchase': {'crop': (37, 3, 73, 40), 'center': (54.65, 19.55), 'radius': (14.65, 15.35), 'at': (48, 4)},
}
def smooth(value):
    value = np.clip(value, 0, 1)
    return value * value * (3 - 2 * value)

def bytes_hash(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

for name, guide in items.items():
    file = out / f'reference-{name}.png'
    ox, oy, right, bottom = guide['crop']
    pixels = np.array(Image.open(file).crop(guide['crop']))
    h, w = pixels.shape[:2]
    y, x = np.mgrid[oy:bottom, ox:right].astype(float)
    cx, cy = guide['center']
    rx, ry = guide['radius']
    if name == 'stock':
        # Lift only the example numeral from the interior. The raised rim and its original shading stay intact.
        letter = (((x-59.3)/8.0)**2+((y-22.65)/11.0)**2 < 1) & ((pixels[:,:,0] > 34) | (pixels[:,:,1] < 27))
        letter = cv2.dilate(letter.astype(np.uint8), np.ones((3, 3), np.uint8))
        pixels = cv2.inpaint(pixels, letter, 3, cv2.INPAINT_TELEA)
    distance = np.hypot((x-cx)/rx, (y-cy)/ry)
    opacity = smooth((1.048-distance)/.094)
    # Remove the forest color from the translucent outer pixels.
    forest = np.median(pixels[(distance > 1.12) & (y < cy)], axis=0)
    opacity_rgb = opacity[:, :, None]
    pixels = np.clip((pixels - forest * (1-opacity_rgb)) / np.maximum(.12, opacity_rgb), 0, 255).round().astype(np.uint8)
    shadow_distance = np.hypot((x-cx-.85)/(rx+.15), (y-cy-1.65)/(ry+.4))
    shadow_opacity = .4*smooth((1.105-shadow_distance)/.14)
    shadow = np.empty((h, w, 4), dtype=np.uint8)
    shadow[:,:,:3] = [28, 20, 7]
    shadow[:,:,3] = np.round(255*shadow_opacity).astype(np.uint8)
    rgba = np.dstack((pixels, np.round(255*opacity).astype(np.uint8)))
    badge = Image.alpha_composite(Image.fromarray(shadow), Image.fromarray(rgba))
    atlas.paste(badge, guide['at'])
    guide.update({
        'reference_sha256': bytes_hash(file),
        'atlas_rect': [*guide['at'], w, h],
        'alpha_bbox': badge.getchannel('A').getbbox(),
    })

image = out/'random-scroll-badges.png'
atlas.save(image)
(out/'badge-art-receipt.json').write_text(json.dumps({
    'source': 'User-supplied local reference crops. Interior numeral removed for live stock.',
    'atlas_size': list(atlas.size),
    'frames': items,
    'atlas_sha256': bytes_hash(image),
}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
atlas.resize((768,384), Image.Resampling.NEAREST).save(out/'atlas-check.png')

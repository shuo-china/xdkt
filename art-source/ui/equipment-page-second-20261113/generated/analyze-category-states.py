from pathlib import Path
import hashlib
import json
import cv2
import numpy as np
from PIL import Image

p = Path(__file__).with_name('category-states.png')
im = Image.open(p)
a = np.asarray(im.getchannel('A'))
h, w = a.shape
xs = [0, w // 2, w]
ys = [0, 300, 535, 768, 1000, h]
names = ['weapon', 'outfit', 'bracelet', 'ring', 'necklace']
frames, stats = {}, {}
for row, kind in enumerate(names):
    for column, state in enumerate(['normal', 'selected']):
        x0, x1 = xs[column:column + 2]
        y0, y1 = ys[row:row + 2]
        n, labels, st, centers = cv2.connectedComponentsWithStats((a[y0:y1, x0:x1] > 3).astype('uint8'), 8)
        k = 1 + int(st[1:, 4].argmax())
        x, y, bw, bh, area = map(int, st[k])
        left, top = max(x0, x0 + x - 3), max(y0, y0 + y - 3)
        right, bottom = min(x1, x0 + x + bw + 3), min(y1, y0 + y + bh + 3)
        key = kind + '-' + state
        frames[key] = {'rect': [left, top, right - left, bottom - top], 'visibleRect': [x0 + x, y0 + y, bw, bh], 'area': area}
        stats[key] = {'outsideLargestAlphaGt3': int((a[y0:y1, x0:x1] > 3).sum() - area)}
out = {'size': [w, h], 'sha256': hashlib.sha256(p.read_bytes()).hexdigest(), 'alphaThreshold': 3, 'frames': frames, 'stats': stats,
       'source': 'built-in image_gen; raw unmodified PNG',
       'notes': 'Largest connected component bbox with 3px protection. Alpha<=3 background dust may be cleaned in derived runtime atlas; preserve this raw PNG.'}
p.with_suffix('.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print(json.dumps(out, ensure_ascii=False))

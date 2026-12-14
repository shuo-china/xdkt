"""Register three new release in-betweens between the user's untouched painted keys."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import label


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
KEYS = HERE.parent / 'cisha-style-only-20261123/generated-right.png'
BETWEENS = HERE / 'inbetweens.png'
CELL = 724
# Indices into the user's strip, the interpolated key time, and its painted in-between.
POSES = [(0, 0, None), (0, .5, 0), (1, 0, None), (1, 1/3, 1), (1, 2/3, 2), (2, 0, None)]
REFERENCE = json.loads((HERE.parent/'cisha-hitline-20261101/wave-center-registration.json').read_text())['frames']


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def mix(a, b, fraction):
    return a + (b-a)*fraction


def measure(tile):
    pixels = np.asarray(tile)
    alpha = pixels[:, :, 3] / 255.
    lum = pixels[:, :, :3] @ [.2126, .7152, .0722]
    y, x = np.where((alpha > .5) & (lum > 170))
    front = x >= x.min() + .8*(x.max()-x.min())
    x, y = x[front], y[front]
    core = np.average([x,y], axis=1, weights=(alpha[y,x]*lum[y,x])**2)
    labels, _ = label(alpha > 80/255)
    largest = np.bincount(labels.ravel())[1:].argmax() + 1
    ys, xs = np.where(labels == largest)
    return core, np.array([np.ptp(xs)+1, np.ptp(ys)+1])


def read_cells(file):
    image = Image.open(file).convert('RGBA')
    assert image.size == (CELL*3, CELL)
    return [image.crop((i*CELL,0,(i+1)*CELL,CELL)) for i in range(3)]


def fit_between(tile, target_size, target_core):
    core, size = measure(tile)
    scale = target_size / size
    offset = target_core - core*scale
    bounds = tile.getchannel('A').point(lambda v: 255 if v >= 8 else 0).getbbox()
    offset = np.clip(offset, 2-np.array(bounds[:2])*scale, CELL-2-np.array(bounds[2:])*scale)
    sx, sy = scale
    tx, ty = offset
    return tile.convert('RGBa').transform((CELL,CELL), Image.Transform.AFFINE,
        (1/sx,0,-tx/sx,0,1/sy,-ty/sy),Image.Resampling.BICUBIC).convert('RGBA')


if __name__ == '__main__':
    assert sha(KEYS) == 'dee1acf43de91b305c73310e814dcfb450d11da57951bf39c7da3ba8e2dc6aec'
    keys, mids = read_cells(KEYS), read_cells(BETWEENS)
    geometry = [measure(k) for k in keys]
    atlas = Image.new('RGBA', (CELL*3,CELL*2)); frames = []
    for i, (k,t,mid) in enumerate(POSES):
        b = min(k+1,2); u,v = REFERENCE[k],REFERENCE[b]
        density = mix(u['nativePerPixel'],v['nativePerPixel'],t)
        reach = mix((u['core'][0]-u['anchor'][0])*u['nativePerPixel'],
                    (v['core'][0]-v['anchor'][0])*v['nativePerPixel'],t)
        if mid is None:
            tile = keys[k]
        else:
            goal = mix(geometry[k][1]*u['nativePerPixel'],geometry[b][1]*v['nativePerPixel'],t)/density
            tile = fit_between(mids[mid],goal,mix(geometry[k][0],geometry[b][0],t))
        core,_ = measure(tile)
        atlas.paste(tile, ((i%3)*CELL,(i//3)*CELL))
        frames.append(dict(frame=i+1, ms=255+34*i, anchor=[core[0]-reach/density,core[1]],
                           nativePerPixel=density, nativeReach=reach,
                           source='attachment' if mid is None else 'inbetween',
                           sourceCell=(k if mid is None else mid)+1))
    atlas.save(HERE/'atlas.png', optimize=True)
    receipt=dict(art_source='host_image', route='built-in image_gen', attachment=KEYS.relative_to(PROJECT).as_posix(),
                 attachmentSha256=sha(KEYS), inbetweensSha256=sha(BETWEENS), master=(HERE/'atlas.png').relative_to(PROJECT).as_posix(),
                 runtime='assets/resources/art/cisha-extension.png', sha256=sha(HERE/'atlas.png'),
                 frames=frames, fadeStartMs=510, endMs=570)
    (HERE/'source.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8')

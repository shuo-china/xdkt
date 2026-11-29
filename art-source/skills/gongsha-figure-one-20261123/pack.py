"""Pack six painted, blade-attached Gongsha poses on the existing weapon registration."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
BEFORE = HERE.parent/'gongsha-style-only-20261123/before.png'
CELL = 512


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bright_center(tile):
    rgba = np.asarray(tile)/255.
    light = rgba[:,:,:3] @ [.2126,.7152,.0722]
    weight = (rgba[:,:,3] * light) ** 3
    y,x = np.indices(weight.shape)
    return np.array([np.average(x,weights=weight),np.average(y,weights=weight)])


def bounds(tile, cutoff):
    return np.array(tile.getchannel('A').point(lambda v: 255 if v>cutoff else 0).getbbox())


def place(tile, old):
    old_box, new_box = bounds(old,12), bounds(tile,12)
    scale = (old_box[2:]-old_box[:2]) / (new_box[2:]-new_box[:2])
    shift = bright_center(old) - bright_center(tile)*scale
    # Keep the full painted body and its glints inside the Cocos frame.
    shift = np.clip(shift,2-new_box[:2]*scale,CELL-2-new_box[2:]*scale)
    x,y=shift; sx,sy=scale
    return tile.convert('RGBa').transform((CELL,CELL),Image.Transform.AFFINE,
        (1/sx,0,-x/sx,0,1/sy,-y/sy),Image.Resampling.BICUBIC).convert('RGBA')


if __name__=='__main__':
    assert sha(BEFORE)=='59843487d28c2194ec41b9cda8dcfafe5a382ce5bba60264e596bf7d24286e7c'
    before=Image.open(BEFORE).convert('RGBA')
    generated=Image.open(HERE/'painted-six.png').convert('RGBA')
    assert generated.size==(3*CELL,2*CELL)
    atlas=before.copy(); centers=[]
    for frame in range(6):
        x,y=frame%3*CELL,frame//3*CELL
        tile=generated.crop((x,y,x+CELL,y+CELL))
        # Suppress only the generator's almost-transparent background haze.
        tile.putalpha(tile.getchannel('A').point(lambda v: max(0,round((v-8)*255/247))))
        row=frame*CELL
        old=before.crop((2*CELL,row,3*CELL,row+CELL))
        right=place(tile,old)
        centers.append(dict(before=bright_center(old).tolist(),after=bright_center(right).tolist()))
        atlas.paste(right,(2*CELL,row))
        atlas.paste(ImageOps.mirror(right),(6*CELL,row))
    atlas.save(HERE/'gongsha.png',optimize=True)
    receipts=[]
    for name, filename in [('figure-one.png','cisha-extension.png'),('gongsha.png','gongsha-frames.png'),
                           ('cisha-frame.meta','cisha-extension.png.meta')]:
        receipts.append(dict(master=(HERE/name).relative_to(PROJECT).as_posix(),
                             runtime='assets/resources/art/'+filename,sha256=sha(HERE/name)))
    (HERE/'source.json').write_text(json.dumps(dict(art_source='host_image',route='built-in image_gen',
        generationSha256=sha(HERE/'painted-six.png'),previousGongshaSha256=sha(BEFORE),
        receipts=receipts,centers=centers),indent=2)+'\n',encoding='utf-8')

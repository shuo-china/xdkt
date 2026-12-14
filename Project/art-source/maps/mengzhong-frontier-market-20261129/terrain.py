"""Repaint the continuous town ground on the registered road and shore masks."""
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT.parent / "outputs" / HERE.name
LEGACY = HERE.parent / "town-environment-axes-20261118"
sys.path.insert(0, str(LEGACY))
import ground


def materials():
    image = Image.open(HERE / "originals/ground.png").convert("RGB")
    middle = image.width // 2
    dest = HERE / "materials"
    dest.mkdir(exist_ok=True)
    for name, box in (("grass", (0, 0, middle-3, image.height)),
                      ("road", (middle+3, 0, image.width, image.height))):
        image.crop(box).save(dest / (name+".png"))
    return dest


def make():
    ground.ORIGINALS = materials()
    # ground.sprites resolves the registered shoreline masters in the previous revision.
    ground.TEXTURES = HERE / "textures"
    ground.TEXTURES.mkdir(exist_ok=True)
    ground.OUT = OUT
    previous_periodic, previous_sample = ground.periodic, ground.sample
    swatches = {}
    def periodic(name, _size):
        tile = previous_periodic(name, 620 if name == "grass" else 435)
        swatches[name] = tile
        return tile
    def sample(tile, x, y, warp):
        # Vary the texture phase on a world-space lattice. Most of each patch uses one
        # sample unchanged; neighbouring samples only mix along a short feathered edge.
        def paint(px,py):
            spacing=530
            cellx=np.floor(px/spacing).astype("int32")
            celly=np.floor(py/spacing).astype("int32")
            fx=np.clip(((px/spacing-cellx)-.82)/.18,0,1).astype("float32")
            fy=np.clip(((py/spacing-celly)-.82)/.18,0,1).astype("float32")
            fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
            result=np.zeros((*px.shape,3),np.float32)
            for j,wy in ((0,1-fy),(1,fy)):
                for i,wx in ((0,1-fx),(1,fx)):
                    u,v=cellx+i,celly+j
                    phase=(u*173+v*419+u*v*61)%919
                    sign=np.where((u+3*v)%3==0,-1,1).astype("float32")
                    patch=previous_sample(tile,sign*px+phase,sign*py+(phase*7)%853,warp)
                    result+=patch*(wx*wy)[:,:,None]
            return result
        if tile is not swatches.get("road"):
            return paint(x,y).astype("uint8")
        first = paint(x,y)
        second = paint(6144-x+113,y)
        # Wheel wear follows the nearer branch of the existing diagonal crossing.
        blend = np.clip(.5+(x-3072)*(y-3171)/4200,0,1)[:,:,None]
        return (first*(1-blend)+second*blend).astype("uint8")
    ground.periodic, ground.sample = periodic, sample
    ground.make()


if __name__ == "__main__":
    make(); print("Painted all 36 registered ground chunks",flush=True)

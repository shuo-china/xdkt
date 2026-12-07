"""Reconstruct the reference's lighting from visible paper strips and sample its original paper grain."""
from pathlib import Path
import argparse
import cv2
import numpy as np
from PIL import Image
from scipy.interpolate import RegularGridInterpolator

parser = argparse.ArgumentParser()
parser.add_argument("reference", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
source = np.asarray(Image.open(args.reference).convert("RGB"), dtype=np.float32)
if source.shape != (1777, 885, 3):
    raise ValueError("Expected the 885 × 1777 auto-recycle reference")
# Entire rows here are clear of text, button shadows, border strokes and colored tier panels.
ys = [388, 398, 520, 543, 637, 645, 1015, 1030, 1156, 1171, 1319, 1354, 1402, 1450, 1483]
xs = np.unique(np.r_[79, np.arange(92, 801, 14), 807])
colors = np.array([[np.median(source[y-4:y+5, x-4:x+5], axis=(0, 1)) for x in xs] for y in ys])
h, w = 1152, 768
y, x = np.meshgrid(np.linspace(ys[0], ys[-1], h), np.linspace(xs[0], xs[-1], w), indexing="ij")
lighting = RegularGridInterpolator((ys, xs), colors)(np.stack([y, x], axis=-1)).astype(np.float32)
lighting = cv2.GaussianBlur(lighting, (0, 0), 7)
# A different patch and orientation for each overlapping sample avoids visible rows or a tiled motif.
grain_source = source[1314:1480, 112:774]
grain = grain_source - cv2.GaussianBlur(grain_source, (0, 0), 12)
rng = np.random.default_rng(20261201)
patch = 128
overlap = 36
step = patch - overlap
total = np.zeros((h+patch, w+patch, 3), dtype=np.float32)
weight = np.zeros(total.shape[:2], dtype=np.float32)
ramp = np.sin(np.linspace(0, np.pi/2, overlap, dtype=np.float32))**2
axis = np.r_[ramp, np.ones(patch-2*overlap, dtype=np.float32), ramp[::-1]]
mask = np.outer(axis, axis)
for iy in range(0, h+step, step):
    for ix in range(0, w+step, step):
        sx = rng.integers(grain.shape[1]-patch+1)
        sy = rng.integers(grain.shape[0]-patch+1)
        pixels = grain[sy:sy+patch, sx:sx+patch]
        pixels = np.rot90(pixels, rng.integers(4))
        if rng.integers(2):
            pixels = np.flipud(pixels)
        dy, dx = min(patch, total.shape[0]-iy), min(patch, total.shape[1]-ix)
        total[iy:iy+dy, ix:ix+dx] += pixels[:dy, :dx] * mask[:dy, :dx, None]
        weight[iy:iy+dy, ix:ix+dx] += mask[:dy, :dx]**2
grain_out = total[overlap:overlap+h, overlap:overlap+w] / np.maximum(.001,np.sqrt(weight[overlap:overlap+h, overlap:overlap+w, None]))
image = np.uint8(np.clip(np.rint(lighting+grain_out), 0, 255))
Image.fromarray(image).save(args.destination, optimize=True)
print(f"{w} × {h}; grain RMS", np.std(grain_out, (0,1)), "mean", np.mean(image,(0,1)))

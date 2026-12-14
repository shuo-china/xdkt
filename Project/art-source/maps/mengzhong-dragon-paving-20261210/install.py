"""Register the new paving study to the original transparent sculpture."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent
original = Image.open(root / "before.png").convert("RGBA")
study = np.array(Image.open(root / "paving-study.png").convert("RGB"), dtype=np.float32)
reference = np.array(Image.open(root / "plaza-reference.png").convert("RGB"))
height, width = study.shape[:2]
y, x = np.indices((height, width), dtype=np.float32)

def local_color(image, centers):
    samples = [image[cy-3:cy+4, cx-3:cx+4].reshape(-1, 3) for cx, cy in centers]
    return np.median(np.concatenate(samples), axis=0)

# Native magenta field. Nearest opaque foreground supplies color for antialiased edges.
pinkness = np.minimum(study[:,:,0], study[:,:,2]) - study[:,:,1]
alpha = np.clip(1 - (pinkness + 5) / 240, 0, 1)
alpha[pinkness > 168] = 0
alpha[pinkness < 0] = 1
edges = ((alpha < 1) & (alpha > 0)).astype(np.uint8)
seed = (alpha < 1).astype(np.uint8)
_, labels = cv2.distanceTransformWithLabels(seed, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
palette = np.zeros((labels.max()+1, 3), np.float32)
palette[labels[seed == 0]] = study[seed == 0]
study[edges > 0] = palette[labels[edges > 0]]

floor = local_color(reference, [(138,287),(255,282),(135,290),(244,293),(130,307),(168,294),(232,290)])
slab = local_color(study, [(327,963),(782,955),(535,1043),(593,1038),(823,942)])
# Top edge of the three paving plates. Exclude the ornamental tail and sword.
boundary = np.array([(270,957),(349,921),(362,916),(371,953),(411,975),(456,966),
                      (479,965),(511,989),(538,994),(565,1016),(609,1017),
                      (640,1026),(713,1029),(730,1016),(739,987),(725,973),
                      (708,963),(680,962),(674,955),(716,933),(736,916),
                      (788,912),(881,932),(887,1068),(270,1074)], np.int32)
material = np.zeros((height,width),np.uint8)
cv2.fillPoly(material,[boundary],255)
weight = cv2.GaussianBlur(material.astype(np.float32)/255,(0,0),2.4)[:,:,None]
# Match the median face to the surrounding paving and soften the high-contrast bevels.
adjusted = floor + (study - slab) * .78
study += weight * (adjusted - study)
rgb = np.clip(study,0,255).astype(np.uint8)
rgba = np.dstack((rgb, np.rint(alpha*255).astype(np.uint8)))
# Keep the original upper sculpture. At the old left-hand rock the transition starts
# higher, ensuring the obsolete peak cannot appear below the new silhouette.
transition = np.where(x < 452, 735, 745)
mix = np.clip((y-transition)/12,0,1).astype(np.float32)
old = np.zeros_like(rgba)
old[94:1102,162:980] = np.asarray(original)
blended = np.rint(old*(1-mix[:,:,None])+rgba*mix[:,:,None]).astype(np.uint8)
# Give the blade the same point of contact as before, without stretching the dragon.
dest_y = y - np.clip((y - 890)/202, 0, 1)*23
art = cv2.remap(blended,x,dest_y,cv2.INTER_LINEAR)
# Only the bottom of the paving casts a short, soft contact shadow on the town floor.
foot = art[:,:,3].astype(np.float32) * np.clip((y-942)/62,0,1)
shadow = cv2.GaussianBlur(foot,(0,0),7)
shadow = cv2.warpAffine(shadow,np.float32([[1,0,4],[0,1,7]]),(width,height))
shade = np.zeros_like(art)
shade[:,:,:3] = [73,65,51]
shade[:,:,3] = np.rint(shadow*.26).astype(np.uint8)
result = Image.alpha_composite(Image.fromarray(shade),Image.fromarray(art)).crop((162,94,980,1102))
final = np.array(result)
upper = 735-94
final[:upper] = np.asarray(original)[:upper]
final[final[:,:,3]==0] = 0
runtime = root.parents[2] / 'assets/resources/art/mengzhong-rising-dragon-20261210/rising-dragon.png'
Image.fromarray(final).save(runtime)
print("surrounding pavement RGB",floor,"paving study RGB",slab)

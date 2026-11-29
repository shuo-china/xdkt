"""Isolate the approved merchant and counter to measure their native projection."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve().parent
image=np.array(Image.open(HERE/"references/weapons.png").convert("RGB"))
# Coordinates on the actual enlarged art crop, including the pole, ribbons,
# lower rack rails and the visible shoe. The stone curb is outside this silhouette.
outline=np.int32([(239,6),(252,40),(248,61),(262,69),(264,88),(254,94),(253,139),
 (267,165),(272,194),(279,230),(288,246),(295,252),(291,265),(295,311),(292,322),
 (279,326),(272,323),(174,370),(154,375),(132,358),(119,353),(115,343),(102,347),
 (94,353),(67,354),(58,349),(56,338),(61,317),(64,299),(49,291),(52,270),(57,251),
 (45,247),(47,230),(51,216),(57,195),(62,184),(69,173),(69,167),(62,162),
 (52,166),(37,179),(31,178),(40,164),(26,165),(32,154),(50,137),(64,131),
 (59,121),(55,113),(55,99),(62,90),(71,84),(83,83),(93,88),(100,92),
 (122,95),(136,100),(144,110),(149,121),(152,132),(152,145),(157,151),(154,158),
 (151,166),(164,166),(178,162),(187,164),(194,154),(205,148),(217,144),(225,141),
 (231,145),(231,97),(222,95),(215,91),(214,81),(223,71),(234,65),(228,58),
 (226,42)])
mask=np.zeros(image.shape[:2],np.uint8);cv2.fillPoly(mask,[outline],255)
gc=np.full(mask.shape,cv2.GC_BGD,np.uint8)
gc[cv2.dilate(mask,np.ones((7,7),np.uint8))>0]=cv2.GC_PR_BGD
gc[mask>0]=cv2.GC_PR_FGD
gc[cv2.erode(mask,np.ones((9,9),np.uint8))>0]=cv2.GC_FGD
cv2.grabCut(cv2.cvtColor(image,cv2.COLOR_RGB2BGR),gc,None,np.zeros((1,65)),np.zeros((1,65)),5,cv2.GC_INIT_WITH_MASK)
alpha=((gc%2)*255).astype("uint8");alpha=cv2.GaussianBlur(alpha,(3,3),.68)
ys,xs=np.indices(alpha.shape)
red,green,blue=image.astype("int16").transpose(2,0,1)
grass=(green>red*.90)&(blue<green*.65)&(green>55)
holes=((xs<69)&(ys>143)&(ys<275))|((xs>102)&(ys>177)&(ys<290))|(ys>342)
alpha[holes&grass]=0
cv2.fillPoly(alpha,[np.int32([(252,141),(268,150),(269,161),(253,155)])],0)
rgba=Image.fromarray(np.dstack([image,alpha]));rgba.crop(rgba.getbbox()).save(HERE/"references/merchant-mask.png")


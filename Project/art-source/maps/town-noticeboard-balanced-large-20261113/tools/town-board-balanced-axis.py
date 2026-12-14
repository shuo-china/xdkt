from pathlib import Path
import numpy as np
from PIL import Image
from scipy.stats import theilslopes
R=Path(__file__).resolve().parents[1];P=R/'art-source/maps/town-noticeboard-balanced-large-20261113/creation/balanced.png'
im=Image.open(P).convert('RGBA');a=np.array(im);box=im.getchannel('A').getbbox();a=a[box[1]:box[3],box[0]:box[2]];mask=a[:,:,3]>128;h,w=mask.shape
for key,envelope in [('roof',np.argmax(mask,axis=0)),('lower_beam',h-1-np.argmax(mask[::-1],axis=0))]:
 xs=np.arange(round(w*.25),round(w*.72));s,b,lo,hi=theilslopes(envelope[xs],xs);angle=float(np.degrees(np.arctan(s)));print(key,angle,'slope',s,'residual median px',float(np.median(np.abs(envelope[xs]-(s*xs+b)))))

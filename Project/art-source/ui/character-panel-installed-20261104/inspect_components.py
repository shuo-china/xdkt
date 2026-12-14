from PIL import Image
import numpy as np
from collections import deque

p='E:/game/Project/art-source/ui/character-panel-installed-20261104/atlas-original.png'
a=np.array(Image.open(p))[:,:,3]
for threshold in [8,32,128]:
    mask=a>threshold
    h,w=mask.shape
    parts=[]
    for y,x in zip(*np.where(mask)):
        if not mask[y,x]: continue
        q=deque([(int(x),int(y))]); mask[y,x]=False
        xmin=xmax=x;ymin=ymax=y;n=0
        while q:
            xx,yy=q.pop();n+=1
            xmin=min(xmin,xx);xmax=max(xmax,xx);ymin=min(ymin,yy);ymax=max(ymax,yy)
            for nx,ny in ((xx-1,yy),(xx+1,yy),(xx,yy-1),(xx,yy+1)):
                if 0<=nx<w and 0<=ny<h and mask[ny,nx]:
                    mask[ny,nx]=False;q.append((nx,ny))
        if n>100:parts.append([int(xmin),int(ymin),int(xmax+1),int(ymax+1),n])
    print(threshold,parts)


from pathlib import Path
from PIL import Image
import numpy as np,cv2
d=Path.home()/'temple-guard-final'
def key(im):
 rgb=np.array(im.convert('RGB')).astype('float32');r,g,b=rgb.transpose(2,0,1); rb=np.maximum(r,b)
 a=np.clip((54-(g-rb))/44,0,1);a[(g>75)&(g>rb*1.36)]=0
 n,ls,st,c=cv2.connectedComponentsWithStats((a>.10).astype('uint8')); keep=ls==int(1+st[1:,4].argmax())
 a[~keep]=0;edges=(a>0)&(a<.99);rgb[:,:,1][edges]=np.minimum(g[edges],rb[edges]);rgb[a==0]=0
 return Image.fromarray(np.dstack([rgb.round().astype('uint8'),(a*255).round().astype('uint8')]))
def props(im):
 a=np.array(im.getchannel('A'))>128;y,x=np.where(a);top=int(y.min());yb=int(y.max()+1)
 # Weighted footprint centroid across a 15px band above the ground.
 yy,xx=np.where(a[yb-15:yb]);return (int(x.min()),top,int(x.max()+1),yb,round(float(np.mean(xx)),1))
if __name__=='__main__':
 from PIL import ImageDraw
 for k in ['idle','move','attack']:
  seq=sorted((d/k).glob('*.png'));stats=[props(key(Image.open(p))) for p in seq]; print(k,[(i,stats[i]) for i in range(0,107,4)])
 p=Path('E:/game/传奇图鉴/07_怪物/原始图像/rol-mon23/frames/000450.png')
 im=Image.open(p).convert('RGBA');a=np.array(im);v=(a[:,:,3]>0)&~np.all(a[:,:,:3]==[16,8,8],axis=2)
 y,x=np.where(v); print('D2',im.size,(x.min(),y.min(),x.max()+1,y.max()+1));im.resize((im.width*3,im.height*3),Image.Resampling.NEAREST).save(d/'d2-source.png')


from pathlib import Path
from PIL import Image
import numpy as np,cv2,json,shutil
O=Path(r'E:\game\outputs\black-jaw-four-actions-20261113');S=O/'staged';sheet=Image.open(O/'death-sheet.png').convert('RGBA');scale=62/152;contact=Image.new('RGB',(1024,384),'#555555');records=[]
for i in range(8):
 x0=round(i%4*sheet.width/4);x1=round((i%4+1)*sheet.width/4);y0=round(i//4*sheet.height/2);y1=round((i//4+1)*sheet.height/2)
 im=sheet.crop((x0,y0,x1,y1));a=np.array(im);hard=(a[:,:,3]>32).astype('uint8');n,l,stats,c=cv2.connectedComponentsWithStats(hard,8);keep=np.zeros_like(hard)
 for k in range(1,n):
  if stats[k,cv2.CC_STAT_AREA]>100:keep[l==k]=1
 keep=cv2.dilate(keep,np.ones((3,3),np.uint8));a[:,:,3]*=keep;a[a[:,:,3]<24]=0;im=Image.fromarray(a);b=im.getbbox();cut=im.crop(b).resize((round((b[2]-b[0])*scale),round((b[3]-b[1])*scale)),Image.Resampling.LANCZOS);fr=Image.new('RGBA',(256,192));xy=(round(110+(b[0]-216)*scale),170-cut.height);fr.alpha_composite(cut,xy)
 if i==0:fr=Image.open(S/'idle_00.png').convert('RGBA')
 fr.save(S/f'die_{i:02d}.png');contact.paste(fr,(i%4*256,i//4*192),fr);records.append({'frame':i,'sourceCrop':[x0,y0,x1,y1],'cleanBBox':b,'scale':scale,'placement':xy,'idleStart':i==0})
contact.save(O/'staged-death-review.png');(S/'death-calibration.json').write_text(json.dumps({'sameScale':scale,'shellBodySourceY':[113,265],'targetShellBody':62,'ground':170,'frameZeroActualIdle':True,'entries':records},indent=2));print('Eight death frames ready')

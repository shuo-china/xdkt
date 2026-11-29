from pathlib import Path
import cv2,numpy as np,json
from PIL import Image,ImageDraw
O=Path(r'E:\game\outputs\black-jaw-four-actions-20261113');info={}
for a in ['idle','move','attack']:
 src=Path(r'E:\game\outputs')/(f'black-jaw-{a}-lite-20261113'+('-r2-prep' if a=='attack' else ''))/('black-jaw-spider-'+a+('-r2' if a=='attack' else '')+'.mp4')
 c=cv2.VideoCapture(str(src));out=O/'keyed'/a;out.mkdir(parents=True,exist_ok=True);bounds=[];i=0
 while True:
  ok,f=c.read()
  if not ok:break
  rgb=cv2.cvtColor(f,cv2.COLOR_BGR2RGB).astype(np.float32);r,g,b=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2];ex=g-np.maximum(r,b);alpha=np.clip((45-ex)/30,0,1)
  hard=(alpha>.2).astype(np.uint8);num,l,stats,cen=cv2.connectedComponentsWithStats(hard,8);largest=1+np.argmax(stats[1:,cv2.CC_STAT_AREA]);keep=(l==largest);keep=cv2.dilate(keep.astype(np.uint8),np.ones((3,3),np.uint8)).astype(bool);alpha*=keep
  rgb[:,:,1]=np.where((alpha>0)&(ex>0),np.minimum(g,np.maximum(r,b)),g)
  im=Image.fromarray(np.dstack([rgb.astype(np.uint8),(alpha*255).astype(np.uint8)]),'RGBA');im.save(out/f'{i:03d}.png');bounds.append(im.getchannel('A').point(lambda x:255 if x>32 else 0).getbbox());i+=1
 info[a]={'frames':i,'fps':c.get(cv2.CAP_PROP_FPS),'bounds':bounds,'source':str(src)}
(O/'keyed-info.json').write_text(json.dumps(info));print({a:{'first':v['bounds'][0],'last':v['bounds'][-1]} for a,v in info.items()})
sheet=Image.new('RGB',(1344,768),'#555555');im=Image.open(O/'keyed/idle/000.png');sheet.paste(im,(0,0),im);d=ImageDraw.Draw(sheet)
for y in range(0,768,25):d.line((0,y,1344,y),fill='#999999');d.text((10,y),str(y),fill='white')
for x in range(0,1344,50):d.line((x,0,x,768),fill='#999999');d.text((x,20),str(x),fill='white')
sheet.save(O/'source-grid.png')

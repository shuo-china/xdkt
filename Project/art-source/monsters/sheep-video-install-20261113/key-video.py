from pathlib import Path
import cv2,numpy as np,json
from PIL import Image
O=Path(r'E:\game\outputs\sheep-video-install-20261113');O.mkdir(exist_ok=True)
paths={'idle':Path(r'E:\game\outputs\sheep-idle-legend-d2-20261113\sheep-idle-d2.mp4'),'move':Path(r'E:\game\outputs\sheep-move-legend-d2-20261113\sheep-move-d2.mp4'),'attack':Path(r'E:\game\outputs\sheep-attack-lite-retry2-20261113\sheep-attack-clean.mp4')}
def key(bgr):
 rgb=cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB).astype(np.float32); dom=rgb[:,:,1]-np.maximum(rgb[:,:,0],rgb[:,:,2]);alpha=np.clip((60-dom)/45,0,1);n,l,st,_=cv2.connectedComponentsWithStats((alpha>.5).astype(np.uint8));largest=1+np.argmax(st[1:,4]);mask=(l==largest).astype(np.uint8);mask=cv2.dilate(mask,np.ones((3,3),np.uint8));alpha*=mask;rgb[:,:,1]=np.minimum(rgb[:,:,1],np.maximum(rgb[:,:,0],rgb[:,:,2]));out=np.dstack([rgb,alpha*255]).astype('uint8');out[out[:,:,3]==0,:3]=0;return Image.fromarray(out)
info={}
for action,path in paths.items():
 cap=cv2.VideoCapture(str(path));fps=cap.get(cv2.CAP_PROP_FPS);frames=[];bounds=[];d=O/'keyed'/action;d.mkdir(parents=True,exist_ok=True)
 while True:
  ok,bgr=cap.read()
  if not ok:break
  im=key(bgr);bounds.append(im.getbbox());im.save(d/('%03d.png'%len(frames)));frames.append(im)
 cap.release();info[action]={'source':str(path),'fps':fps,'count':len(frames),'bounds':bounds};print(action,fps,len(frames),bounds[0])
(O/'keyed-info.json').write_text(json.dumps(info,indent=2),'utf-8')

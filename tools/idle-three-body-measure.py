import cv2,numpy as np,json
from pathlib import Path
O=Path('reports/idle-three-recheck-20261113')
rois={'evilCentipede':(80,95,180,145),'scorpion':(120,105,215,140),'corpseKing':(100,60,185,135)}
for id,roi in rois.items():
 out=[];m=json.loads((O/id/'meta.json').read_text());ims=[cv2.imread(str(O/id/(k+'-world.png')),cv2.IMREAD_UNCHANGED) for k in m];x,y,r,b=roi;ref=ims[0];ref=ref[:,:,:3].astype('float32')*(ref[:,:,3:4]/255);template=ref[y:b,x:r]
 for im in ims:
  a=im[:,:,:3].astype('float32')*(im[:,:,3:4]/255);result=cv2.matchTemplate(a[y-12:min(200,b+12),x-12:r+12].astype('float32'),template.astype('float32'),cv2.TM_SQDIFF_NORMED);_,_,loc,_=cv2.minMaxLoc(result);out.append([loc[0]-12,loc[1]-12])
 print(id,out);(O/id/'body-measure.json').write_text(json.dumps({'roi':roi,'shift':out}))


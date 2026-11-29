from pathlib import Path
import json,cv2,numpy as np
from PIL import Image
O=Path('reports/idle-audit-four-20261113')
for mid in ['zumaGuardian','zumaStatue','orc','demonDragonBruiser']:
 p=O/mid;info=json.loads((p/'info.json').read_text());base=info['bbox'][3]-16;print(mid,'y',base)
 for n in info['names']:
  a=np.array(Image.open(p/(n+'.png')));stats=cv2.connectedComponentsWithStats((a[base:base+20,:,3]>128).astype('uint8'))[2][1:];print(n,[s.tolist() for s in stats if s[4]>20])

from PIL import Image
from pathlib import Path
import numpy as np, json, hashlib
p=Path('assets/resources/maps/mengzhong-regenerated-storefronts-20261205')
origins={'weapon-storefront':(8,21),'subject-smith-building':(782,31),'gemshop-building':(9,533),'tailor-building':(779,533)}
checks={'weapon-storefront':[(88,278),(610,297)],'subject-smith-building':[(1357,310),(1360,421)],'gemshop-building':[(121,782),(672,803),(144,828)],'tailor-building':[(876,814),(1364,790)]}
results={}
for key,pts in checks.items():
 q=np.array(Image.open(p/(key+'.png')).convert('RGBA'))
 x0,y0=origins[key]
 entries=[]
 for x,y in pts:
  a=q[y-y0-2:y-y0+3,x-x0-2:x-x0+3,3]
  entries.append([x,y,int(a.max()),int((a<10).sum())])
 a=q[:,:,3];rgb=q[:,:,:3].astype(int);R,G,B=np.moveaxis(rgb,-1,0)
 exposed=(a>=64)&(np.minimum(R,B)-G>42)&(R>100)&(B>100)
 results[key]={'sampleWindows':entries,'alphaZeroFraction':float((a==0).mean()),'brightMagentaNontransparent':int(exposed.sum()),'sha256':hashlib.sha256((p/(key+'.png')).read_bytes()).hexdigest()}
outs=Path('art-source/maps/mengzhong-regenerated-storefronts-20261205/alpha-QA.json')
outs.write_text(json.dumps(results,indent=2))
print(json.dumps(results,indent=2))


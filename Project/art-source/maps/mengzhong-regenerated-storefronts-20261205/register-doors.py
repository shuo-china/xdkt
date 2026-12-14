import json
from pathlib import Path
d=Path('art-source/maps/mengzhong-regenerated-storefronts-20261205/manifest.json')
p=json.loads(d.read_text())
m=json.loads(Path('assets/resources/data/maps/mengzhong.json').read_text(encoding='utf-8-sig'))['scene']
coords={'weapon-storefront':(251,525,374.5,742),'subject-smith-building':(318.5,621,375.5,745),'gemshop-building':(224,537,375.5,739),'tailor-building':(327,609,373.5,749)}
A={}
for s in m['props']:
 k=s['assetId']
 if k not in coords:continue
 old,ow,new,nw=coords[k]
 A[k]={'x':round(s['x']+s['width']*(old/ow-new/nw),4)}
p['propPatches']=A
p['notes']='Door center x offsets preserve existing doorway stone approach; width, height, depth, y, collider and interactions unchanged.'
d.write_text(json.dumps(p,ensure_ascii=False,indent=2)+chr(10),encoding="utf-8")
print(A)

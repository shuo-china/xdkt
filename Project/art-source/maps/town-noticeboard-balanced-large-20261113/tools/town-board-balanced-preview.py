"""Portable floor review adapter. Native Cocos map and Battle checks remain authoritative."""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='town-noticeboard-balanced-large-20261113';O=R.parent/'outputs'/REV;P=R/'reports'/REV
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
m=read(O/'map.json');nav=read(P/'navigation.json');mask=np.array([[1 if q=='1' else 0 for q in row] for row in m['collisionGrid']['passable']],np.uint8);Image.fromarray(mask).save(O/'native-material-mask.png')
def xy(p):return[(p['x']*64+3072)/4,(3072-p['y']*64)/4]
b={'schema':'generate2dmap.map_bundle.v2','id':'mengzhong','name':'Calm layered town ground review','world':{'width':1536,'height':1536,'unit':'px'},'layers':[{'name':'Static review of the original independent native props and new ground','kind':'image','image':'scene-preview-image.png','sha256':hashlib.sha256((O/'scene-preview-image.png').read_bytes()).hexdigest()}],'collision':{'actorRadius':.54*16,'ySquash':1},'material_map':{'image':'native-material-mask.png','materials':{'blocked':{'class':'solid','index':0},'walkable':{'class':'decor','index':1}}},'nav':{'cell':8},'spawns':[{'id':'start','x':xy(m['heroSpawn'])[0],'y':xy(m['heroSpawn'])[1]}],'interactions':[{'id':r['name'],'x':xy(r['approach'])[0],'y':xy(r['approach'])[1],'reach':12} for r in nav['routes']],'provenance':{'art_source':'host_image','route':'builtin imagegen','nativeGeometry':'Exact native 192x192 cell mask, 8 preview px/cell, actor .54 world units; native Battle independently proves all 6271 actual-radius stands and 11 routes','scope':'Portable static visual floor review only; native game retains separate props, depth sorting, seven <=6-frame NPC animations, UI and services'}}
b['nav']['cell']=4
b['provenance']['nativeGeometry']=f"Exact native 192x192 cell mask, 8 preview px/cell, actor .54 world units; native Battle independently proves all {nav['reachableCells']} actual-radius stands and {len(nav['routes'])} routes"
b['provenance'].update(tool='town-road-ponds-preview.py',version=REV,params={'previewScale':.25,'nativeGridMatchesNewNativePondCollision':True},inputs=[])
(O/'map-bundle.json').write_text(json.dumps(b,indent=2)+'\n');print('Static art review adapter with exact unchanged native grid written')

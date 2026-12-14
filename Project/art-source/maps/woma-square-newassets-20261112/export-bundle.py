"""Portable map-bundle mirror of the authoritative Cocos scene and collision grid."""
from pathlib import Path
import hashlib,json
from PIL import Image
import numpy as np
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
def read(p):return json.loads(Path(p).read_text('utf8'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
m=read(ROOT/'assets/resources/data/maps/woma-temple.json');s=m['scene'];reg=read(HERE/'registration.json');a=read(HERE/'individual-assets.json')
blocked=np.array([[0 if v=='1' else 255 for v in row] for row in m['collisionGrid']['passable']],dtype='uint8')
Image.fromarray(blocked).save(HERE/'bundle-collision-materials.png')
props={k:{'image':a[k]['file'],'sha256':a[k]['sha256'],'solid':False,'occupant_policy':'y_sort'} for k in s['assets']}
objects=[]
for i,p in enumerate(s['props']):
    # Border art intentionally extends past the Cocos map edge. Rebase its
    # exported anchor onto that edge, preserving the exact image top-left and
    # original sortY. This avoids out-of-world anchors without moving artwork.
    key=p['assetId'];x=max(0,min(6144,p['x']));y=max(0,min(6144,p['y']))
    ax=a[key]['width']*p['pivot'][0];ay=a[key]['height']*p['pivot'][1]
    anchor=[ax+(x-p['x'])/p['scale'],ay+(y-p['y'])/p['scale']]
    assert abs((x-anchor[0]*p['scale'])-(p['x']-ax*p['scale']))<1e-8
    assert abs((y-anchor[1]*p['scale'])-(p['y']-ay*p['scale']))<1e-8
    objects.append({'id':f'woma-{i:04}','prop':key,'x':x,'y':y,'scale':p['scale'],
      'anchor_px':anchor,'sortY':p['depth'],'layer':'props',
      'solid':False,'occlusion':'tall' if key.startswith(('pine-','dead-','pillar')) else 'low','occupant_policy':'y_sort'})
point=lambda p:[(p['x']+48)*64,(48-p['y'])*64]
spawns=[{'id':'hero','x':point(m['heroSpawn'])[0],'y':point(m['heroSpawn'])[1]}]
for key,v in m.items():
    if key.endswith('Spawns'):
        for i,p in enumerate(v):spawns.append({'id':f'{key}-{i}','x':point(p)[0],'y':point(p)[1]})
doc={'schema':'generate2dmap.map_bundle.v2','id':m['revision'],'name':m['name'],'world':{'width':6144,'height':6144,'unit':'px'},'tile_size':16,
 'layers':[{'name':'ground','kind':'image','image':'assembled-ground.png','sha256':sha(HERE/'assembled-ground.png')},{'name':'props','kind':'objects'}],
 'props':props,'objects':objects,'collision':{'actorRadius':.65*64,'ySquash':1},
 'material_map':{'image':'bundle-collision-materials.png','sha256':sha(HERE/'bundle-collision-materials.png'),
   'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
 'spawns':spawns,'anchors':{z['name']:{'point':point(z['world']),'slots':[point(z['world'])]} for z in reg['landmarks']},
 'portals':[],'interactions':[],'art_source':'host_image'}
(HERE/'map-bundle.json').write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'bundle':'written','objects':len(objects),'spawns':len(spawns),'anchors':len(doc['anchors']),'collision':'exact Cocos .25-unit grid, 16 source pixels per material pixel'}))

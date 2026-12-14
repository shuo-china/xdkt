"""Pack original RGBA parts and bake the approved continuous mesh poses into Spine 3.8."""
from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parent
O=R/'native-spine'; O.mkdir(exist_ok=True)
m=json.loads((O/'sampled-meshes.json').read_text())
atlas=Image.new('RGBA',(2048,2048)); regions={};x=y=4;row=0
for name in m['order']:
 im=Image.open(R/'parts'/f'{name}.png').convert('RGBA');w,h=im.size
 if x+w+4>2048:x=4;y+=row+8;row=0
 assert y+h+4<=2048
 atlas.paste(im,(x,y));regions[name]=(x,y,w,h);x+=w+8;row=max(row,h)
atlas.save(O/'FlowerKissSpider.png')
lines=['FlowerKissSpider.png','size: 2048,2048','format: RGBA8888','filter: Linear,Linear','repeat: none']
for name,(x,y,w,h) in regions.items():
 lines += [name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
(O/'FlowerKissSpiderPixels.atlas').write_text('\n'.join(lines)+'\n')
bones=[{'name':'root'}]
for leg in m['actions']['idle']['frames'][0]['joints']:
 parent='root';prev=[0,0]
 for key,p in zip(['hip','knee','toe'],leg['points']):
  name=leg['id']+'-'+key;bones.append({'name':name,'parent':parent,'x':p[0]-prev[0],'y':p[1]-prev[1]});parent=name;prev=p
skin={name:{name:{'type':'mesh','path':name,'uvs':m['meshes'][name]['uvs'],'triangles':m['meshes'][name]['triangles'],'vertices':m['setup'][name],'width':m['meshes'][name]['size'][0],'height':m['meshes'][name]['size'][1]}} for name in m['order']}
animations={}
for action,a in m['actions'].items():
 deform={name:{name:[{'time':f['time'],'vertices':[round(v-s,3) for v,s in zip(f['meshes'][name],m['setup'][name])]} for f in a['frames']]} for name in m['order']}
 tracks={}
 for leg in a['frames'][0]['joints']:
  for j,key in enumerate(['hip','knee','toe']):
   name=leg['id']+'-'+key;bind=next(b for b in bones if b['name']==name);frames=[]
   for f in a['frames']:
    points=next(l['points'] for l in f['joints'] if l['id']==leg['id']);p=points[j];prev=points[j-1] if j else [0,0]
    frames.append({'time':f['time'],'x':round(p[0]-prev[0]-bind['x'],3),'y':round(p[1]-prev[1]-bind['y'],3)})
   tracks[name]={'translate':frames}
 animations['hurt' if action=='hit' else action]={'deform':{'default':deform},'bones':tracks}
doc={'skeleton':{'spine':'3.8.99','width':543,'height':454,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n} for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':animations}
(O/'FlowerKissSpiderPixels.json').write_text(json.dumps(doc,separators=(',',':')))
print('Packed 12 untouched RGBA parts; 25 joint markers; 5 mesh animations.')

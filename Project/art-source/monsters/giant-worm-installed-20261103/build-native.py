from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parent;O=R/'native-spine';m=json.loads((O/'sampled-meshes.json').read_text())
atlas=Image.new('RGBA',(2048,1024));regions={};x=y=4;row=0
for part in dict.fromkeys(m['meshes'][n]['part']for n in m['order']):
 im=Image.open(R/'parts'/f'{part}.png').convert('RGBA');w,h=im.size
 if x+w+4>2048:x=4;y+=row+8;row=0
 assert y+h+4<=1024
 atlas.paste(im,(x,y));regions[part]=(x,y,w,h);x+=w+8;row=max(row,h)
atlas.save(O/'GiantWorm.png')
lines=['GiantWorm.png','size: 2048,1024','format: RGBA8888','filter: Linear,Linear','repeat: none']
for part,(x,y,w,h)in regions.items():lines += [part,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
(O/'GiantWormPixels.atlas').write_text('\n'.join(lines)+'\n')
parents={**{'body'+str(i):'body'+str(i-1)if i else'root'for i in range(8)},'head':'body7','jaw':'head'}
for i in range(8):parents[f'leg{i}-root']='body'+str([7,6,5,4,3,2,1,0][i]);parents[f'leg{i}-tip']=f'leg{i}-root'
bones=[{'name':'root'}]
for name,parent in parents.items():
 p=m['setupJoints'][name];q=m['setupJoints'].get(parent,[0,0]);bones.append({'name':name,'parent':parent,'x':p[0]-q[0],'y':p[1]-q[1]})
skin={n:{n:{'type':'mesh','path':m['meshes'][n]['part'],'uvs':m['meshes'][n]['uvs'],'triangles':m['meshes'][n]['triangles'],'vertices':m['setup'][n],'width':m['meshes'][n]['size'][0],'height':m['meshes'][n]['size'][1]}}for n in m['order']}
animations={}
for action,a in m['actions'].items():
 deform={n:{n:[{'time':f['time'],'vertices':[round(v-s,3)for v,s in zip(f['meshes'][n],m['setup'][n])]}for f in a['frames']]}for n in m['order']}
 tracks={}
 for bone in bones[1:]:
  name=bone['name'];parent=bone['parent'];frames=[]
  for f in a['frames']:
   p=f['joints'][name];q=f['joints'].get(parent,[0,0]);frames.append({'time':f['time'],'x':round(p[0]-q[0]-bone['x'],3),'y':round(p[1]-q[1]-bone['y'],3)})
  tracks[name]={'translate':frames}
 animations['hurt'if action=='hit'else action]={'deform':{'default':deform},'bones':tracks}
doc={'skeleton':{'spine':'3.8.99','width':436,'height':250,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n}for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':animations}
(O/'GiantWormPixels.json').write_text(json.dumps(doc,separators=(',',':')))
print('Packed 9 original RGBA parts; 27 bones; 5 continuous mesh animations.')

from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parent;O=R/'native-spine';m=json.loads((O/'sampled-meshes.json').read_text())
atlas=Image.new('RGBA',(2048,1024));regions={};x=y=4;row=0
for part in m['meshes']:
 im=Image.open(R/'parts'/f'{part}.png').convert('RGBA');w,h=im.size
 if x+w+4>2048:x=4;y+=row+8;row=0
 assert y+h+4<=1024
 atlas.paste(im,(x,y));regions[part]=(x,y,w,h);x+=w+8;row=max(row,h)
atlas.save(O/'Sheep.png')
lines=['Sheep.png','size: 2048,1024','format: RGBA8888','filter: Linear,Linear','repeat: none']
for part,(x,y,w,h) in regions.items():lines += [part,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
(O/'SheepPixels.atlas').write_text('\n'.join(lines)+'\n')
parents={'body':'root','neck':'body','head':'neck','tail':'body'}
for leg in ['hind-far','fore-far','hind-near','fore-near']:
 parents[leg+'-root']='body';parents[leg+'-knee']=leg+'-root';parents[leg+'-toe']=leg+'-knee'
bones=[{'name':'root'}]
for name,parent in parents.items():
 p=m['setupJoints'][name];q=m['setupJoints'].get(parent,[0,0]);bones.append({'name':name,'parent':parent,'x':p[0]-q[0],'y':p[1]-q[1]})
skin={n:{} for n in m['order']}
for n,mesh in m['meshes'].items():
 slot='head' if n=='head-closed' else n
 skin[slot][n]={'type':'mesh','path':mesh['part'],'uvs':mesh['uvs'],'triangles':mesh['triangles'],'vertices':m['setup'][n],'width':mesh['size'][0],'height':mesh['size'][1]}
animations={}
for action,a in m['actions'].items():
 deform={n:{} for n in m['order']}
 for n in m['meshes']:
  slot='head' if n=='head-closed' else n
  deform[slot][n]=[{'time':f['time'],'vertices':[round(v-s,3) for v,s in zip(f['meshes'][n],m['setup'][n])]} for f in a['frames']]
 tracks={}
 for bone in bones[1:]:
  name,parent=bone['name'],bone['parent'];frames=[]
  for f in a['frames']:
   p=f['joints'][name];q=f['joints'].get(parent,[0,0]);frames.append({'time':f['time'],'x':round(p[0]-q[0]-bone['x'],3),'y':round(p[1]-q[1]-bone['y'],3)})
  tracks[name]={'translate':frames}
 attachments=[];last=None
 for f in a['frames']:
  n='head-closed' if f['closed'] else 'head'
  if n!=last:attachments.append({'time':f['time'],'name':n});last=n
 animations['hurt' if action=='hit' else action]={'deform':{'default':deform},'bones':tracks,'slots':{'head':{'attachment':attachments}}}
assert set(animations)=={'idle','walk','attack','hurt','die'}
doc={'skeleton':{'spine':'3.8.99','width':218,'height':200,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n} for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':animations}
(O/'SheepPixels.json').write_text(json.dumps(doc,separators=(',',':')))
print('Packed original 8 RGBA parts, 17 joint-marker bones, 5 continuous mesh clips, closed-eye attachment.')

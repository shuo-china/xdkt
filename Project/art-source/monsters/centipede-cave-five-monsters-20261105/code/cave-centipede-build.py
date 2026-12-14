"""Pack original RGBA parts and sampled authored motion into Spine 3.8."""
from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parents[1]
S=R.parent/'outputs/centipede-20261103'
O=R/'art-source/monsters/centipede-cave-five-monsters-20261105/centipede'
m=json.loads((O/'sampled-meshes.json').read_text())
atlas=Image.new('RGBA',(2048,2048));regions={};x=y=4;row=0;left=4
for part in ['body']+[p for p in dict.fromkeys(v['part'] for v in m['meshes'].values()) if p!='body']:
    im=Image.open(S/'parts'/f'{part}.png').convert('RGBA');w,h=im.size
    if x+w+4>2048:x=left;y+=row+8;row=0
    assert y+h+4<=2048
    atlas.paste(im,(x,y));regions[part]=(x,y,w,h);x+=w+8;row=max(row,h)
    if part=='body':left=x;row=0
atlas.save(O/'Centipede.png')
lines=['Centipede.png','size: 2048,2048','format: RGBA8888','filter: Linear,Linear','repeat: none']
for name,(x,y,w,h) in regions.items():
    lines += [name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
(O/'CentipedePixels.atlas').write_text('\n'.join(lines)+'\n')
# Meshes preserve the established deform renderer. Bones mark the authored joints.
bones=[{'name':'root'}]+[{'name':n,'parent':'root','x':p[0],'y':p[1]} for n,p in m['setupJoints'].items()]
skin={n:{n:{'type':'mesh','path':m['meshes'][n]['part'],'uvs':m['meshes'][n]['uvs'],'triangles':m['meshes'][n]['triangles'],'vertices':m['setup'][n],'width':m['meshes'][n]['size'][0],'height':m['meshes'][n]['size'][1]}} for n in m['order']}
animations={}
for name,a in m['actions'].items():
    deform={n:{n:[{'time':f['time'],'vertices':[round(v-s,3) for v,s in zip(f['meshes'][n],m['setup'][n])]} for f in a['frames']]} for n in m['order']}
    tracks={b['name']:{'translate':[{'time':f['time'],'x':round(f['joints'][b['name']][0]-b['x'],3),'y':round(f['joints'][b['name']][1]-b['y'],3)} for f in a['frames']]} for b in bones[1:]}
    animations['hurt' if name=='hit' else name]={'deform':{'default':deform},'bones':tracks}
doc={'skeleton':{'spine':'3.8.99','width':255,'height':487,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n} for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':animations}
(O/'CentipedePixels.json').write_text(json.dumps(doc,separators=(',',':')))
(O/'atlas-regions.json').write_text(json.dumps(regions,indent=2))
print('Spine:',len(bones),'bones,',len(regions),'unaltered RGBA parts, 5 actions')

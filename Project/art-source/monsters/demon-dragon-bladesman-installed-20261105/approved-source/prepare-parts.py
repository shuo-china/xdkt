from pathlib import Path
from PIL import Image
import json,hashlib
R=Path(__file__).resolve().parent
(R/'revisions').mkdir(exist_ok=True)
im=Image.open(R/'parts-generated.png').convert('RGBA')
specs=[('head',(0,0,465,415)),('torso_initial',(465,0,885,415)),('near_arm',(885,0,1312,415)),('far_arm',(0,415,465,790)),('near_leg',(465,415,880,790)),('far_leg',(880,415,1312,790)),('near_shoulder',(0,790,465,1199)),('far_shoulder',(465,790,820,1199)),('weapon',(820,790,1312,1199))]
parts={}
for name,box in specs:
    cut=im.crop(box);b=cut.getchannel('A').point(lambda x:255 if x>8 else 0).getbbox()
    if not b:raise ValueError(name)
    b=(max(0,b[0]-2),max(0,b[1]-2),min(cut.width,b[2]+2),min(cut.height,b[3]+2));cut=cut.crop(b)
    crop=[box[0]+b[0],box[1]+b[1],box[0]+b[2],box[1]+b[3]]
    cut.save(R/'revisions'/'torso-initial.png' if name=='torso_initial' else R/'parts'/f'{name}.png')
    parts[name]={'file':f'parts/{name}.png','source':'parts-generated.png','sourceCrop':crop,'width':cut.width,'height':cut.height}
torso=Image.open(R/'torso-generated.png').convert('RGBA');b=torso.getchannel('A').point(lambda x:255 if x>8 else 0).getbbox();b=(b[0]-2,b[1]-2,b[2]+2,b[3]+2);torso=torso.crop(b);torso.save(R/'parts/torso.png')
parts['torso']={'file':'parts/torso.png','source':'torso-generated.png','sourceCrop':list(b),'width':torso.width,'height':torso.height}
del parts['torso_initial']
width=2048;x=y=4;rowh=0
for name,p in parts.items():
    if x+p['width']+4>width:x=4;y+=rowh+8;rowh=0
    p['atlas']=[x,y,p['width'],p['height']];x+=p['width']+8;rowh=max(rowh,p['height'])
height=y+rowh+4;atlas=Image.new('RGBA',(width,height));lines=['DemonDragonBladesman.png',f'size: {width},{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for name,p in parts.items():
    src=Image.open(R/p['file']).convert('RGBA');x,y,w,h=p['atlas'];atlas.paste(src,(x,y))
    p['sha256']=hashlib.sha256((R/p['file']).read_bytes()).hexdigest()
    lines.extend([name,'  rotate: false',f'  xy: {x},{y}',f'  size: {w},{h}',f'  orig: {w},{h}','  offset: 0,0','  index: -1'])
atlas.save(R/'DemonDragonBladesman.png');(R/'DemonDragonBladesman.atlas').write_text('\n'.join(lines)+'\n',encoding='utf-8')
(R/'parts-crops.json').write_text(json.dumps(parts,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({n:[p['width'],p['height']] for n,p in parts.items()}))

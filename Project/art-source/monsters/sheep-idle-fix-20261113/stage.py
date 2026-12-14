from pathlib import Path
import json,copy,re,hashlib,numpy as np
from PIL import Image
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\sheep-idle-fix-20261113');S=O/'staged';S.mkdir(exist_ok=True);R=P/'assets/resources/spine/sheep-frames';BASE='SheepFrames';prev=Path(r'E:\game\outputs\sheep-video-install-20261113');read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();sk=read(R/(BASE+'Pixels.json'));old=copy.deepcopy(sk);at=sk['skins'][0]['attachments']['frame'];anchorAt=copy.deepcopy(at['idle_00']);atlas=Image.open(R/(BASE+'.png'));tiles={};oldidle=[]
for m in re.finditer(r'(?m)^([a-z]+_\d+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',(R/(BASE+'Pixels.atlas')).read_text()):
 n,x,y,w,h=m.groups();x,y,w,h=map(int,[x,y,w,h]);im=atlas.crop((x,y,x+w,y+h));
 if n.startswith('idle_'):oldidle.append(im)
 else:tiles[n]=im
for n in list(at):
 if n.startswith('idle_'):del at[n]
b=read(prev/'keyed-info.json')['idle']['bounds'][0];factor=94/(b[3]-b[1]);ax=(b[0]+b[2])/2;ay=b[3];affine=(1/factor,0,ax-80/factor,0,1/factor,ay-110/factor);timeline=[];frames=[]
for j,ix in enumerate(range(9,60)):
 im=Image.open(prev/'keyed/idle'/('%03d.png'%ix));f=im.transform((160,128),Image.Transform.AFFINE,affine,Image.Resampling.BICUBIC);n='idle_%02d'%j;tiles[n]=f;at[n]={**anchorAt,'path':n};timeline.append({'time':round(j/24,8),'name':n});frames.append(f);f.save(S/(n+'.png'))
timeline.append({'time':2.125,'name':'idle_00'});sk['animations']['idle']={'slots':{'frame':{'attachment':timeline}}}
for a in ['move','attack','die']:assert sk['animations'][a]==old['animations'][a]
for n in old['skins'][0]['attachments']['frame']:
 if not n.startswith('idle_'):assert at[n]==old['skins'][0]['attachments']['frame'][n]
x=y=h=0;pos={};width=1024
for n,im in sorted(tiles.items(),key=lambda z:-z[1].height):
 if x+im.width>width:y+=h;x=0;h=0
 pos[n]=(x,y);x+=im.width;h=max(h,im.height)
height=1<<(y+h-1).bit_length();out=Image.new('RGBA',(width,height));lines=['',BASE+'.png',f'size: {width},{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];out.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
out.save(S/(BASE+'.png'));(S/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');(S/(BASE+'Pixels.json')).write_text(json.dumps(sk,indent=2));
def diffs(fs):
 arr=[np.array(f).astype(float) for f in fs]; return [float(np.abs(arr[(i+1)%len(arr)]-a).mean()) for i,a in enumerate(arr)]
d=diffs(frames);od=diffs(oldidle);report={'count':51,'fps':24,'duration':2.125,'sourceFrames':[9,59],'constantAffine':affine,'oldFps':12/2.125,'oldChanges':od,'newChanges':d,'nonIdleUnchanged':True,'sourceHashes':{p.name:sha(p) for p in R.iterdir() if p.suffix in ['.png','.atlas','.json']}};(S/'report.json').write_text(json.dumps(report,indent=2));print('new max',max(d),'old max',max(od),'seam',d[-1],'atlas',out.size)
previews=[]
for i,f in enumerate(frames):
 bg=Image.new('RGB',(640,256),'#45505a');a=oldidle[min(11,int(i/51*12))].resize((320,256));z=f.resize((320,256));bg.paste(a,(0,0),a);bg.paste(z,(320,0),z);previews.append(bg)
previews[0].save(O/'before-after.gif',save_all=True,append_images=previews[1:],duration=42,loop=0)

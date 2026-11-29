from pathlib import Path
from PIL import Image,ImageDraw
import json,copy,re
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\blood-zombie-video-install-20261113');S=O/'staged';S.mkdir(exist_ok=True);R=P/'assets/resources/spine/blood-zombie-frames'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sk=read(R/'BloodZombieFramesPixels.json');atlas=Image.open(R/'BloodZombieFrames.png').convert('RGBA');tiles={};at=sk['skins'][0]['attachments']['frame'];old=copy.deepcopy(sk)
for m in re.finditer(r'(\w+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',(R/'BloodZombieFramesPixels.atlas').read_text()):
 n=m[1];x,y,w,h=map(int,m.groups()[1:]);
 if n.startswith('die_'):tiles[n]=atlas.crop((x,y,x+w,y+h))
for n in list(at):
 if not n.startswith('die_'):del at[n]
choices={'idle':{'indices':[0,9,18,27,36,45,54,63,72,81,90,100],'times':[i*107/24/12 for i in range(12)],'duration':107/24},'move':{'indices':[0,2,5,7,9,12,14,16,19,21,23,26],'times':[i*27/24/12 for i in range(12)],'duration':27/24},'attack':{'indices':[0,42,46,49,53,75,77,79,84,89,93,106],'times':[0,.07,.13,.20,.26,.32,.36,.4,.46,.56,.69,.79],'duration':.8}}
W=464;H=464;anchor=(232,448);factor=288/368;contact=Image.new('RGB',(1392,1392),'#58616a');d=ImageDraw.Draw(contact)
for row,(a,c) in enumerate(choices.items()):
 keys=[]
 for i,ix in enumerate(c['indices']):
  im=Image.open(O/'keyed'/a/f'{ix:03d}.png');b=im.getbbox();cut=im.crop(b).resize((round((b[2]-b[0])*factor),round((b[3]-b[1])*factor)),Image.Resampling.LANCZOS).transpose(Image.Transpose.FLIP_LEFT_RIGHT);fr=Image.new('RGBA',(W,H));ground=658 if a=='idle' else 656;pos=(round(anchor[0]-(b[2]-680)*factor),round(anchor[1]+(b[1]-ground)*factor));assert min(pos)>=0 and pos[0]+cut.width<=W and pos[1]+cut.height<=H,(a,i,pos,cut.size);fr.alpha_composite(cut,pos);n=f'{a}_{i:02d}';tiles[n]=fr;fr.save(S/(n+'.png'));at[n]={'type':'region','path':n,'x':old['skins'][0]['attachments']['frame']['die_00']['x'],'y':(anchor[1]-H/2)*2,'width':W*2,'height':H*2};keys.append({'time':round(c['times'][i],6),'name':n})
  if i%4==0:mini=fr.resize((464,464));contact.paste(mini,((i//4)*464,row*464),mini)
 keys.append({'time':c['duration'],'name':keys[0 if a!='attack' else -1]['name']});sk['animations'][a]={'slots':{'frame':{'attachment':keys}}}
assert sk['animations']['die']==old['animations']['die']
for n,v in old['skins'][0]['attachments']['frame'].items():
 if n.startswith('die_'):assert at[n]==v
# Trim only transparent canvas; encode crop offset in attachment position.
for n,im in list(tiles.items()):
 if n.startswith('die_'):continue
 l,t,r,b=im.getbbox();l=max(0,l-2);t=max(0,t-2);r=min(W,r+2);b=min(H,b+2);tiles[n]=im.crop((l,t,r,b));v=at[n];v['x']+=((l+r)/2-W/2)*2;v['y']+=(H/2-(t+b)/2)*2;v['width']=(r-l)*2;v['height']=(b-t)*2
# Packed regions preserve death exact RGBA; padding transparent.
width=2048;x=y=rh=0;positions={}
for n,im in tiles.items():
 if x+im.width+4>width:y+=rh;rh=0;x=0
 positions[n]=(x+2,y+2);x+=im.width+4;rh=max(rh,im.height+4)
height=y+rh;out=Image.new('RGBA',(width,height));lines=['','BloodZombieFrames.png',f'size: {width},{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=positions[n];out.paste(im,(x,y));lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
out.save(S/'BloodZombieFrames.png');(S/'BloodZombieFramesPixels.atlas').write_text('\n'.join(lines)+'\n');(S/'BloodZombieFramesPixels.json').write_text(json.dumps(sk,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');(O/'choices.json').write_text(json.dumps(choices,indent=2));contact.save(O/'staged-contact.jpg');print({'atlas':[width,height],'factor':factor,'bodyTexture':288,'bodyLegend':144,'deathUnchanged':True})

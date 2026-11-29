from pathlib import Path
import json,copy,re,hashlib,math
from PIL import Image,ImageDraw
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\sheep-video-install-20261113');R=P/'assets/resources/spine/sheep-frames';S=O/'staged';S.mkdir(exist_ok=True);BASE='SheepFrames'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
sk=read(R/(BASE+'Pixels.json'));old=copy.deepcopy(sk);at=sk['skins'][0]['attachments']['frame'];oldat=copy.deepcopy(at);atlas=Image.open(R/(BASE+'.png'));tiles={}
for m in re.finditer(r'(?m)^([a-z]+_\d+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',(R/(BASE+'Pixels.atlas')).read_text()):
 n,x,y,w,h=m.groups();x,y,w,h=map(int,[x,y,w,h]);
 if n.startswith('die_'):tiles[n]=atlas.crop((x,y,x+w,y+h))
for n in list(at):
 if not n.startswith('die_'):del at[n]
info=read(O/'keyed-info.json');choices=read(O/'choices.json');report={};contact=Image.new('RGB',(768,768),'#45505a');draw=ImageDraw.Draw(contact)
for row,(action,spec) in enumerate(choices.items()):
 b=info[action]['bounds'][0];factor=94/(b[3]-b[1]);anchor=((b[0]+b[2])/2,b[3]); timeline=[];frames=[]
 for i,ix in enumerate(spec['indices']):
  im=Image.open(O/'keyed'/action/('%03d.png'%ix));crop=im.getbbox();cut=im.crop(crop).resize((round((crop[2]-crop[0])*factor),round((crop[3]-crop[1])*factor)),Image.Resampling.LANCZOS);frame=Image.new('RGBA',(160,128));pos=(round(80+(crop[0]-anchor[0])*factor),round(110+(crop[1]-anchor[1])*factor));assert pos[0]>=0 and pos[1]>=0 and pos[0]+cut.width<160 and pos[1]+cut.height<128;frame.alpha_composite(cut,pos);name=action+'_%02d'%i;tiles[name]=frame;frame.save(S/(name+'.png'));at[name]={'type':'region','path':name,'x':oldat['die_00']['x'],'y':92,'width':320,'height':256};timeline.append({'time':spec['times'][i],'name':name});frames.append(frame)
  if i<12:contact.paste(frame,(i%4*192+16,row*256+i//4*80+10),frame)
 timeline.append({'time':spec['duration'],'name':timeline[0 if action in ['idle','move'] else -1]['name']});sk['animations'][action]={'slots':{'frame':{'attachment':timeline}}};report[action]={'indices':spec['indices'],'times':spec['times'],'duration':spec['duration'],'scale':factor,'fixedSourceAnchor':anchor,'count':len(frames)}
 # native preview: exact game-duration frames, no morphing or synthesized art.
 rgb=[]
 for f in frames:
  bg=Image.new('RGBA',f.size,'#45505a');bg.alpha_composite(f);rgb.append(bg.convert('RGB'))
 durations=[round(1000*((spec['times']+[spec['duration']])[i+1]-spec['times'][i])) for i in range(len(frames))];rgb[0].save(O/(action+'.gif'),save_all=True,append_images=rgb[1:],duration=durations,loop=0)
assert sk['animations']['die']==old['animations']['die'] and all(at[n]==oldat[n] for n in at if n.startswith('die_')) and 'hurt' not in sk['animations']
x=y=h=0;positions={};width=1024
for n,im in sorted(tiles.items(),key=lambda t:-t[1].height):
 if x+im.width>width:y+=h;x=0;h=0
 positions[n]=(x,y);x+=im.width;h=max(h,im.height)
height=1<<(y+h-1).bit_length();out=Image.new('RGBA',(width,height));lines=['',BASE+'.png',f'size: {width},{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=positions[n];out.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
out.save(S/(BASE+'.png'));(S/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');(S/(BASE+'Pixels.json')).write_text(json.dumps(sk,indent=2));contact.save(O/'contact.png');report.update(deathPreserved=True,noHurt=True,pixelToWorld=2,referenceHeight=47,textureStandingHeight=94,worldStandingHeight=188,sourceHashes={p.name:sha(p) for p in R.iterdir() if p.suffix in ['.png','.json','.atlas']});(S/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))

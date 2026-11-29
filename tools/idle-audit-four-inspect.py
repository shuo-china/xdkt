from pathlib import Path
import json,re
from PIL import Image,ImageDraw
P=Path('.');A=json.loads((P/'art-source/monsters/frame-animation-active.json').read_text('utf-8'));O=P/'reports/idle-audit-four-20261113';O.mkdir(exist_ok=True)
for mid in ['zumaGuardian','zumaStatue','orc','demonDragonBruiser']:
 directory=P/'assets/resources'/Path(A['monsters'][mid]['skeleton']).parent; sk=json.loads(next(directory.glob('*Pixels.json')).read_text('utf-8'));text=next(directory.glob('*.atlas')).read_text(); regions={};page=None;lines=text.splitlines()
 for i,line in enumerate(lines):
  if line.endswith('.png') and not line.startswith(' '):page=directory/line
  if line and not line.startswith(' ') and ':' not in line and not line.endswith('.png') and i+1<len(lines) and lines[i+1].startswith(' '):
   prop={};j=i+1
   while j<len(lines) and lines[j].startswith(' '):
    k,v=lines[j].strip().split(':',1);prop[k]=v.strip();j+=1
   regions[line]=(page,prop)
 at=sk['skins'][0]['attachments']['frame'];keys=sk['animations']['idle']['slots']['frame']['attachment'];names=list(dict.fromkeys(x['name'] for x in keys));out=O/mid;out.mkdir(exist_ok=True);ims=[]
 for n in names:
  a=at[n];page,p=regions[a['path']];xy=tuple(map(int,p['xy'].split(',')));sz=tuple(map(int,p['size'].split(',')));orig=tuple(map(int,p['orig'].split(',')));off=tuple(map(int,p['offset'].split(',')));assert p['rotate']=='false';im=Image.new('RGBA',orig);im.paste(Image.open(page).convert('RGBA').crop((*xy,xy[0]+sz[0],xy[1]+sz[1])),(off[0],orig[1]-off[1]-sz[1]));im.save(out/(n+'.png'));ims.append(im)
 boxes=[im.getbbox() for im in ims];bbox=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes));w,h=bbox[2]-bbox[0],bbox[3]-bbox[1];factor=min(260/w,240/h);cw,ch=round(w*factor)+15,round(h*factor)+30;contact=Image.new('RGB',(cw*min(6,len(names)),ch*((len(names)+5)//6)),'#555555');draw=ImageDraw.Draw(contact)
 for i,im in enumerate(ims):
  v=im.crop(bbox).resize((round(w*factor),round(h*factor)));x=i%6*cw;y=i//6*ch;contact.paste(v,(x,y+25),v);draw.text((x,y),names[i],fill='white')
 contact.save(out/'contact.png');(out/'info.json').write_text(json.dumps({'mid':mid,'directory':str(directory),'names':names,'regions':at,'bbox':bbox,'imageSize':ims[0].size,'duration':keys[-1]['time']},indent=2));print(mid,len(names),ims[0].size,bbox,[(n,at[n]['x'],at[n]['y']) for n in names])

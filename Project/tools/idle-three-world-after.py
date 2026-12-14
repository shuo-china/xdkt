from pathlib import Path
import json
from PIL import Image,ImageDraw
O=Path('reports/idle-three-recheck-20261113/after')
for id in ['evilCentipede','scorpion','corpseKing']:
 m=json.loads((O/id/'meta.json').read_text()); out=Image.new('RGB',(1200,600),'#777777'); dr=ImageDraw.Draw(out)
 for i,(k,v) in enumerate(m.items()):
  im=Image.open(O/id/(k+'.png'));w,h=im.size;a=v['attachment'];x=round(150+a['x']/2-w/2);y=round(185-a['y']/2-h/2);can=Image.new('RGBA',(300,200));can.paste(im,(x,y));can.save(O/id/(k+'-world.png'));out.paste(can,(i%4*300,i//4*200),can);dr.text((i%4*300,i//4*200),k,fill='white');dr.line((i%4*300,i//4*200+185,i%4*300+300,i//4*200+185),fill='red')
 out.save(O/id/'world.jpg')


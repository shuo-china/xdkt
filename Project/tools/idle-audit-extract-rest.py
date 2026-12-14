from pathlib import Path
import json,re
from PIL import Image,ImageDraw
P=Path(r'E:\game\Project');O=P/'reports/idle-audit-20261113';O.mkdir(exist_ok=True);active=json.loads((P/'art-source/monsters/frame-animation-active.json').read_text('utf-8-sig'))['monsters']
for id in ['redBoar','magicDragonLord','niumoKing','scorpionSnake','demonDragonBladesman']:
 m=active[id];f=next(P/k for k in m['files'] if k.endswith('.json'));d=json.loads(f.read_text());atlas=f.with_suffix('.atlas');at=atlas.read_text();page=Image.open(atlas.parent/at.strip().splitlines()[0]);names=[x['name'] for x in d['animations']['idle']['slots']['frame']['attachment']];names=list(dict.fromkeys(names));b=O/id;b.mkdir(exist_ok=True);meta={};out=Image.new('RGB',(1200,900),'#777777');dr=ImageDraw.Draw(out)
 for i,k in enumerate(names):
  ma=re.search(r'\n'+re.escape(d['skins'][0]['attachments']['frame'][k].get('path',k))+r'\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)\n  orig: (\d+), (\d+)\n  offset: (\d+), (\d+)',at);assert ma,k
  pages=list(re.finditer(r'([^\n]+\.png)\nsize:',at[:ma.start()]));page=Image.open(atlas.parent/pages[-1][1].strip());x,y,w,h,ow,oh,ox,oy=map(int,ma.groups());a=Image.new('RGBA',(ow,oh));a.paste(page.crop((x,y,x+w,y+h)),(ox,oh-oy-h));a.save(b/(k+'.png'));meta[k]={'size':[ow,oh],'bbox':a.getbbox(),'attachment':d['skins'][0]['attachments']['frame'][k]};a.thumbnail((300,225));out.paste(a,(i%4*300,i//4*225),a);dr.text((i%4*300,i//4*225),k,fill='white')
 out.save(b/'contact.jpg');(b/'meta.json').write_text(json.dumps(meta,indent=2));print(id,f,[(k,v['bbox']) for k,v in meta.items()])


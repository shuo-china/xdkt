import json,sys
from pathlib import Path
from PIL import Image
p=Path('art-source/monsters/frames-batch-20261110')/sys.argv[1];cfg=json.loads((p/'config.json').read_text());a=Image.open(p/'generated-sheet.png').getchannel('A').point(lambda x:255 if x>8 else 0)
yb=[0]
for k in range(1,5):
 cand=[y for y in range(k*229-25,k*229+25) if all(a.getpixel((x,yy))==0 for yy in (y-1,y,y+1) for x in range(1374))];yb.append(min(cand,key=lambda y:abs(y-k*229)))
yb.append(1145)
xb={}
for y in range(5):
 b=[0]
 for k in range(1,6):
  cand=[x for x in range(k*229-30,k*229+30) if all(a.getpixel((xx,j))==0 for xx in (x-1,x,x+1) for j in range(yb[y],yb[y+1]))];b.append(min(cand,key=lambda x:abs(x-k*229)))
 b.append(1374);xb[y]=b
cfg.update(cellSize=288,groundY=249)
for spec in cfg['actions'].values():
 for f in spec['frames']:
  x,y=f['crop'][0]//229,f['crop'][1]//229;b=xb[y];f['crop']=[b[x],yb[y],b[x+1],yb[y+1]];f['position']=[29+b[x]-x*229,29+yb[y]-y*229]
(p/'config.json').write_text(json.dumps(cfg,indent=2))

from pathlib import Path
import json,math
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];Q=R/'reports/woma-forest-natural-integration-20261114';folder=Q/'gpu-environment-final';pages=Q/'inspection-pages-final';pages.mkdir(exist_ok=True)
doc=json.loads((folder/'coverage.json').read_text('utf8'));points=doc['points'];w,h=Image.open(folder/points[0]['file']).size;top=80;bottom=70;ch=h-top-bottom
for page in range(math.ceil(len(points)/8)):
 im=Image.new('RGB',(w*4,(ch+24)*2),'#293c25');draw=ImageDraw.Draw(im)
 for i,p in enumerate(points[page*8:(page+1)*8]):
  x=i%4*w;y=i//4*(ch+24);piece=Image.open(folder/p['file']).convert('RGB').crop((0,top,w,h-bottom));im.paste(piece,(x,y+24));draw.text((x+4,y+4),f"{p['row']},{p['col']} world ({p['x']},{p['y']})",fill='white')
 im.save(pages/f'page-{page+1:02d}.jpg',quality=97)
print(json.dumps({'pages':math.ceil(len(points)/8),'gameplayViews':len(points),'nativePixelsResized':False,'perViewCrop':[0,top,w,h-bottom]}))

from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json
p=Path(__file__).parent
items=[i for i in json.loads((p/'inventory-original.json').read_text(encoding='utf-8'))['items'] if i['kind'] in ('weapon','necklace')]
report=[]
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',19)
for kind in ('weapon','necklace'):
 group=[i for i in items if i['kind']==kind]
 cols=6; cell=220; rows=(len(group)+cols-1)//cols
 sheet=Image.new('RGB',(cols*cell,rows*246),(39,46,58)); draw=ImageDraw.Draw(sheet)
 for j,i in enumerate(group):
  im=Image.open(p/(i['id']+'-source.png')).convert('RGBA'); a=im.getchannel('A'); box=a.getbbox(); w,h=im.size
  edge=max(a.crop((0,0,w,1)).getextrema()[1],a.crop((0,h-1,w,h)).getextrema()[1],a.crop((0,0,1,h)).getextrema()[1],a.crop((w-1,0,w,h)).getextrema()[1])
  report.append({'id':i['id'],'name':i['name'],'size':im.size,'mode':im.mode,'alpha_extrema':a.getextrema(),'alpha_bbox':box,'outer_edge_max_alpha':edge,'source':i['id']+'-source.png','prompt':i['id']+'-prompt.txt'})
  thumb=im.copy(); thumb.thumbnail((210,210),Image.Resampling.LANCZOS); x=(j%cols)*cell+(cell-thumb.width)//2;y=(j//cols)*246+5
  sheet.paste(thumb,(x,y),thumb);draw.text(((j%cols)*cell+8,(j//cols)*246+218),i['name'],font=font,fill=(235,238,241))
 sheet.save(p/(kind+'-redesign-preview.jpg'),quality=95)
(p/'weapons-necklaces-qa.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'count':len(report),'transparent':sum(r['alpha_extrema']==(0,255) for r in report),'edge_clear':sum(r['outer_edge_max_alpha']==0 for r in report),'sizes':list(set(str(r['size']) for r in report))}))

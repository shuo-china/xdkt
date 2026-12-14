from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json
p=Path(__file__).parent
items=json.loads((p/'inventory-original.json').read_text(encoding='utf8'))['items']
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
checks=[]
for i in items:
 im=Image.open(p/'final'/(i['id']+'.png'));a=im.getchannel('A');box=a.getbbox();w,h=im.size
 edge=max(a.crop((0,0,w,1)).getextrema()[1],a.crop((0,h-1,w,h)).getextrema()[1],a.crop((0,0,1,h)).getextrema()[1],a.crop((w-1,0,w,h)).getextrema()[1])
 checks.append({'id':i['id'],'name':i['name'],'size':im.size,'mode':im.mode,'alpha_bbox':box,'outer_edge_max_alpha':edge,'margin_min':min(box[0],box[1],w-box[2],h-box[3])})
for kind in ('weapon','outfit','bracelet','ring','necklace'):
 group=[i for i in items if i['kind']==kind]
 for mode in ('black','color'):
  cols=6;cw=240;ch=278;out=Image.new('RGB',(cols*cw,((len(group)+cols-1)//cols)*ch),(16,18,22));d=ImageDraw.Draw(out)
  for j,i in enumerate(group):
   bg=(0,0,0) if mode=='black' else [(110,24,144),(0,100,114),(200,140,24)][j%3]
   x=(j%cols)*cw;y=(j//cols)*ch;d.rectangle((x,y,x+cw,y+ch-1),fill=bg)
   im=Image.open(p/'final'/(i['id']+'.png')).convert('RGBA');big=im.resize((200,200),Image.Resampling.LANCZOS);out.paste(big,(x+20,y),big)
   small=im.resize((64,64),Image.Resampling.LANCZOS);out.paste(small,(x+6,y+205),small);d.text((x+76,y+225),i['name'],font=font,fill=(240,240,240))
  out.save(p/('qa-final-'+kind+'-'+mode+'.jpg'),quality=96)
(p/'qa-final-independent.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'count':len(checks),'all_512_rgba':all(i['size']==(512,512) and i['mode']=='RGBA' for i in checks),'all_edges_clear':all(i['outer_edge_max_alpha']==0 for i in checks),'min_margin':min(i['margin_min'] for i in checks)}))

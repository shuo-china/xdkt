"""Normalize reference and actual Cocos screenshots for visual QA only; never alter runtime art."""
from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1]
REPORT=ROOT/'reports/equipment-detail-faithful-20261104'
source=Image.open(ROOT/'art-source/ui/equipment-detail-faithful-20261104/reference/accepted-layout.png').convert('RGB')
actual=Image.open(REPORT/'iab-390x844-six-attributes.png').convert('RGB')
b=json.loads((REPORT/'popup-bounds.json').read_text(encoding='utf-8'))
box=tuple(round(v) for v in [b['x'],b['y'],b['x']+b['width'],b['y']+b['height']])
left=source.crop((28,82,1094,1275));right=actual.crop(box)
width=500;height=round(width*1193/1066)
canvas=Image.new('RGB',(1060,height+132),'#302117');d=ImageDraw.Draw(canvas)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
d.text((20,14),'已确认版式（历史稿）',font=font,fill='#f4dfb8')
d.text((540,14),'Project 实机 · 右上角已清空',font=font,fill='#f4dfb8')
canvas.paste(left.resize((width,height),Image.Resampling.LANCZOS),(20,54))
canvas.paste(right.resize((width,height),Image.Resampling.LANCZOS),(540,54))
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
d.text((20,height+68),'同一组展示样例；攻速按现有战士规则显示为点数。样例未写入装备或战斗数据。',font=small,fill='#e9d3ad')
d.text((20,height+95),'对照仅用于检查版式、对齐与颜色；正式详情读取当前装备的真实属性。',font=small,fill='#e9d3ad')
canvas.save(REPORT/'reference-implementation-comparison.png')
screens=[('320×568',REPORT/'iab-320x568-six-attributes.png'),('390×844',REPORT/'iab-390x844-six-attributes.png'),('1280×900',REPORT/'iab-1280x900-six-attributes.png')]
contact=Image.new('RGB',(1190,650),'#302117');draw=ImageDraw.Draw(contact)
x=16
for title,path in screens:
    im=Image.open(path).convert('RGB');scale=min(560/im.height,(660 if im.width>1000 else 270)/im.width)
    im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS)
    draw.text((x,12),title,font=font,fill='#f4dfb8');contact.paste(im,(x,52));x+=im.width+22
contact.save(REPORT/'responsive-contact.png')
print('Saved same-component reference/render comparison and responsive screenshot contact sheet')

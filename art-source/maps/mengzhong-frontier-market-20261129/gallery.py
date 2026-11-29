"""Create the review contact sheets from the final published game captures."""
from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont

HERE=Path(__file__).resolve().parent
OUT=HERE.parents[3]/"outputs"/HERE.name
FONT="C:/Windows/Fonts/msyh.ttc"
CASES=[("strengthen","强化铁匠"),("weapons","武器商人"),("tailor","服装商人"),("jeweller","首饰商人"),
       ("membership","会员使者"),("recycle","回收商人"),("bloodstone","血石升级师"),
       ("ambient-neighbours","公告板旁 · 两位居民"),("ambient-angler","南池 · 垂钓"),
       ("ambient-hens","西侧草地 · 喂鸡"),("ambient-supplies","铁匠铺旁 · 理货")]
def card(name,items,cols):
    width,height=388,378
    rows=(len(items)+cols-1)//cols
    canvas=Image.new("RGB",(width*cols,height*rows),"#eee9dd")
    font=ImageFont.truetype(FONT,20)
    live=next(view for view in json.loads((OUT/"browser.json").read_text()) if view["width"]==390)
    bounds={s["route"]:s["crop"] for s in live["services"] if "crop" in s}
    bounds.update({s["name"]:s["crop"] for s in live["residents"]})
    for i,(key,title) in enumerate(items):
        im=Image.open(OUT/("game-"+key+"-390.png")).convert("RGB")
        ratio=im.width/live["width"]
        l,t,r,b=bounds[key];pad=16
        im=im.crop((max(0,round((l-pad)*ratio)),max(0,round((t-pad)*ratio)),
                    min(im.width,round((r+pad)*ratio)),min(im.height,round((b+pad)*ratio))))
        fit=min((width-12)/im.width,(height-39)/im.height)
        im=im.resize((round(im.width*fit),round(im.height*fit)),Image.Resampling.LANCZOS)
        im.thumbnail((width-12,height-39),Image.Resampling.LANCZOS)
        x=(i%cols)*width;y=(i//cols)*height
        canvas.paste(im,(x+(width-im.width)//2,y+31))
        ImageDraw.Draw(canvas).text((x+12,y+3),title,font=font,fill="#473a32")
    canvas.save(OUT/name,quality=94)
card("service-npcs-live.jpg",CASES[:7],4)
card("town-life-live.jpg",CASES[7:],2)
labels=[("before-390.png","原城镇"),("arrival-390.png","边关驿市 · 游戏实拍")]
canvas=Image.new("RGB",(780,888),"#eee9dd");draw=ImageDraw.Draw(canvas)
for i,(name,title) in enumerate(labels):
    pic=Image.open(OUT/name).convert("RGB");pic.thumbnail((390,844),Image.Resampling.LANCZOS)
    canvas.paste(pic,(390*i,44));draw.text((390*i+12,6),title,font=ImageFont.truetype(FONT,21),fill="#473a32")
canvas.save(OUT/"before-after-live.jpg",quality=94)
canvas=Image.new("RGB",(1016,654),"#eee9dd");draw=ImageDraw.Draw(canvas)
titlefont=ImageFont.truetype(FONT,21)
arrival=Image.open(OUT/"arrival-390.png").convert("RGB")
arrival=arrival.crop((0,55,780,1033)).resize((490,615),Image.Resampling.LANCZOS)
canvas.paste(arrival,(6,34));draw.text((12,4),"传送石与铁匠铺",font=titlefont,fill="#473a32")
live=next(v for v in json.loads((OUT/"browser.json").read_text()) if v["width"]==390)
visible={s["route"]:s["crop"] for s in live["services"] if "crop" in s}
visible.update({s["name"]:s["crop"] for s in live["residents"]})
for i,(key,title) in enumerate([("weapons","武器商人"),("ambient-hens","喂鸡"),("ambient-angler","垂钓")]):
    y=i*218
    draw.text((510,y+4),title,font=titlefont,fill="#473a32")
    l,t,r,b=visible[key];cx,cy=l/2+r/2,t/2+b/2
    ph=max(73,(b-t)*1.07);pw=ph*495/179
    scene=Image.open(OUT/("game-"+key+"-390.png")).convert("RGB")
    cx=min(390-pw/2,max(pw/2,cx));cy=min(844-ph/2,max(ph/2,cy))
    region=scene.crop(tuple(round(v*2) for v in (cx-pw/2,cy-ph/2,cx+pw/2,cy+ph/2)))
    canvas.paste(region.resize((495,179),Image.Resampling.LANCZOS),(512,y+34))
canvas.save(OUT/"frontier-gameplay.jpg",quality=94)

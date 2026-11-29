"""Assemble crops from the real 390 CSS-pixel game camera."""
from PIL import Image,ImageDraw,ImageFont
from art import OUT

scenes = [
    ("portal", (70,447,680,1119), "十字路口 · 传送石"),
    ("noticeboard-front", (4,530,614,1202), "公告板 · 石座与木柱"),
    ("tailor", (0,425,610,1097), "裁缝铺 · 围栏与院门"),
    ("south-pond-south", (79,532,689,1204), "南池 · 岸线与城墙转角")
]
sheet = Image.new("RGB",(1024,1200),"#efe6ce")
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc",22)
for i,(key,box,label) in enumerate(scenes):
    crop=Image.open(OUT/("game-390-"+key+".png")).crop(box)
    x,y=i%2*512,i//2*600
    sheet.paste(crop.resize((512,564),Image.Resampling.LANCZOS),(x,y))
    draw.text((x+15,y+568),label,font=font,fill="#4a3425")
sheet.save(OUT/"game-details.jpg",quality=93)

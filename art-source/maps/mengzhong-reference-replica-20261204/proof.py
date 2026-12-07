"""Replay the game asset list for a registered design-size overview and export the walkable preview."""
import sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from calibration import *

sys.path.insert(0,str(OLD))
import preview as renderer
renderer.HERE,renderer.OUT,renderer.REV,renderer.TEXTURES=HERE,OUT,REV,TEXTURES

def comparison(town,captured=False):
    original=Image.open(DESIGN).convert("RGB")
    headerfont=ImageFont.truetype("C:/Windows/Fonts/msyh.ttc",25)
    board=Image.new("RGB",(1498,802),"#efe6d4")
    labels=ImageDraw.Draw(board)
    for i,(img,head) in enumerate(((original,"你的原稿"),(town,"游戏实拍 · 七位新 NPC" if captured else "游戏地图 · 七位新 NPC"))):
        x=14+i*750
        labels.text((x,12),head,fill="#3c3428",font=headerfont)
        board.paste(img.resize((720,720),Image.Resampling.LANCZOS),(x,61))
    board.save(OUT/"reference-vs-game.jpg",quality=96,subsampling=0)
    close=np.array(Image.open(HERE/"restoration-mask.png"))>0
    for name,service,npc,key,ed,house,(px,py),approach,height in PEOPLE:
        close[py-height-2:py+3,px-height:px+height+1]=True
    difference=np.abs(np.asarray(town).astype(int)-np.asarray(original).astype(int))
    vals=difference[~close]
    report="gpu-registration.json" if captured else "registration.json"
    save(OUT/"review"/report,dict(designSha256=sha(DESIGN),width=1254,height=1254,
        measuredPixels=int((~close).sum()),meanAbsoluteRgbChannels=float(vals.mean()),
        percentile99ChannelError=float(np.percentile(vals,99)),excludedReferenceFigures=4,independentActors=7))
    print("Compared design and complete replay:",round(vals.mean(),3),"mean channel error outside the changed actors.")

def overview():
    d=read(HERE/"installed-map.json")
    v=renderer.render(d,1/SCALE)
    native=(ORIGIN[0]//2,ORIGIN[1]//2,ORIGIN[0]//2+1254,ORIGIN[1]//2+1254)
    town=v.crop(native)
    town.save(OUT/"town-overview.png")
    v.resize((2000,2000),Image.Resampling.LANCZOS).save(OUT/"scene-preview-image.png")
    comparison(town)

def gpu():
    assert read(OUT/"review/overview.json")["registry"]==read(HERE/"installed-map.json")["scene"]["registrySha256"]
    comparison(Image.open(OUT/"game-overview.png").convert("RGB").resize((1254,1254),Image.Resampling.LANCZOS),True)

def bundle():
    renderer.bundle(read(HERE/"installed-map.json"))

if __name__=="__main__":
    {"bundle":bundle,"overview":overview,"gpu":gpu}[sys.argv[1] if len(sys.argv)>1 else "overview"]()

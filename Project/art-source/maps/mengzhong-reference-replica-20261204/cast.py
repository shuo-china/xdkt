"""Retarget the shipped standing poses to the seven game-art costume masters and retain their frame times."""
import cv2
import numpy as np
from PIL import Image, ImageOps, ImageDraw, ImageFont
from calibration import *

W,H=192,208
ANCHOR=(96,191)
DRAW_HEIGHT=174

def crop_visible(im):
    im=im.convert("RGBA")
    a=np.array(im.getchannel("A"))
    count,labels,stats,_=cv2.connectedComponentsWithStats(np.uint8(a>20),8)
    if count<2:
        raise ValueError("The character master has no visible silhouette")
    keep=np.where(stats[1:,cv2.CC_STAT_AREA]>max(8,stats[1:,cv2.CC_STAT_AREA].max()*.002))[0]+1
    mask=np.uint8(np.isin(labels,keep))*255
    cover=cv2.dilate(mask,np.ones((9,9),np.uint8))
    im.putalpha(Image.fromarray(np.minimum(a,cover)))
    return im.crop(im.getbbox())

def standing(im):
    body=crop_visible(im)
    ratio=min(DRAW_HEIGHT/body.height,(W-12)/body.width)
    body=body.resize((round(body.width*ratio),round(body.height*ratio)),Image.Resampling.LANCZOS)
    image=Image.new("RGBA",(W,H))
    image.alpha_composite(body,(ANCHOR[0]-body.width//2,ANCHOR[1]-body.height))
    return image,body.height

def source_pose(im,frame,x,y,fit):
    w,h=frame
    cell=im.crop((x,y,x+w,y+h))
    cell=cell.crop(fit)
    scale=min(DRAW_HEIGHT/(fit[3]-fit[1]),(W-12)/(fit[2]-fit[0]))
    cell=cell.resize((round(cell.width*scale),round(cell.height*scale)),Image.Resampling.LANCZOS)
    result=Image.new("RGBA",(W,H))
    result.alpha_composite(cell,(ANCHOR[0]-cell.width//2,ANCHOR[1]-cell.height))
    a=np.array(result).astype(np.float32)/255
    return cv2.cvtColor(np.uint8(np.rint((a[:,:,:3]*a[:,:,3:]+.58*(1-a[:,:,3:]))*255)),cv2.COLOR_RGB2GRAY)

def transfer(master,rest,pose):
    # Inverse displacement in the old actor's normalized body space. The original
    # outlines/brushwork and colours come entirely from the new master.
    flow=cv2.calcOpticalFlowFarneback(pose,rest,None,.5,4,17,5,7,1.35,0)
    flow=cv2.GaussianBlur(flow,(0,0),1.3)
    yy,xx=np.mgrid[:H,:W].astype(np.float32)
    planted=np.clip((ANCHOR[1]-yy-2)/30,0,1)
    dx=np.clip(flow[:,:,0],-8,8)*planted
    dy=np.clip(flow[:,:,1],-8,8)*planted
    raw=np.array(master.convert("RGBa"))
    warped=cv2.remap(raw,xx+dx,yy+dy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT)
    return Image.fromarray(warped,"RGBa").convert("RGBA")

def roster():
    reference=read(OLD/"installed-map.json")
    assets={}
    proof=[]
    for name,_,_,key,_,_,_,_,art_height in PEOPLE:
        master,visible_h=standing(Image.open(HERE/("originals/game-"+name+".png")))
        old=reference["scene"]["assets"][key]["animation"]
        prop_atlas=Image.open(RES/(old["texture"]+".png")).convert("RGBA")
        w,h=old["frameWidth"],old["frameHeight"]
        timing=old["frames"]
        cells=list(dict.fromkeys((f["x"],f["y"]) for f in timing))
        first=prop_atlas.crop((cells[0][0],cells[0][1],cells[0][0]+w,cells[0][1]+h))
        # Use one union frame origin throughout so hand, head and weight shifts survive.
        fits=[prop_atlas.crop((x,y,x+w,y+h)).getchannel("A").point(lambda a:255 if a>24 else 0).getbbox() for x,y in cells]
        fit=(min(p[0] for p in fits),min(p[1] for p in fits),max(p[2] for p in fits),max(p[3] for p in fits))
        source=[source_pose(prop_atlas,(w,h),x,y,fit) for x,y in cells]
        frames=[master]+[transfer(master,source[0],p) for p in source[1:]]
        assert len({im.tobytes() for im in frames})==len(cells),name
        sheet=Image.new("RGBA",(W*len(cells),H))
        for i,im in enumerate(frames):
            sheet.paste(im,(W*i,0))
        master.save(TEXTURES/(key+".png"))
        sheet.save(TEXTURES/(key+"-frames.png"))
        prop_scale=art_height*SCALE/visible_h
        assets[key]=dict(texture=f"maps/{REV}/{key}",width=W,height=H,sha256=sha(TEXTURES/(key+".png")),
            animation=dict(texture=f"maps/{REV}/{key}-frames",frameWidth=W,frameHeight=H,anchor=list(ANCHOR),
                  offset=[0,0],pixelScale=prop_scale,frames=[dict(x=cells.index((p["x"],p["y"]))*W,y=0,durationMs=p["durationMs"]) for p in timing]))
        proof.append((name,crop_visible(first),crop_visible(master)))
    save(HERE/"cast.json",assets)
    # Present the actual in-game idle frame beside each replacement at the same drawn height.
    labels={"smith":"强化铁匠","bloodstone":"血石升级师","vip":"会员使者","bestiary":"图鉴商人","tailor":"服装商人","jeweller":"首饰商人","weapons":"武器商人"}
    f=lambda n:ImageFont.truetype("C:/Windows/Fonts/msyh.ttc",n)
    board=Image.new("RGB",(1132,502),"#efe6d4")
    draw=ImageDraw.Draw(board)
    draw.text((22,14),"盟重土城人物对照",font=f(26),fill="#382e26")
    for row,caption in enumerate(("游戏原版","进游戏的新图")):
        cy=94+row*199
        draw.text((13,cy+60),caption,font=f(14),fill="#5b4d40")
        for i,(name,old,new) in enumerate(proof):
            cx=169+144*i
            if not row:
                draw.text((cx,69),labels[name],anchor="mm",font=f(17),fill="#3c3428")
            im=(old if row==0 else new).copy()
            im.thumbnail((139,154),Image.Resampling.LANCZOS)
            board.paste(im,(cx-im.width//2,cy+154-im.height),im)
    board.save(OUT/"npc-game-comparison.jpg",quality=95,subsampling=0)
    print(len(assets),"individually redrawn game characters. Original timelines retained.")

if __name__=="__main__":
    roster()

"""Prepare transparent props and continuous ground from original painted materials."""
import math
import random

import cv2
import numpy as np
from PIL import Image

from town import (HERE, TEXTURES, RES, OLD, REV, PONDS, WORLD, FLOOR_SIZE, WALL, RING,
                  STREET, PLAZA, YARDS, PATHS, SHOPS, EXTENT, load, save, sha)

SHEETS = {
    "shops": (2, ["weapon-storefront", "gemshop-building", "subject-smith-building", "tailor-building"]),
    "courts": (2, ["cottage-west", "cottage-east", "subject-merchant-building", "front-gate"]),
    "walls": (2, ["horizontal-wall", "vertical-wall", "corner-tower", "side-gate"]),
    "garden": (3, ["yard-wall-h", "yard-wall-v", "yard-gate", "stone-lantern", "town-noticeboard", "supply-cart"]),
    "furnishings": (3, ["flowering-plum","side-kitchen","tea-table","ruby-worktable","bamboo-pots","drying-rack"]),
}
SCALE = FLOOR_SIZE / WORLD


def extract(sources):
    TEXTURES.mkdir(exist_ok=True)
    for sheet_name, (columns, keys) in SHEETS.items():
        path = HERE / "originals" / (sheet_name+".png")
        with Image.open(path) as sheet:
            assert sheet.mode == "RGBA" and sheet.getchannel("A").getextrema()[0] == 0, path
            assert sheet.getchannel("A").getextrema()[1] >= 250, path
            for i, key in enumerate(keys):
                if key == "drying-rack":
                    continue
                col, row = i % columns, i // columns
                box = (0, round(row*sheet.height/2), sheet.width, round((row+1)*sheet.height/2))
                sprite = sheet.crop(box)
                # Ignore isolated transparent-canvas specks without touching fine edge coverage.
                alpha = np.array(sprite.getchannel("A"))
                mask = np.uint8(alpha>13)
                n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
                keep = [j for j in range(1,n) if stats[j,cv2.CC_STAT_AREA] >= 40 and
                        col <= (stats[j,0]+stats[j,2]/2)*columns/sheet.width < col+1]
                assert keep, key
                y,x = np.where(np.isin(labels,keep))
                left,top = max(0,x.min()-3), max(0,y.min()-3)
                right,bottom = min(sprite.width,x.max()+4), min(sprite.height,y.max()+4)
                sprite = sprite.crop((left,top,right,bottom))
                # Straight sections butt together at a flat slice inside their upright end faces.
                if key in ("horizontal-wall","yard-wall-h"):
                    sprite = sprite.crop((round(sprite.width*.035),0,round(sprite.width*.965),sprite.height))
                if key in ("vertical-wall","yard-wall-v"):
                    sprite = sprite.crop((0,round(sprite.height*.04),sprite.width,round(sprite.height*.96)))
                sprite.save(TEXTURES/(key+".png"), compress_level=6)
                sources[key] = [path]


def ponds(old, sources):
    result = {}
    for name, origin, cx, cv, width in PONDS:
        # Recover the two actual published banks, including their turquoise tint, from the old ground.
        x,y,w,h = [round(k/1.3) for k in old["ponds"][origin]["placement"]]
        pad = 52
        patch = Image.new("RGB",(w+2*pad,h+2*pad))
        paths = []
        for t in old["scene"]["floorChunks"]:
            l,top = round(t["x"]/1.3), round(t["y"]/1.3)
            if l < x+w+pad and top < y+h+pad and l+1024 > x-pad and top+1024 > y-pad:
                p = RES / (t["texture"]+".png")
                with Image.open(p) as part:
                    patch.paste(part,(l-x+pad,top-y+pad))
                paths.append(p)
        rgb = np.array(patch).astype(np.int16)
        wet = np.uint8((rgb[:,:,2] > rgb[:,:,0]+13) & (rgb[:,:,1] > rgb[:,:,0]+17))
        contours,_ = cv2.findContours(wet,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
        body = max(contours,key=cv2.contourArea)
        solid = np.zeros_like(wet)
        cv2.drawContours(solid,[body],-1,1,-1)
        bank = cv2.distanceTransform(1-solid,cv2.DIST_L2,5)
        alpha = np.uint8(np.clip((35-bank)/18,0,1)*255)
        patch = patch.convert("RGBA")
        patch.putalpha(Image.fromarray(alpha))
        bbox = patch.getbbox()
        patch = patch.crop(bbox)
        patch.save(TEXTURES/(name+".png"))
        scale = width/patch.width
        height = patch.height*scale
        outline = cv2.approxPolyDP(body,2.7,True)[:,0,:]
        points = [[round(cx-width/2+(x-bbox[0])*scale,4),
                   round(cv-height/2+(y-bbox[1])*scale,4)] for x,y in outline]
        result[name] = dict(x=cx, v=cv, width=width, height=height, outline=points)
        sources[name] = paths
    return result


def mirror_tile(p, width):
    p = np.mod(p,2*width)
    return np.where(p<width,p,2*width-1-p).astype(np.int32)


def rounded_rect(x,y,l,t,r,b,radius=0):
    dx=np.abs(x-(l+r)/2)-(r-l)/2+radius
    dy=np.abs(y-(t+b)/2)-(b-t)/2+radius
    return np.hypot(np.maximum(dx,0),np.maximum(dy,0))+np.minimum(np.maximum(dx,dy),0)-radius


def blend(canvas, material, a):
    alpha = np.clip(a,0,1)[:,:,None]
    return np.uint8(canvas*(1-alpha)+material*alpha+.5)


def ground(sources):
    root = HERE.parent
    grass_path = root/"town-ground-layered-calm-20261113/creation/grass-base.png"
    paver_path = HERE/"originals/pavers.png"
    dragon_path = root/"mengzhong-dragon-square-20261203/dragon-court.png"
    grass = np.asarray(Image.open(grass_path).convert("RGB").resize((847,847),Image.Resampling.LANCZOS))
    paver_size=256
    pavers = np.asarray(Image.open(paver_path).convert("RGB").resize((paver_size,paver_size),Image.Resampling.LANCZOS))
    luminance=np.mean(pavers.astype(np.float32),axis=2)[:,:,None]
    pavers=np.uint8(pavers*.79+luminance*.21)
    sand = np.clip(pavers.astype(np.float32)*[.48,.44,.40]+[105,91,65],0,255).astype(np.uint8)
    # A different scale of the same stone defines the sun-worn edge course.
    curb = np.clip(pavers.astype(np.float32)*[.88,.87,.85]+[18,14,11],0,255).astype(np.uint8)
    dragon = np.array(Image.open(dragon_path).convert("RGB"))
    marks_root=root/"town-road-ground-dressing-20261115/individual"
    marks=[marks_root/("scuff-piece-"+str(i)+".png") for i in range(10)]
    marks += [marks_root/"pebbles.png",marks_root/"leaves.png",marks_root/"grass.png"]
    randomizer=random.Random(12604)
    stamps=[]
    for i in range(123):
        horizontal = bool(i%2)
        along=randomizer.uniform(-32,32)
        if abs(along)<6.4:
            continue
        across=randomizer.choice((-1,1))*randomizer.uniform(.30,2.15)
        x,v=(along,across) if horizontal else (across,along)
        source=marks[i%len(marks)]
        with Image.open(source) as a:
            mark=a.convert("RGBA")
        low,high=(6,15) if i%len(marks)<10 else (8,20)
        width=randomizer.randint(low,high)
        mark=mark.resize((width,max(2,round(width*mark.height/mark.width))),Image.Resampling.LANCZOS)
        mark.putalpha(mark.getchannel("A").point(lambda u:round(u*.53)))
        stamps.append((round(FLOOR_SIZE/2+x*SCALE)-width//2,round(FLOOR_SIZE/2+v*SCALE)-mark.height//2,mark,source))
    chunks=[]
    for row in range(6):
        for col in range(6):
            left, top = col*1024,row*1024
            px = np.arange(left,left+1024,dtype=np.int32)[None,:]
            py = np.arange(top,top+1024,dtype=np.int32)[:,None]
            x = (px.astype(np.float32)+.5-FLOOR_SIZE/2)/SCALE
            y = (py.astype(np.float32)+.5-FLOOR_SIZE/2)/SCALE
            lawn = grass[mirror_tile(py+211,847),mirror_tile(px+317,847)].astype(np.float32)
            lawn = np.uint8(np.clip(lawn*[1.015,1.0,.96]+[2,1,1],0,255))
            ax,ay=np.abs(x),np.abs(y)
            # Main rectangular lanes, four shop aprons and the crossroad share the same masonry.
            road=np.minimum(rounded_rect(x,y,-43,-STREET,43,STREET,.25),
                            rounded_rect(x,y,-STREET,-43,STREET,43,.25))
            road=np.minimum(road,rounded_rect(x,y,-PLAZA,-PLAZA,PLAZA,PLAZA,.11))
            for shop in SHOPS[:4]:
                road=np.minimum(road,rounded_rect(x,y,shop.x-shop.width*.61,shop.v-3.8,
                    shop.x+shop.width*.61,shop.v+1.35,.75))
                if shop.v<0:
                    road=np.minimum(road,rounded_rect(x,y,shop.x-1.15,shop.v,shop.x+1.15,0,.2))
            ring = np.abs(rounded_rect(x,y,-RING,-RING,RING,RING,2.65))-.49
            small=ring
            for line in PATHS:
                for (x0,v0),(x1,v1) in zip(line,line[1:]):
                    dx,dv=x1-x0,v1-v0
                    pos=np.clip(((x-x0)*dx+(y-v0)*dv)/(dx*dx+dv*dv),0,1)
                    small=np.minimum(small,np.hypot(x-x0-dx*pos,y-v0-dv*pos)-.67)
            for yard,l,t,r,b,g in YARDS:
                if yard=="bloodstone-yard":
                    small=np.minimum(small,rounded_rect(x,y,l+.30,t+.30,r-.30,b-.20,.55))
                else:
                    small=np.minimum(small,rounded_rect(x,y,g-6.45,t+.65,g+6.45,b-3.2,.72))
                    small=np.minimum(small,rounded_rect(x,y,g-.68,t+4,g+.68,b+.12,.28))
            for side in (-1,1):
                l,r=sorted((side*7.75,side*20.65))
                small=np.minimum(small,rounded_rect(x,y,l,-9.15,r,12.0,1.62))
            # Shared global texture coordinates are continuous across all 36 streaming chunks.
            sy,sx=py%paver_size,px%paver_size
            material=pavers[sy,sx]
            gravel=sand[mirror_tile(py*2+197,paver_size),mirror_tile(px*2+31,paver_size)]
            irregular=(grass[mirror_tile(py*4,847),mirror_tile(px*4,847),0].astype(np.float32)-132)*.0019
            canvas=blend(lawn,gravel,(.08-small+irregular)*9)
            edge_material=curb[mirror_tile((py+43)*2,paver_size),mirror_tile((px+13)*2,paver_size)]
            canvas=blend(canvas,edge_material,(.10-road+irregular*.5)*13)
            canvas=blend(canvas,material,(-road-.12)*27)
            court=np.maximum(ax,ay)
            size=dragon.shape[0]
            ix=np.uintp(np.clip((x+PLAZA)/(2*PLAZA)*size,0,size-1))
            iy=np.uintp(np.clip((y+PLAZA)/(2*PLAZA)*size,0,size-1))
            canvas=blend(canvas,dragon[iy,ix],(PLAZA-court)*40)
            image=Image.fromarray(canvas)
            used=[grass_path]
            if road.min()<.22 or small.min()<.22:
                used.append(paver_path)
            if court.min()<PLAZA+.04:
                used.append(dragon_path)
            for mx,my,mark,src in stamps:
                if mx+mark.width>left and my+mark.height>top and mx<left+1024 and my<top+1024:
                    image.paste(mark,(mx-left,my-top),mark)
                    used.append(src)
            key=f"ground-{col}-{row}"
            image.save(TEXTURES/(key+".png"),compress_level=4)
            sources[key]=list(dict.fromkeys(used))
            chunks.append(dict(texture=f"maps/{REV}/{key}",x=col*EXTENT/6,y=row*EXTENT/6,
                width=EXTENT/6,height=EXTENT/6,sha256=sha(TEXTURES/(key+".png"))))
    return chunks


def prepare_art():
    sources={}
    extract(sources)
    pool=ponds(load(OLD/"installed-map.json"),sources)
    floors=ground(sources)
    save(HERE/"materials.json",{k:[p.relative_to(HERE.parents[2]).as_posix() for p in v] for k,v in sources.items()})
    save(HERE/"terrain.json",dict(ponds=pool,floorChunks=floors))
    print(len(sources),"textures prepared from original artwork")


if __name__=="__main__":
    prepare_art()

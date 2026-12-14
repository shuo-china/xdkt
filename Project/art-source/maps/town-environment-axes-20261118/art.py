"""Prepare and register the generated illustrations for the existing town scene."""
import hashlib
import importlib.util
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT.parent / "outputs" / HERE.name
TEXTURES = HERE / "textures"
ORIGINALS = OUT / "originals"
RES = ROOT / "assets/resources"
READ = lambda p: json.loads(p.read_text("utf-8-sig"))
MAP = READ(HERE / "before-map.json")
SCENE = MAP["scene"]
SHOPS = ["subject-smith-building","tailor-building","gemshop-building","cottage-west","subject-merchant-building","cottage-east"]
NATURE = ["tree-pine","tree-round","tree-tall","rocks","flowers-white","flowers-yellow","flowers-pink"]
SLOPE = 565 / 924


def write(path, value):
    path.write_bytes((json.dumps(value, ensure_ascii=False, indent=2)+"\n").encode())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def resized(image, size):
    return image.convert("RGBa").resize(tuple(map(round,size)), Image.Resampling.LANCZOS).convert("RGBA")


def sprites(name, count, rows=1):
    rgba = np.asarray(Image.open(ORIGINALS/(name+".png")).convert("RGBA"))
    labels, _ = ndimage.label(rgba[:,:,3] > 32)
    sizes = np.bincount(labels.ravel())
    parts=[]
    for ident, region in enumerate(ndimage.find_objects(labels),1):
        if sizes[ident] < 2000:
            continue
        y,x=region
        parts.append((int(sizes[ident]),ident,x.start,y.start,x.stop,y.stop))
    parts=sorted(parts,reverse=True)[:count]
    assert len(parts)==count,(name,parts)
    if rows==1:
        parts.sort(key=lambda v:v[2])
    else:
        parts.sort(key=lambda v:(v[3]+v[5])/2)
        parts=sorted(parts[:4],key=lambda v:v[2])+sorted(parts[4:],key=lambda v:v[2])
    result=[]
    for size,ident,x,y,r,b in parts:
        roi=np.s_[max(y-3,0):b+3,max(x-3,0):r+3]
        data=rgba[roi].copy()
        adjacent=ndimage.binary_dilation(labels[roi]==ident,iterations=3)
        data[(~adjacent)|(data[:,:,3]<6)]=0
        result.append(Image.fromarray(data))
    return result


def original(key):
    return Image.open(RES/(SCENE["assets"][key]["texture"]+".png")).convert("RGBA")


def fit(key, image):
    base=original(key)
    left,top,right,bottom=base.getchannel("A").getbbox()
    factor=min((right-left)/image.width,(bottom-top)/image.height)
    part=resized(image,(image.width*factor,image.height*factor))
    canvas=Image.new("RGBA",base.size)
    canvas.alpha_composite(part,((left+right-part.width)//2,bottom-part.height))
    canvas.save(TEXTURES/(key+".png"))


def historical_tool(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/"tools"/(name+".py"))
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def buildings():
    measure=historical_tool("town-building-axis-fix")
    report={}
    for key,image in zip(SHOPS,sprites("shops-a",3)+sprites("shops-b",3)):
        prop=next(p for p in SCENE["props"] if p["assetId"]==key)
        block=next(b for b in MAP["landscape"]["blockers"] if b["id"]==prop["editorId"])
        footprint=np.asarray(block["points"])
        front=footprint[np.argmax(footprint[:,1])]
        ow,oh=original(key).size
        lx=ow*(.5+(front[0]-prop["x"])/prop["width"]*(-1 if prop.get("flipX") else 1))
        ly=oh*(1+(front[1]-prop["y"])/prop["height"])
        faces=measure.foundation_measure(image)["faces"]
        m1,m2=[v["slope"] for v in faces]
        b1,b2=[v["intercept"] for v in faces]
        cx=(b2-b1)/(m1-m2)
        cy=m1*cx+b1
        # This affine changes the projected ground axes and leaves vertical structurals vertical.
        sy=2*SLOPE/(m1-m2)
        shear=SLOPE-sy*m1
        yy,xx=np.nonzero(np.asarray(image)[:,:,3]>16)
        dx=xx-cx
        dy=sy*(yy-cy)+shear*dx
        scale=min((lx-3)/max(1,-dx.min()),(ow-lx-3)/max(1,dx.max()),(ly-3)/max(1,-dy.min()))
        if dy.max()>0:
            scale=min(scale,(oh-ly-1)/dy.max())
        assert scale>0,(key,scale,ly,dy.max())
        matrix=np.array([[scale,0,lx-scale*cx],[scale*shear,scale*sy,ly-scale*(shear*cx+sy*cy)]])
        data=cv2.warpAffine(np.asarray(image.convert("RGBa")),matrix,(ow,oh),flags=cv2.INTER_CUBIC)
        # Seat the two painted stone courses precisely on their measured ground-plane axes.
        # Only the lowest course moves; preserve roof, door, overhangs and vertical posts.
        column=np.arange(ow,dtype=np.float32)
        visible=data[:,:,3]>128
        lower=oh-1-np.argmax(visible[::-1],axis=0)
        line=ly-np.abs(column-lx)*SLOPE
        shift=line-lower
        limit=max(4,ow*.014)
        coverage=np.clip((2*limit-np.abs(shift))/limit,0,1)*visible.any(axis=0)
        shift=ndimage.gaussian_filter1d((shift*coverage).astype('float32'),1)
        grid_x,grid_y=np.meshgrid(column,np.arange(oh,dtype=np.float32))
        mix=np.clip(1-np.abs(grid_y-line)/(.10*oh),0,1)
        data=cv2.remap(data,grid_x,(grid_y-shift*mix).astype('float32'),cv2.INTER_CUBIC)
        asset=Image.fromarray(data,'RGBa').convert('RGBA')
        asset.save(TEXTURES/(key+".png"))
        verified=measure.foundation_measure(asset)
        walls=measure.wall_measure(asset)
        report[key]={"flip":prop.get("flipX",False),"sourceAngles":[v["angleDeg"] for v in faces],
                     "measuredFoundation":verified,"wallFamilyAngles":walls["anglesDeg"],
                     "wallSegments":[g[:3] for g in walls["segments"]],"frontAnchorPx":[lx,ly],
                     "expected":float(np.degrees(np.arctan(SLOPE))),"transform":matrix.tolist()}
    write(OUT/"building-axes.json",report)
    for k,r in report.items():print(k, r["measuredFoundation"]["anglesDeg"],r["wallFamilyAngles"])


def align_band(image, x_frac, direction):
    a=np.asarray(image)[:,:,3]>90
    xs=np.arange(round(image.width*x_frac[0]),round(image.width*x_frac[1]))
    ys=image.height-1-np.argmax(a[::-1,xs],axis=0)
    from scipy.stats import theilslopes
    m,b,*_=theilslopes(ys,xs)
    shear=direction*SLOPE-m
    corner_y=np.array([0,shear*image.width,image.height,image.height+shear*image.width])
    lo=np.floor(corner_y.min())-3
    size=(image.width,int(np.ceil(corner_y.max()-lo)+3))
    warped=image.convert('RGBa').transform(size,Image.Transform.AFFINE,(1,0,0,-shear,1,lo),
                                          Image.Resampling.BICUBIC).convert('RGBA')
    crop=warped.getchannel('A').getbbox()
    return warped.crop(crop), float(b-lo-crop[1]+direction*SLOPE*crop[0])


def walls():
    section,tower=sprites("masonry",2)
    unit,intercept=align_band(section,(.14,.84),1)
    repeats=11
    step=2700/repeats
    # Use the front face for the join, leaving a small overlap at each wall return.
    scale=step/(unit.width*.94)
    wall=resized(unit,(unit.width*scale,unit.height*scale))
    height_ratio=.80
    bed=intercept*scale
    transform=np.float32([[1,0,0],[(1-height_ratio)*SLOPE,height_ratio,(1-height_ratio)*bed]])
    wall=Image.fromarray(cv2.warpAffine(np.asarray(wall.convert('RGBa')),transform,wall.size,
                                       flags=cv2.INTER_CUBIC),'RGBa').convert('RGBA')
    ax=wall.width*.025
    ay=intercept*scale+SLOPE*ax
    tower=resized(tower,(82,min(124,82*tower.height/tower.width)))
    top=np.array([3072.,1520.])
    right=top+[2700,2700*SLOPE]
    left=top+[-2700,2700*SLOPE]
    bottom=top+[0,5400*SLOPE]
    coverage={}
    for layer,sides,corners in [('rear',[(top,right),(top,left)],[top]),('objects',[(left,bottom),(right,bottom)],[left,right,bottom])]:
        whole=Image.new("RGBA",(6144,6144))
        for start,end in sides:
            mirror=end[0]<start[0]
            piece=ImageOps.mirror(wall) if mirror else wall
            anchor=np.array([wall.width-ax if mirror else ax,ay])
            for i in range(repeats):
                pt=start+(end-start)*i/repeats-anchor
                whole.alpha_composite(piece,tuple(np.rint(pt).astype(int)))
        for pt in corners:
            whole.alpha_composite(tower,(round(pt[0]-tower.width/2),round(pt[1]-tower.height)))
        remaining=whole.copy()
        for p in SCENE["props"]:
            if p["role"]!="city-wall" or p["layer"]!=layer:continue
            w,h=original(p["assetId"]).size
            x,y=round(p["x"]),round(p["y"]);box=(x,y,x+w,y+h)
            part=remaining.crop(box)
            part.save(TEXTURES/(p["assetId"]+".png"))
            remaining.paste((0,0,0,0),box)
        lost=np.asarray(remaining)[:,:,3]>64
        regions=ndimage.find_objects(ndimage.label(lost)[0])
        coverage[layer]={"unassigned":int(lost.sum()),"painted":int((np.asarray(whole)[:,:,3]>64).sum()),
                       "bounds":[[r[1].start,r[0].start,r[1].stop,r[0].stop] for r in regions]}
        thumb=whole.getbbox()
        preview=whole.crop(thumb);preview.thumbnail((1200,700));preview.save(OUT/(layer+"-wall.png"))
    write(OUT/"wall-coverage.json",coverage)
    print(coverage)


def props():
    for key,image in zip(NATURE,sprites("foliage",7,2)):fit(key,image)
    portal,board=sprites("landmarks",2)
    board,_=align_band(board,(.23,.71),-1)
    fit("town-noticeboard",board)
    for key,image in [("mengzhong-center-teleport-stone",portal),("subject-bloodstone-building",original("subject-bloodstone-building"))]:
        image=image.crop(image.getchannel('A').getbbox())
        pos,neg=[f["slope"] for f in historical_tool("town-building-axis-fix").foundation_measure(image)["faces"]]
        sy=2*SLOPE/(pos-neg); shear=SLOPE-sy*pos
        offset=min(0,shear*image.width)-3
        h=int(np.ceil(sy*image.height+abs(shear)*image.width))+6
        adjusted=image.convert('RGBa').transform((image.width,h),Image.Transform.AFFINE,
                (1,0,0,-shear/sy,1/sy,offset/sy),Image.Resampling.BICUBIC).convert('RGBA')
        fit(key,adjusted.crop(adjusted.getchannel('A').getbbox()))
    plot,fence=sprites("yard",2)
    fence,_=align_band(fence,(.20,.78),-1)
    fit("wood-fence-panel",fence)
    # Register the illustrated parcel to the existing exact floor diamond, including its aspect.
    canvas=original("smith-building-parcel")
    l,t,r,b=canvas.getchannel('A').getbbox()
    a=np.asarray(plot)[:,:,3]>100
    yy,xx=np.nonzero(a)
    def corner(vals,limit,high):
        subset=np.where(vals>=limit-2 if high else vals<=limit+2)[0]
        return [float(np.median(xx[subset])),float(np.median(yy[subset]))]
    old=np.float32([corner(yy,yy.min(),False),corner(xx,xx.max(),True),corner(yy,yy.max(),True),corner(xx,xx.min(),False)])
    half=(r-l)/2
    target=np.float32([[(l+r)/2,b-2*half*SLOPE],[r,b-half*SLOPE],[(l+r)/2,b-2],[l,b-half*SLOPE]])
    homography=cv2.getPerspectiveTransform(old,target)
    data=cv2.warpPerspective(np.asarray(plot.convert("RGBa")),homography,canvas.size,flags=cv2.INTER_CUBIC)
    Image.fromarray(data,'RGBa').convert('RGBA').save(TEXTURES/"smith-building-parcel.png")


if __name__=="__main__":
    import sys
    for command in sys.argv[1:] or ["buildings","props","walls"]:
        {"buildings":buildings,"props":props,"walls":walls}[command]()

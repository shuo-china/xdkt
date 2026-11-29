"""Register the approved artwork on the existing town sprite canvases."""
from pathlib import Path
import json
import sys

import cv2
import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
OUT = PROJECT.parent / "outputs" / HERE.name
TEXTURES = HERE / "textures"
MAP = json.loads((HERE/"before-map.json").read_text("utf8"))
ASSETS = MAP["scene"]["assets"]
sys.path.insert(0, str(HERE.parent/"town-environment-axes-20261118"))
import art
PEOPLE = ["subject-vip-npc","subject-recycle-npc","subject-bloodstone-npc","tailor-visitor",
          "gemshop-npc","subject-smith-npc","weapon-seller-npc"]
PORTAL = "mengzhong-center-teleport-stone"


def source(key):
    return Image.open(RES / (ASSETS[key]["texture"]+".png")).convert("RGBA")


def cells(name, cols, rows, count, cuts=None):
    image = Image.open(HERE/"originals"/(name+".png")).convert("RGBA")
    result=[]
    for i in range(count):
        x,y=i%cols,i//cols
        edges = cuts or [round(c*image.width/cols) for c in range(cols+1)]
        box=(edges[x],round(y*image.height/rows),edges[x+1],round((y+1)*image.height/rows))
        values=np.array(image.crop(box))
        alpha=values[:,:,3]
        count_cc,labels,stats,_=cv2.connectedComponentsWithStats((alpha>100).astype("uint8"))
        ids=[idx for idx in range(1,count_cc) if stats[idx,cv2.CC_STAT_AREA]>=55]
        assert ids,(name,i)
        keep=np.isin(labels,ids)
        # Remove the near-transparent generated matte but retain genuine edge pixels.
        envelope=ndimage.binary_dilation(keep,iterations=3)
        values[(~envelope)|(alpha<14)]=0
        part=Image.fromarray(values)
        result.append(part.crop(part.getchannel("A").getbbox()))
    return result


def fit(key, image):
    old=source(key)
    l,t,r,b=old.getchannel("A").getbbox()
    size=min((r-l)/image.width,(b-t)/image.height)
    piece=art.resized(image,(image.width*size,image.height*size))
    frame=Image.new("RGBA",old.size)
    frame.alpha_composite(piece,((l+r-piece.width)//2,b-piece.height))
    frame.save(TEXTURES/(key+".png"))


def buildings():
    shops=cells("shops",3,2,6)
    shops[0]=cells("hero-forge",1,1,1)[0]
    # The approved forge spans 4.5 hero heights. Size the other storefronts
    # as their own building types, independently of the previous cottage canvases.
    target_widths=[468,425,394,369,353,358]
    measure=art.historical_tool("town-building-axis-fix")
    report={}
    for key,piece,target_width in zip(art.SHOPS,shops,target_widths):
        prop=next(p for p in MAP["scene"]["props"] if p["assetId"]==key)
        footprint=next(p["points"] for p in MAP["landscape"]["blockers"] if p["id"]==prop["editorId"])
        front=max(footprint,key=lambda point:point[1])
        ow,oh=source(key).size
        yy,xx=np.nonzero(np.asarray(piece)[:,:,3]>80)
        positive,negative=measure.foundation_measure(piece)["faces"]
        cx=(negative["intercept"]-positive["intercept"])/(positive["slope"]-negative["slope"])
        cy=positive["slope"]*cx+positive["intercept"]
        if key=="subject-smith-building":
            # The traced forge has an open-sided canopy, not a rectangular stone plinth.
            # Keep the original silhouette of the tall chimney and wide lean-to.
            cx=float(np.median(xx[yy>=yy.max()-3]));cy=yy.max()
        def base_delta(dx):
            # Project each foundation face onto the town grid. The height of every
            # post above that foundation stays intact, including the chimney and roofs.
            if key=="subject-smith-building":return 0
            return -abs(dx)*art.SLOPE-np.where(dx<0,positive["slope"],negative["slope"])*dx
        dx=xx-cx;dy=yy-cy+base_delta(dx)
        world_scale=target_width/(xx.max()-xx.min()+1)
        offset_x=(front[0]-prop["x"])*(-1 if prop["flipX"] else 1)
        offset_y=min(front[1]-prop["y"],-2-world_scale*dy.max())
        bounds_x=offset_x+dx*world_scale
        world_width=float(max(2*abs(bounds_x).max()+6,(4-offset_y-world_scale*dy.min())*ow/oh))
        world_height=world_width*oh/ow
        texels_per_world=ow/world_width
        scale=world_scale*texels_per_world
        lx=ow/2+offset_x*texels_per_world;ly=oh+offset_y*texels_per_world
        yg,xg=np.indices((oh,ow),dtype=np.float32)
        dx=(xg-lx)/scale
        image=cv2.remap(np.asarray(piece.convert("RGBa")),(cx+dx).astype("float32"),
                        (cy+(yg-ly)/scale-base_delta(dx)).astype("float32"),cv2.INTER_CUBIC)
        packed=Image.fromarray(image,"RGBa").convert("RGBA")
        packed.save(TEXTURES/(key+".png"))
        bounds=packed.getchannel("A").point(lambda a:255 if a>80 else 0).getbbox()
        report[key]=dict(sourceAspect=piece.width/piece.height,footAnchor=[lx,ly],
                         width=world_width,height=world_height,paintedWidth=(bounds[2]-bounds[0])/texels_per_world,
                         paintedHeight=(bounds[3]-bounds[1])/texels_per_world)
    (OUT/"building-axes.json").write_text(json.dumps(report,indent=2),encoding="utf8")


def props():
    portal,board=cells("landmarks",2,1,2)
    fit(PORTAL,portal)
    fit("town-noticeboard",board)
    foliage=cells("nature",4,2,8)
    for key, part in zip(art.NATURE,foliage):
        fit(key,part)
    fence,_=art.align_band(ImageOps.mirror(foliage[-1]),(.15,.80),-1)
    fit("wood-fence-panel",fence)
    for key, part in zip(["ambient-neighbours","ambient-angler","ambient-hens","ambient-supplies"],cells("village-people",2,2,4)):
        fit(key,part)
    # Paint the turf inside the existing diamond curbstone and retain every border pixel.
    key="smith-building-parcel"
    previous=np.array(source(key))
    old=previous[:,:,:3].astype(np.float32)
    grass=Image.open(HERE/"materials/grass.png").convert("RGB").resize(source(key).size,Image.Resampling.LANCZOS)
    strength=np.clip((old[:,:,1]-old[:,:,0]+5)/24,0,1)*np.clip((old[:,:,1]-old[:,:,2]-6)/30,0,1)
    strength*=previous[:,:,3]/255
    gain=np.clip((old[:,:,1]-110)*.20,-18,15)
    adjusted=np.asarray(grass).astype(np.float32)+gain[:,:,None]
    previous[:,:,:3]=np.clip(old*(1-strength[:,:,None])+adjusted*strength[:,:,None],0,255)
    Image.fromarray(previous).save(TEXTURES/(key+".png"))
    badge=Image.new("RGBA",(128,128))
    mini=art.resized(portal,(portal.width*122/max(portal.size),portal.height*122/max(portal.size)))
    badge.alpha_composite(mini,((128-mini.width)//2,(128-mini.height)//2))
    badge.save(TEXTURES/"portal-badge.png")


def actors():
    smith=cells("smith-cycle",2,2,4)
    seller=cells("weapons-cycle",2,1,2)
    social=cells("service-people",3,2,5)
    masters=social+[smith[0],seller[0]]
    # The eyelid plates are same-pose edits. Use the actual master's bounds to
    # sample the matching donor, so background alpha or new tools cannot shift a face.
    def eye_layer(name, donor_name, cols, rows, index, master, roi):
        plate=Image.open(HERE/"originals"/(name+".png")).convert("RGBA")
        donor=Image.open(HERE/"originals"/(donor_name+".png")).convert("RGBA").resize(plate.size)
        x,y=index%cols,index//cols
        frame=(round(x*plate.width/cols),round(y*plate.height/rows),
               round((x+1)*plate.width/cols),round((y+1)*plate.height/rows))
        alpha=np.asarray(plate.crop(frame))[:,:,3]
        n,_,stats,_=cv2.connectedComponentsWithStats((alpha>100).astype("uint8"))
        blocks=stats[1:][stats[1:,4]>55]
        assert len(blocks)
        left,top=blocks[:,:2].min(axis=0)-3
        right,bottom=(blocks[:,:2]+blocks[:,2:4]).max(axis=0)+3
        donor=donor.crop((frame[0]+left,frame[1]+top,frame[0]+right,frame[1]+bottom)).resize(master.size)
        box=tuple(round(v*d) for v,d in zip(roi,master.size*2))
        mask=Image.new("L",master.size);mask.paste(255,box)
        result=Image.composite(donor,master,mask.filter(ImageFilter.GaussianBlur(3)))
        result.putalpha(master.getchannel("A"))
        return result
    faces=[(.35,.13,.84,.40),(.37,.13,.80,.38),(.40,.13,.85,.40),(.40,.15,.90,.39),(.34,.12,.85,.38)]
    closed=[eye_layer("service-people","service-blinks",3,2,i,p,faces[i]) for i,p in enumerate(social)]
    for index,(name,master) in enumerate(zip(PEOPLE,masters)):
        prior=source(name)
        l,t,r,b=prior.getchannel("A").getbbox()
        center=(l+r)/2
        height=284 if index!=6 else 308
        scale=min(height/master.height,248/master.width)
        width,height=master.width*scale,master.height*scale
        center=max(width/2+2,min(prior.width-2-width/2,center))
        def frame(part,w,h):
            piece=art.resized(part,(w,h));dest=Image.new("RGBA",prior.size)
            left=round(center-piece.width/2)
            assert 0<=left and left+piece.width<=prior.width and piece.height<=b,(name,left,piece.size)
            dest.alpha_composite(piece,(left,b-piece.height))
            return dest
        rest=frame(master,width,height)
        # Keep master feet and the lower third of the outfit perfectly stationary.
        breath=rest.copy()
        cutoff=round(b-height*.36)
        top=rest.crop((0,0,prior.width,cutoff))
        breath.paste((0,0,0,0),(0,0,prior.width,cutoff))
        breath.alpha_composite(art.resized(top,(prior.width,cutoff-3)),(0,3))
        if index<5:
            poses=[rest,breath,frame(closed[index],width,height)]
        elif index==5:
            shut=eye_layer("work-rest","work-blinks",2,1,0,master,(.18,.10,.65,.36))
            poses=[rest]+[frame(p,width,height) for p in smith[1:]]+[frame(shut,width,height)]
        else:
            shut=eye_layer("work-rest","work-blinks",2,1,1,master,(.26,.30,.47,.46))
            poses=[rest,breath,frame(seller[1],width,height),frame(shut,width,height)]
        atlas=Image.new("RGBA",(512,384*((len(poses)+1)//2)))
        for j,pose in enumerate(poses):atlas.alpha_composite(pose,(256*(j%2),384*(j//2)))
        rest.save(TEXTURES/(name+".png"));atlas.save(TEXTURES/(name+"-frames.png"))


def walls():
    wall,tower=cells("wall",2,1,2,cuts=[0,1070,1774])
    a=np.asarray(wall.convert("RGBa"))
    h,w=a.shape[:2]
    foot=h-1-np.argmax(a[::-1,:,3]>96,axis=0)
    crest=np.argmax(a[:,:,3]>96,axis=0)
    src_left,src_right=round(w*.12),round(w*.85)
    thickness=float(np.median((foot-crest)[src_left:src_right]))
    target_height=119
    # Each diagonal is sampled once in world coordinates, including across chunk joins.
    ys,xs=np.indices((154,2700),dtype=np.float32)
    def strip_sample(sx):
        base=np.interp(sx[0],np.arange(w),foot).astype(np.float32)
        return cv2.remap(a,sx,(base[None,:]+(ys-145)*thickness/target_height).astype(np.float32),cv2.INTER_LINEAR)
    period=300; phase=xs%period
    source_x=src_left+phase/period*(src_right-src_left)*.85
    tile=strip_sample(source_x.astype(np.float32))
    phase_blend=np.clip((22-phase)/22,0,1)[:,:,None]
    join=strip_sample((source_x+(src_right-src_left)*.85).astype(np.float32))
    tile=np.rint(tile*(1-phase_blend)+join*phase_blend).astype("uint8")
    slope=art.SLOPE
    run=cv2.warpAffine(tile,np.float32([[1,0,0],[slope,1,0]]),(2700,round(154+2700*slope)),flags=cv2.INTER_CUBIC)
    segment=Image.fromarray(run,"RGBa").convert("RGBA")
    reverse=ImageOps.mirror(segment)
    tower=art.resized(tower,(115,153))
    apex=np.array([3072.,1520.])
    right=apex+[2700,2700*slope];left=apex+[-2700,2700*slope];bottom=apex+[0,5400*slope]
    for layer, sides, corners in [("rear",[(apex,right),(apex,left)],[apex]),
                                  ("objects",[(left,bottom),(right,bottom)],[left,right,bottom])]:
        world=Image.new("RGBA",(6144,6144))
        for start,end in sides:
            world.alpha_composite(segment if end[0]>start[0] else reverse,
                                  (round(min(start[0],end[0])),round(start[1]-145)))
        for x,y in corners:
            world.alpha_composite(tower,(round(x-tower.width/2),round(y-tower.height)))
        for prop in MAP["scene"]["props"]:
            if prop["role"]!="city-wall" or prop["layer"]!=layer:continue
            key=prop["assetId"]
            x,y=round(prop["x"]),round(prop["y"])
            w,h=ASSETS[key]["width"],ASSETS[key]["height"]
            world.crop((x,y,x+w,y+h)).save(TEXTURES/(key+".png"))


if __name__=="__main__":
    TEXTURES.mkdir(exist_ok=True)
    for target in sys.argv[1:] or ["buildings","props","actors","walls"]:
        globals()[target]();print("Registered",target,flush=True)

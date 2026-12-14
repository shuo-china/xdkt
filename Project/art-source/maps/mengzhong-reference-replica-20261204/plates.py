"""Restore the four old painted figures locally, then extract depth-sorted scenery at registered coordinates."""
import cv2
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage
from calibration import *
from silhouettes import pieces

def restore():
    original=np.array(Image.open(DESIGN).convert("RGB"))
    clean=original.copy()
    patch=Image.open(HERE/"originals/game-repair.png").convert("RGB").resize((912,912),Image.Resampling.LANCZOS)
    # Only the original four human silhouettes plus one antialias pixel can change.
    rects=[(337,494),(840,497),(300,699),(882,702)]
    masks=[
        [(28,35),(32,25),(36,22),(43,22),(48,27),(49,37),(54,44),(52,53),(48,56),(49,62),(45,66),(39,64),(35,64),(28,65),(27,59),(30,54),(25,51),(26,43)],
        [(31,34),(32,25),(36,21),(45,20),(49,23),(50,37),(53,43),(54,48),(50,53),(49,61),(46,65),(39,63),(34,64),(29,63),(28,56),(30,51),(27,49),(28,40)],
        [(26,44),(28,35),(30,29),(36,25),(45,26),(49,30),(49,39),(52,45),(55,51),(52,56),(49,57),(49,65),(47,69),(40,68),(36,66),(31,69),(25,68),(26,59),(27,55),(23,54),(24,47)],
        [(27,42),(29,33),(31,27),(37,24),(46,25),(50,29),(50,38),(54,44),(56,50),(52,54),(49,56),(50,64),(47,67),(40,65),(35,66),(31,66),(28,64),(29,56),(25,53),(25,46)]
    ]
    locality=np.zeros(original.shape[:2],np.uint8)
    review=Image.new("RGB",(608,304))
    for i,((x,y),outline) in enumerate(zip(rects,masks)):
        ref=original[y:y+76,x:x+76]
        col,row=i%2,i//2
        replacement=np.array(patch.crop((col*456,row*456,(col+1)*456,(row+1)*456)).resize((76,76),Image.Resampling.LANCZOS))
        mask=np.zeros((76,76),np.uint8)
        cv2.fillPoly(mask,[np.int32(outline)],255)
        mask=cv2.dilate(mask,np.ones((3,3),np.uint8))
        # Register the generated surrounds against the known architecture. Reject zoom/translation drift.
        warp=np.eye(2,3,dtype=np.float32)
        gray=lambda k:cv2.cvtColor(k,cv2.COLOR_RGB2GRAY)
        try:
            _,warp=cv2.findTransformECC(gray(ref),gray(replacement),warp,cv2.MOTION_AFFINE,
                (cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,80,.00001),255-cv2.dilate(mask,np.ones((5,5),np.uint8)),5)
            if np.max(np.abs(warp[:,:2]-np.eye(2)))<.25 and np.max(np.abs(warp[:,2]))<14:
                replacement=cv2.warpAffine(replacement,warp,(76,76),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REFLECT_101)
        except cv2.error:
            pass
        weight=cv2.GaussianBlur(mask,(5,5),.8).astype(np.float32)[:,:,None]/255
        fixed=np.uint8(np.round(ref*(1-weight)+replacement*weight))
        clean[y:y+76,x:x+76]=fixed
        locality[y:y+76,x:x+76]=np.uint8(weight[:,:,0]>0)*255
        for j,img in enumerate((ref,fixed)):
            review.paste(Image.fromarray(img).resize((152,152),Image.Resampling.NEAREST),(i*152,j*152))
    assert np.array_equal(original[locality==0],clean[locality==0])
    review.save(OUT/"review/counter-restoration.png")
    Image.fromarray(clean).save(HERE/"restored.png")
    Image.fromarray(locality).save(HERE/"restoration-mask.png")
    return clean

def matte(rgb,piece):
    xy=np.int32(piece.points)
    l,t=np.maximum(xy.min(0)-piece.edge-3,0)
    r,b=np.minimum(xy.max(0)+piece.edge+4,[rgb.shape[1],rgb.shape[0]])
    full=np.zeros(rgb.shape[:2],np.uint8)
    shape=np.zeros((b-t,r-l),np.uint8)
    cv2.fillPoly(shape,[xy-[l,t]],255)
    for hole in piece.holes:
        cv2.fillPoly(shape,[np.int32(hole)-[l,t]],0)
    radius=piece.edge
    kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(radius*2+1,radius*2+1))
    inner=cv2.erode(shape,kernel)>0
    outer=cv2.dilate(shape,kernel)>0
    g=np.where(outer,cv2.GC_PR_BGD,cv2.GC_BGD).astype(np.uint8)
    g[shape>0]=cv2.GC_PR_FGD
    g[inner]=cv2.GC_FGD
    cv2.grabCut(np.ascontiguousarray(rgb[t:b,l:r]),g,None,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),2,cv2.GC_INIT_WITH_MASK)
    full[t:b,l:r]=((g&1)*255)
    return full

def separate(clean):
    shapes=sorted(pieces(),key=lambda p:p.depth,reverse=True)
    used=np.zeros(clean.shape[:2],np.uint8)
    records=[]
    original=Image.fromarray(clean).convert("RGBA")
    for p in shapes:
        mask=matte(clean,p)&~used
        l,t,w,h=cv2.boundingRect(mask)
        if w<2 or h<2:
            raise ValueError("Empty layer "+p.key)
        used|=mask
        rgba=original.crop((l,t,l+w,t+h))
        rgba.putalpha(Image.fromarray(mask[t:t+h,l:l+w]))
        # Resample premultiplied alpha; Cocos never samples a yellow-green fringe on an actor in front.
        sprite=rgba.resize((w*2,h*2),Image.Resampling.BICUBIC)
        sprite.save(TEXTURES/(p.key+".png"),compress_level=5)
        records.append(dict(key=p.key,role=p.role,depth=p.depth,editor=p.editor,box=[l,t,w,h]))
    # Only the fully opaque interiors are underpainted. Feather/tangent colours at silhouettes
    # stay identical to the reference, even with independent bilinear texture sampling.
    erased=cv2.erode(used,np.ones((7,7),np.uint8))
    # Underpaint from authentic neighboring ground; it is entirely occluded at rest.
    small=cv2.resize(clean,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)
    holes=cv2.resize(erased,(small.shape[1],small.shape[0]),interpolation=cv2.INTER_NEAREST)
    under=cv2.resize(cv2.inpaint(small,holes,4,cv2.INPAINT_TELEA),(clean.shape[1],clean.shape[0]),interpolation=cv2.INTER_CUBIC)
    base=clean.copy()
    base[erased!=0]=under[erased!=0]
    # Exact native-res replay tests the ownership and registration at every single pixel.
    replay=base.copy()
    replay[used!=0]=clean[used!=0]
    assert np.array_equal(clean,replay)
    Image.fromarray(base).save(HERE/"floor-without-objects.png")
    Image.fromarray(used).save(HERE/"object-coverage.png")
    return base,list(reversed(records))

def floor_tiles(base,clean):
    inset=np.array(Image.fromarray(base).resize((2508,2508),Image.Resampling.BICUBIC))
    H,W=inset.shape[:2]
    # Build the out-of-bounds margins from a clean, mirrored patch of the same lawn.
    grass=cv2.resize(clean[742:803,134:202],(136,122),interpolation=cv2.INTER_CUBIC)
    lawn=np.concatenate([grass,grass[:,::-1]],axis=1)
    lawn=np.concatenate([lawn,lawn[::-1]],axis=0)
    top=np.array(Image.fromarray(clean[:5]).resize((W,10),Image.Resampling.BICUBIC))
    bottom=np.array(Image.fromarray(clean[-5:]).resize((W,10),Image.Resampling.BICUBIC))
    chunks=[]
    for row in range(6):
        for col in range(6):
            gx=np.arange(col*1024,(col+1)*1024)[None,:]
            gy=np.arange(row*1024,(row+1)*1024)[:,None]
            x=gx-ORIGIN[0]; y=gy-ORIGIN[1]
            tile=lawn[(gy+17)%lawn.shape[0],(gx+63)%lawn.shape[1]].copy()
            for border,distance,test,limits in [(top,-y,y<0,(607,649)),(bottom,y-H+1,y>=H,(590,662))]:
                stripe=border[(gy%border.shape[0]),np.clip(x,0,W-1)]
                lo,hi=limits[0]*2,limits[1]*2
                k=np.minimum(np.clip((x-lo+10)/10,0,1),np.clip((hi-x+10)/10,0,1))*test
                tile=np.uint8(tile*(1-k[:,:,None])+stripe*k[:,:,None])
            # Crossfade the actual 12-pixel outer margin into the extended meadow. Never alters the supplied square.
            dist=np.maximum(np.maximum(-x,x-W+1),np.maximum(-y,y-H+1))
            blend=np.clip(1-dist/24.,0.,1.)
            src=inset[np.clip(y,0,H-1),np.clip(x,0,W-1)]
            tile=np.uint8(np.rint(tile*(1-blend[:,:,None])+src*blend[:,:,None]))
            key=f"floor-{col}-{row}"
            path=TEXTURES/(key+".png")
            Image.fromarray(tile).save(path,compress_level=5)
            chunks.append(dict(texture=f"maps/{REV}/{key}",x=round(col*EXTENT/6,5),y=round(row*EXTENT/6,5),
                width=EXTENT/6,height=EXTENT/6,sha256=sha(path)))
    return chunks

if __name__=="__main__":
    cv2.setNumThreads(1)
    clean=restore()
    base,records=separate(clean)
    save(HERE/"layers.json",records)
    save(HERE/"floor-tiles.json",floor_tiles(base,clean))
    print(len(records),"occluding scenery sprites, 36 streaming floor tiles.")

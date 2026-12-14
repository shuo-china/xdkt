
"""Compose newly generated town terrain and transparent loose props; never alter navigation."""
import json,sys,math,hashlib,importlib
from pathlib import Path
import numpy as np
import cv2
from PIL import Image,ImageDraw,ImageOps
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
d=importlib.import_module('mengzhong-detail-review')
REV='mengzhong-redrawn-town-20261205'
d.REV=REV
d.REL=f'maps/{REV}'
d.DEST=d.RES/'maps'/REV
OUT=ROOT.parent/'outputs'/REV
ART=ROOT/'art-source/maps'/REV
FLOOR_TILE=1024

def paint_texture(a,dims):
    # Mirror the sampled hand-painted material so the boundary texels and tangents match.
    hh,ww=a.shape[:2]
    sample=cv2.resize(a,(dims[0],dims[1]),interpolation=cv2.INTER_AREA)
    double=np.concatenate((sample,sample[:,::-1]),axis=1)
    return np.concatenate((double,double[::-1]),axis=0).copy().astype(np.float32)

def materials():
    sheet=np.asarray(Image.open(ART/'terrain.png').convert('RGB'))
    h,w=sheet.shape[:2]; H=h//2; W=w//2
    trim=15
    grass=paint_texture(sheet[trim:H-trim,trim:W-trim],(512,512))
    stone=paint_texture(sheet[trim:H-trim,W+trim:w-trim],(400,360))
    dirt=paint_texture(sheet[H+trim:h-trim,trim:W-trim],(512,512))
    return grass,stone,dirt

def world(s,c,r):
    X=c*FLOOR_TILE+np.arange(FLOOR_TILE)[None,:]; Y=r*FLOOR_TILE+np.arange(FLOOR_TILE)[:,None]
    x=((X*s['sourceWidth']/8192-s['sourceWidth']/2)/3.12+627).astype(np.float32)
    y=((Y*s['sourceHeight']/8192-s['sourceHeight']/2)/3.12+616).astype(np.float32)
    return X,Y,x,y

def blur(v,sigma=2):return cv2.GaussianBlur(v,(0,0),sigma)

def render_floor(s):
    tgrass,tstone,tearth=materials()
    grassMean=tgrass.mean(axis=(0,1));dirtMean=tearth.mean(axis=(0,1));stoneMean=tstone.mean(axis=(0,1))
    print(dict(grass=grassMean.round(1).tolist(),soil=dirtMean.round(1).tolist(),stone=stoneMean.round(1).tolist()))
    assert grassMean[1]-grassMean[2]>21 and dirtMean[0]-dirtMean[1]>9 and stoneMean[0]-stoneMean[1]<36
    # Recover the original artist-authored material boundary, not color, so roads remain on their registered geometry.
    old_g,old_s,old_e,_=d.materials()
    samples=np.array([old_g.mean(axis=(0,1)),old_s.mean(axis=(0,1)),old_e.mean(axis=(0,1))],np.float32)
    matrix=samples/samples.sum(axis=1,keepdims=True)
    inv=np.linalg.inv(matrix)
    out={}; shared=None
    for t in s['floorChunks']:
        c=round(t['x']/t['width']);r=round(t['y']/t['height']);texture=t['texture']
        if not (2<=c<=5 and 2<=r<=5):
            if shared is None: shared=d.save_asset(Image.fromarray(np.uint8(tgrass)),'meadow',texture)
            out[texture]={k:shared[k] for k in ('texture','sha256')}
            continue
        orig=np.array(Image.open(d.RES/(texture+'.png')).convert('RGB'),np.float32)
        X,Y,x,y=world(s,c,r)
        diffuse=blur(orig,2.2)
        chroma=diffuse/np.maximum(1,diffuse.sum(axis=2,keepdims=True))
        ratios=np.maximum(0,chroma@inv)
        ratios/=np.maximum(.001,ratios.sum(axis=2,keepdims=True))
        # Broad terrain and main pavement are unambiguous away from actual borders.
        main=(((x>84)&(x<1168)&(y>583)&(y<647)) | ((x>601)&(x<652)&(y>125)&(y<1116)) | ((x>458)&(x<795)&(y>447)&(y<799)))
        # The two side roads wear to dirt before the wall; preserve those before classification.
        main&=(x>130)&(x<1122)
        corners=((y>653)&(y<679)&(((x>428)&(x<454))|((x>799)&(x<825))))
        lowTurf=(ratios[:,:,0]>.82)
        ratios=np.where(main[...,None],np.array([0,1,0],np.float32),ratios)
        ratios=np.where((corners&lowTurf)[...,None],np.array([0,0,1],np.float32),ratios)
        # Regenerated buildings and inn supply their own footings. Remove the
        # rectangular support baked for earlier compounds, retaining dirt routes.
        legacy_inn=(x>761)&(x<1017)&(y>264)&(y<373)
        legacy_se=((x>798)&(x<882)&(y>928)&(y<959))|((x>799)&(x<861)&(y>1031)&(y<1060))
        old_foundations=legacy_inn|legacy_se
        if np.any(old_foundations):
            soils=np.clip(ratios[:,:,2],0,1)
            no_slab=np.stack((1-soils,np.zeros_like(soils),soils),axis=2)
            ratios=np.where(old_foundations[...,None],no_slab,ratios)
        # Avoid noisy tiny classifier islands within clean areas.
        ratios=np.stack([blur(ratios[:,:,j],1.25) for j in range(3)],axis=2)
        ratios/=np.maximum(.001,ratios.sum(axis=2,keepdims=True))
        g=tgrass[Y%tgrass.shape[0],X%tgrass.shape[1]]
        st=tstone[Y%tstone.shape[0],X%tstone.shape[1]]
        e=tearth[Y%tearth.shape[0],X%tearth.shape[1]]
        weight=np.clip(diffuse.mean(axis=2)/(ratios@samples.mean(axis=1)),.87,1.09)
        weight=blur(weight,12)
        value=(g*ratios[:,:,0,None]+st*ratios[:,:,1,None]+e*ratios[:,:,2,None])*weight[...,None]
        edge=np.zeros((FLOOR_TILE,FLOOR_TILE),np.float32)
        if c==2:edge=np.maximum(edge,d.smooth((68-(X-c*FLOOR_TILE))/68))
        if c==5:edge=np.maximum(edge,d.smooth((68-(c*FLOOR_TILE+FLOOR_TILE-1-X))/68))
        if r==2:edge=np.maximum(edge,d.smooth((68-(Y-r*FLOOR_TILE))/68))
        if r==5:edge=np.maximum(edge,d.smooth((68-(r*FLOOR_TILE+FLOOR_TILE-1-Y))/68))
        value=value*(1-edge[...,None])+g*edge[...,None]
        new=np.uint8(np.clip(np.rint(value),0,255))
        assert np.mean(np.abs(new.astype(float)-orig))>2.3, (c,r)
        row=d.save_asset(Image.fromarray(new),f'terrain-{c}-{r}',texture)
        out[texture]={k:row[k] for k in ('texture','sha256')}
    return out


def clean_alpha(im,primary=False):
    rgba=np.array(im.convert('RGBA')).copy()
    rgb=rgba[:,:,:3].astype(np.int16); a=rgba[:,:,3]
    red,green,blue=rgb.transpose(2,0,1)
    fringe=((red>202)&(red-green>125)&(red-blue>82))|((red>201)&(green>200)&(np.minimum(red,green)-blue>149))|((green>180)&(green-np.maximum(red,blue)>100))
    a[fringe|(a<18)]=0
    if primary:
        n,labels,stats,_=cv2.connectedComponentsWithStats(np.uint8(a>24))
        if n>1:
            major=1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
            keep=cv2.dilate(np.uint8(labels==major),np.ones((4,4),np.uint8))>0
            a[~keep]=0
    return Image.fromarray(rgba)

def alpha_trim(im):
    alpha=im.getchannel('A')
    if alpha.getextrema()[0]>10: raise ValueError('Opaque source, no transparent background')
    box=alpha.point(lambda p:255 if p>=19 else 0).getbbox()
    if not box: raise ValueError('Empty art cell')
    return im.crop(box)

def resize_asset(im,w,h,mode='fit'):
    im=alpha_trim(im)
    if mode=='fill':
        return im.resize((w,h),Image.Resampling.LANCZOS)
    im.thumbnail((w,h),Image.Resampling.LANCZOS)
    result=Image.new('RGBA',(w,h))
    # Scale a low-resolution framed object up only when an original needs larger dimensions.
    if max(im.width/w,im.height/h)<.96:
        scale=min(w/im.width,h/im.height)
        im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS)
    result.alpha_composite(im,((w-im.width)//2,h-im.height))
    return result

def loose_assets(s):
    names={p['assetId']:p for p in s['props']}
    atlas=Image.open(ART/'loose.png').convert('RGBA'); W,H=atlas.size
    cellmap={}

    frame={1:(449,164,824,334),2:(878,88,1254,365),3:(12,452,413,776),4:(473,507,797,725),
           5:(913,505,1245,737),6:(70,879,345,1160),7:(421,779,870,1227),8:(883,944,1245,1140)}
    for i,box in frame.items(): 
        region=atlas.crop(tuple(round(v*dim/1254) for v,dim in zip(box,(W,H,W,H))))
        cellmap[i]=alpha_trim(clean_alpha(region,primary=i in (2,4,5,6,7)))
    tree_file=ART/'tree.png'
    cellmap[0]=alpha_trim(clean_alpha(Image.open(tree_file),primary=True)) if tree_file.exists() else ImageOps.mirror(cellmap[7])

    mapped={
      'field-tree':0,'courtyard-west-tree':7,'courtyard-side-tree':0,'inn-north-tree':7,
      'inn-east-tree':0,'pond-west-tree':0,'pond-south-tree':7,'residence-north-tree':7,'residence-east-tree':0,
      'field-grass-1':1,'field-grass-2':8,'field-grass-3':1,'field-grass-4':8,
      'field-rock':4,'field-shrub':2,'courtyard-east-tree':2,'pond-north-tree':2,
      'courtyard-stepping-stone':5,'laundry-line':3,'outdoor-anvil':6
    }
    result={};all_props={}
    for key,k in mapped.items():
        old=s['assets'][key]; art=cellmap[k]
        if key in ('field-grass-3','field-grass-4'):art=ImageOps.mirror(art)
        # Use native high resolution for new tree atlases; retain placement (the map supplies world sizing).
        w,h=(479,490) if (k in (0,7)) else (old['width'],old['height'])
        # Metadata uses source preset but preserve texel-frame dimensions by choosing nearest valid source.
        template=(s['assets']['field-tree']['texture'] if (k in (0,7)) else old['texture'])
        result[key]=d.save_asset(resize_asset(art,w,h),key,template)
    for key,f,mode in [('pond-main','pond','fill'),('plaza-dragon-inlay','inlay','fill')]:
        old=s['assets'][key]
        im=clean_alpha(Image.open(ART/(f+'.png')),primary=f=='pond')
        if f=='inlay':im.putalpha(im.getchannel('A').point(lambda a:round(.46*a)))
        art=resize_asset(im,old['width'],old['height'],mode)
        result[key]=d.save_asset(art,key,old['texture'])
    return result

def main():
    d.OUT=OUT; d.DEST.mkdir(parents=True,exist_ok=True)
    folder=d.read(ROOT/'art-source/maps/mengzhong-unified-town-20261205/directory.meta')
    folder['uuid']=d.uid('folder');d.write(d.DEST.with_suffix('.meta'),folder)
    m=d.read(OUT/'baseline-map.json')
    s=m['scene']
    d.write(OUT/'environment-patch.json',{'floors':render_floor(s),'assets':loose_assets(s)})
if __name__=='__main__':main()


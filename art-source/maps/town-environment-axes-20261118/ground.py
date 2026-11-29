"""Compose all town floor chunks in continuous world coordinates without moving either shore."""
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

from art import HERE, ROOT, OUT, ORIGINALS, TEXTURES, SCENE, MAP, READ, write, sprites

HISTORY = ROOT.parent / "outputs"
ROAD_HISTORY = HISTORY / "town-road-ground-dressing-20261115"


def periodic(name, size):
    image=Image.open(ORIGINALS/(name+".png")).convert("RGB").resize((size,size),Image.Resampling.LANCZOS)
    array=np.array(image,dtype=np.float32)
    overlap=size//6
    weight=np.linspace(0,1,overlap,dtype=np.float32)[None,:,None]
    def wrap(a):
        joined=a[:,:-overlap].copy()
        joined[:,:overlap]=a[:,-overlap:]*(1-weight)+a[:,:overlap]*weight
        return joined
    array=wrap(wrap(array).transpose(1,0,2)).transpose(1,0,2)
    return np.clip(array,0,255).astype('uint8').copy()


def sample(tile,gx,gy,warp):
    # Perturb the sampling position very gently over the whole world; no chunk-local seed or reset.
    x=gx+warp*(np.sin(gy/289+gx/593)+.6*np.sin(gy/119))
    y=gy+warp*(np.sin(gx/271-gy/571)+.6*np.sin(gx/133))
    return cv2.remap(tile,(x%tile.shape[1]).astype('float32'),(y%tile.shape[0]).astype('float32'),
                     cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)


def water_mask(image, prior=False):
    a=np.asarray(image.convert('RGBA')).astype('int16')
    r,g,b,alpha=np.moveaxis(a,2,0)
    wet=(b>r+14)&(g>r+10)&(alpha>90)
    if prior:wet=(b>r+20)&(b>g)&(alpha>90)
    count,lab,stats,_=cv2.connectedComponentsWithStats(wet.astype('uint8'))
    assert count>1
    wet=lab==1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
    return ndimage.binary_fill_holes(wet)


def shore(sprite, reference):
    """Fit a smooth displacement field through corresponding points around the closed shore."""
    from scipy.interpolate import RBFInterpolator
    source=water_mask(sprite)
    target=water_mask(reference,True)
    def contour(mask):
        # Reeds and lily leaves interrupt the colour mask but do not indent the physical bank.
        radius=max(3,round(mask.shape[1]*.024))
        hull=cv2.morphologyEx(mask.astype('uint8'),cv2.MORPH_CLOSE,
                              cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(radius*2+1,radius*2+1)))
        smooth=cv2.GaussianBlur(hull.astype('float32'),(0,0),max(1,mask.shape[1]*.006))
        outlines,_=cv2.findContours((smooth>.5).astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        pts=max(outlines,key=cv2.contourArea)[:,0,:].astype('float64')
        pts=np.vstack([pts,pts[0]])
        dist=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
        ts=np.linspace(0,dist[-1],144,endpoint=False)
        ring=np.stack([np.interp(ts,dist,pts[:,c]) for c in range(2)],axis=1)
        return ndimage.gaussian_filter1d(ring,.85,axis=0,mode='wrap')
    sr,tr=contour(source),contour(target)
    lo,hi=tr.min(axis=0),tr.max(axis=0)
    slo,shi=sr.min(axis=0),sr.max(axis=0)
    projected=(sr-slo)*(hi-lo)/(shi-slo)+lo
    shift=min(range(len(tr)),key=lambda k:np.square(np.roll(projected,k,axis=0)-tr).sum())
    offset=np.roll(projected,shift,axis=0)-tr
    h,w=reference.height,reference.width
    border=np.float64([[-15,-15],[w/2,-15],[w+15,-15],[w+15,h/2],
                       [w+15,h+15],[w/2,h+15],[-15,h+15],[-15,h/2]])
    field=RBFInterpolator(np.r_[tr,border],np.r_[offset,np.zeros_like(border)],
                           kernel='thin_plate_spline',smoothing=14)
    step=3
    yy,xx=np.meshgrid(np.arange(0,h+step,step),np.arange(0,w+step,step),indexing='ij')
    delta=field(np.stack((xx,yy),axis=-1).reshape(-1,2)).reshape(*xx.shape,2).astype('float32')
    gy,gx=np.indices((h,w),dtype=np.float32)
    motion=cv2.remap(delta,gx/step,gy/step,cv2.INTER_LINEAR)
    map_x=(gx+motion[:,:,0]-lo[0])*(shi[0]-slo[0])/(hi[0]-lo[0])+slo[0]
    map_y=(gy+motion[:,:,1]-lo[1])*(shi[1]-slo[1])/(hi[1]-lo[1])+slo[1]
    remapped=cv2.remap(np.asarray(sprite.convert('RGBa')),map_x.astype('float32'),map_y.astype('float32'),cv2.INTER_CUBIC)
    registered=Image.fromarray(remapped,"RGBa").convert("RGBA")
    visible=water_mask(registered)
    union=np.count_nonzero(visible|target)
    return registered,{"waterIoU":round(np.count_nonzero(visible&target)/union,4),
                       "priorWater":int(target.sum()),"newWater":int(visible.sum())}


def make():
    grass=periodic("grass",660)
    road=periodic("road",620)
    # Preserve the irregular 22px shoulders and all registered road-dressing locations.
    mask=np.asarray(Image.open(ROAD_HISTORY/"../town-editor-reference-axis-20261113/road-mask.png").convert('L'))>127
    signed=cv2.distanceTransform(mask.astype('uint8'),cv2.DIST_L2,5)-cv2.distanceTransform((~mask).astype('uint8'),cv2.DIST_L2,5)
    edge=Image.open(ROOT/"art-source/maps/town-road-soft-ponds-20261113/creation/edge-grunge.png").convert('L')
    jitter=np.asarray(edge.resize((512,512),Image.Resampling.LANCZOS)).astype('float32')
    coarse=edge.resize((6144,6144),Image.Resampling.BILINEAR)
    previous=Image.open(ROAD_HISTORY/"ground-after.png").convert("RGB")
    previous_clean=Image.open(ROAD_HISTORY/"ground-before.png").convert("RGB")
    macro=Image.open(HISTORY/"town-ground-layered-calm-20261113/meadow-variation-mask.png").convert("L")
    decals=Image.open(HISTORY/"town-ground-layered-calm-20261113/ground-details.png").convert("RGBA")
    floor=Image.new('RGBA',(6144,6144))
    for c in SCENE["floorChunks"]:
        x,y,w,h=[c[k] for k in ('x','y','width','height')]
        box=(x,y,x+w,y+h)
        gy,gx=np.indices((h,w),dtype=np.float32);gx+=x;gy+=y
        lawn=sample(grass,gx,gy,35).astype('float32')
        tone=(np.asarray(macro.crop(box),dtype='float32')/255-.35)*10
        lawn+=tone[:,:,None]*np.array([.7,.8,.25],dtype='float32')
        # Gently lower microcontrast under the magical gate while keeping the material continuous.
        grit=sample(road,gx,gy,8).astype('float32')
        quiet=np.maximum(0,1-((gx-3072)/155)**2-((gy-3171)/125)**2)[:,:,None]
        grit+=(np.median(road.reshape(-1,3),axis=0)-grit)*quiet*.55
        shoulder=np.asarray(coarse.crop(box),dtype='float32')*.2+jitter[gy.astype(int)%512,gx.astype(int)%512]*.45-128*.65
        weight=np.clip((signed[y:y+h,x:x+w]+np.clip(shoulder,-8,8)+6)/14,0,1)
        weight=(weight*weight*(3-2*weight))[:,:,None]
        mixed=lawn*(1-weight)+grit*weight
        detail=np.asarray(previous.crop(box),dtype='int16')-np.asarray(previous_clean.crop(box),dtype='int16')
        rgb=np.clip(mixed+detail,0,255).astype('uint8')
        part=Image.fromarray(rgb).convert('RGBA')
        part.alpha_composite(decals.crop(box))
        floor.paste(part,(x,y))
    receipts={}
    for key,sprite in zip(['existing','south'],sprites('ponds',2)):
        x,y,w,h=MAP['ponds'][key]['placement']
        pad=32;box=(x-pad,y-pad,x+w+pad,y+h+pad)
        pond,receipts[key]=shore(sprite,previous.crop(box))
        floor.alpha_composite(pond,(box[0],box[1]))
        floor.crop(box).save(OUT/(key+"-bank.png"))
    write(OUT/"water-registration.json",receipts)
    for c in SCENE['floorChunks']:
        x,y=c['x'],c['y']
        dest=TEXTURES/(c['texture'].rsplit('/',1)[1]+'.png')
        floor.crop((x,y,x+c['width'],y+c['height'])).save(dest,compress_level=6)
    floor.thumbnail((1536,1536),Image.Resampling.LANCZOS)
    floor.save(OUT/"terrain.png")
    print(receipts)


if __name__=="__main__":
    make()

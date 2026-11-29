"""Native PNG terrain repair: no new art, no subject or collision relocation."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps,ImageFilter,ImageChops
from scipy.ndimage import distance_transform_edt
import numpy as np
import json,random,hashlib,shutil,math
R=Path(__file__).resolve().parent;OLD=R.parent/'town-natural-approved-20261112';EDITOR=R.parent/'town-layout-editor-20261112'
REV=R.name;S=6144;AX=2700;AY=2700*565/924;TOP=(3072,1520)
read=lambda p:json.loads(Path(p).read_text(encoding='utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def dump(p,v):
    p=R/p;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
for folder in ['sources','layers','assets','ground-chunks','qa']:(R/folder).mkdir(exist_ok=True)
registry={};native=read(EDITOR/'sources.json')
def original(key,path):
    path=Path(path);dest=R/'sources'/f'{key}.png'
    if dest.exists():assert sha(path)==sha(dest)
    else:shutil.copyfile(path,dest)
    registry[key]={'original':str(path),'copy':dest.relative_to(R).as_posix(),'sha256':sha(path),'art_source':'existing'}
    return Image.open(dest).convert('RGBA')
grass_src=original('grass',native['assets']['grass-top-b']['original'])
tiles=[original('road-'+str(i),native['assets']['dirt-road-'+str(i)]['original']) for i in range(12,18)]
road_candidates=read(EDITOR/'road-candidates.json')
original('road-rounded-corner',native['assets']['original-road-rounded-corner']['original'])
corner=original('road-broad-corner',next(v['path'] for v in road_candidates if Path(v['path']).name.startswith('Tile_Road_18_')))
old_sources=read(OLD/'source-assets.json')
water1=original('water-bank',old_sources['originals']['water-1']['original'])
water5=original('water-fill',old_sources['originals']['water-5']['original'])

# Recreate the approved grass texture with its original seed and original RGB pixels.
rng=random.Random(2026111205);patch=grass_src.crop((84,58,221,119)).convert('RGB')
base=patch.resize((512,228),Image.Resampling.BICUBIC);grass=Image.new('RGB',(S,S))
for y in range(0,S,228):
    for x in range(0,S,512):grass.paste(base,(x,y))
blend=Image.new('L',(500,300));ImageDraw.Draw(blend).rectangle((50,50,450,250),fill=255);blend=blend.filter(ImageFilter.GaussianBlur(27))
for y in range(-200,S,160):
    for x in range(-300,S,290):
        rng.randrange(1);p=patch.copy()
        if rng.random()<.5:p=ImageOps.mirror(p)
        if rng.random()<.5:p=ImageOps.flip(p)
        grass.paste(p.resize((500,300),Image.Resampling.BICUBIC),(x+rng.randrange(-40,41),y+rng.randrange(-25,26)),blend)
grass.save(R/'layers/grass.png',optimize=True)

# Read the uneven alpha edges of native road tiles in their logical ground plane.
# These are measured silhouettes, not a noise-painted road border.
def profile(tile,side):
    a=np.array(tile.getchannel('A'));ts=np.linspace(-.45,.45,256);ns=np.linspace(.30,.72,240);result=[]
    for t in ts:
        if side==0:u,v=t*np.ones_like(ns),ns
        elif side==1:u,v=t*np.ones_like(ns),-ns
        elif side==2:u,v=ns,t*np.ones_like(ns)
        else:u,v=-ns,t*np.ones_like(ns)
        x=np.rint(100+83*(u-v)).astype(int);y=np.rint(60+50*(u+v)).astype(int)
        x=np.clip(x,0,199);y=np.clip(y,0,119);valid=ns[a[y,x]>128]
        result.append(float(valid.max() if len(valid) else .5)-.5)
    v=np.array(result);return np.clip(v-np.median(v),-.10,.10)
profiles=[profile(tile,side) for tile in tiles for side in range(4)]
prng=random.Random(202611121942);edge_profiles=[]
for side in range(4):
    values=[]
    for _ in range(24):
        q=prng.choice(profiles).copy()
        if prng.random()<.5:q=q[::-1]
        values.extend(q)
    edge_profiles.append(np.array(values))
def edge(t,side):
    q=edge_profiles[side];return np.interp(np.clip(t,0,1),np.linspace(0,1,len(q)),q)*.075
def envelope(t):return (1-np.exp(-(np.abs(t-.5)/.13)**4))*np.sin(np.pi*np.clip(t,0,1))
def centre(t,axis):
    phase=.8 if axis else 0
    return .5+envelope(t)*(.0085*np.sin(4*np.pi*t+phase)+.0035*np.sin(9*np.pi*t+1.2+phase))
mask=np.zeros((S,S),dtype='uint8')
xx=np.arange(S,dtype='float32')[None,:]
for row in range(0,S,192):
    yy=np.arange(row,min(row+192,S),dtype='float32')[:,None]
    u=((yy-TOP[1])/AY+(xx-TOP[0])/AX)/2;v=((yy-TOP[1])/AY-(xx-TOP[0])/AX)/2
    eu,ev=envelope(u),envelope(v);cu,cv=centre(u,0),centre(v,1)
    # A single cross remains: slow shoulder variation plus the original small notches.
    uroad=(v>cu-.0425+edge(u,0)*eu)&(v<cu+.0425+edge(u,1)*eu)
    vroad=(u>cv-.0425+edge(v,2)*ev)&(u<cv+.0425+edge(v,3)*ev)
    mask[row:row+len(yy)]=np.where((uroad|vroad)&(u>=0)&(u<=1)&(v>=0)&(v<=1),255,0)
paving=Image.fromarray(mask)

# Use the original convex road end's complement to round all four grass wedges.
# A larger supported radius avoids the old tiny chamfer and pin-like grass tips.
turn=corner.getchannel('A').filter(ImageFilter.GaussianBlur(1.0)).point(lambda v:255 if v>=128 else 0);aa=np.array(turn)
upper=np.array([(y,np.flatnonzero(aa[y]>128).max()) for y in range(20,35)])
lower=np.array([(y,np.flatnonzero(aa[y]>128).max()) for y in range(86,101)])
m1,b1=np.polyfit(upper[:,0],upper[:,1],1);m2,b2=np.polyfit(lower[:,0],lower[:,1],1)
ty=(b2-b1)/(m1-m2);tx=m1*ty+b1;tip=np.array([tx,ty]);ideal=Image.new('L',(800,480))
base_x=tx-36
ImageDraw.Draw(ideal).polygon([(base_x*4,(base_x-b1)/m1*4),(tx*4,ty*4),(base_x*4,(base_x-b2)/m2*4)],fill=255)
cap=ImageChops.subtract(ideal.resize(turn.size,Image.Resampling.LANCZOS),turn).point(lambda v:255 if v>=160 else 0)
scale=7.0;corners=[]
for name,where,A in [('west',(.4575,.5425),np.array([[scale,0],[0,scale]])),('east',(.5425,.4575),np.array([[-scale,0],[0,scale]])),
 ('north',(.4575,.4575),np.array([[0,scale*AX/AY],[scale*AY/AX,0]])),('south',(.5425,.5425),np.array([[0,scale*AX/AY],[-scale*AY/AX,0]]))]:
    u,v=where;center=np.array([TOP[0]+AX*(u-v),TOP[1]+AY*(u+v)]);b=cap.getbbox()
    support=np.array([[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]]);coords=(A@(support-tip).T).T+center
    lo=np.floor(coords.min(axis=0)-3).astype(int);hi=np.ceil(coords.max(axis=0)+3).astype(int);inverse=np.linalg.inv(A);translation=inverse@(lo-center)+tip
    coeff=(*inverse[0],translation[0],*inverse[1],translation[1]);piece=cap.transform(tuple(hi-lo),Image.Transform.AFFINE,coeff,Image.Resampling.BICUBIC)
    stamp=Image.new('L',(S,S));stamp.paste(piece,tuple(lo));paving=ImageChops.lighter(paving,stamp)
    corners.append({'name':name,'nativeTip':[tx,ty],'scale':scale,'source':'road-broad-corner','offset':lo.tolist()})
paving=paving.filter(ImageFilter.GaussianBlur(1.2));paving.save(R/'qa/road-mask.png')

# Original soil RGB, with smaller native patches than the former fivefold stretch.
srng=random.Random(202611121);patches=[im.crop((64,42,136,78)).convert('RGB') for im in tiles]
soil=Image.new('RGB',(S,S));tile=patches[0].resize((216,108),Image.Resampling.BICUBIC)
for y in range(0,S,108):
    for x in range(0,S,216):soil.paste(tile,(x,y))
matte=Image.new('L',(230,140));ImageDraw.Draw(matte).rectangle((25,25,205,115),fill=255);matte=matte.filter(ImageFilter.GaussianBlur(15))
for y in range(-140,S,95):
    for x in range(-200,S,150):
        im=srng.choice(patches)
        if srng.random()<.5:im=ImageOps.mirror(im)
        if srng.random()<.5:im=ImageOps.flip(im)
        soil.paste(im.resize((230,140),Image.Resampling.BICUBIC),(x+srng.randrange(-15,16),y+srng.randrange(-10,11)),matte)
floor=Image.composite(soil,grass,paving).convert('RGBA')

# The old bank repeatedly sampled the short foam stroke at native inward 24..30.
# Sample only the original sand-to-shallow-water band (0..21), then blend into
# the original calm water tile. The contour, alpha and native collision stay fixed.
water=Image.open(OLD/'layers/water.png').convert('RGBA');a=np.asarray(water.getchannel('A'));shape=a>127
dist=distance_transform_edt(shape).astype('float32');ys,xs=np.nonzero(shape);fill=np.asarray(water5);bank=np.asarray(water1)
pixels=np.zeros((S,S,4),dtype='uint8');pixels[ys,xs]=fill[45+ys%18,64+xs%70]
sel=dist[ys,xs]<68;by,bx=ys[sel],xs[sel];distance=dist[by,bx]
along=18+(bx*.11+by*.17)%63;inward=np.minimum(distance*.50,21)
sx=np.clip(np.rint(200-along-.5145*inward).astype(int),0,199);sy=np.clip(np.rint(60+along*.6-.8575*inward).astype(int),0,119)
native_fill=pixels[by,bx,:3].astype('float32')
# A median bank profile follows depth, avoiding the old oblique repeated-sample
# streaks. Each profile colour comes from the native bank's foam-free strip.
profile_depths=np.linspace(0,21,85);profile_rgb=[];profile_along=np.linspace(24,73,100)
for depth in profile_depths:
    px=np.clip(np.rint(200-profile_along-.5145*depth).astype(int),0,199)
    py=np.clip(np.rint(60+profile_along*.6-.8575*depth).astype(int),0,119)
    strip=bank[py,px,:3];strip=strip[~((strip[:,2]>183)&(strip[:,0]<140)&(strip[:,1]>129))]
    profile_rgb.append(np.median(strip,axis=0))
profile_rgb=np.array(profile_rgb);shore=np.stack([np.interp(inward,profile_depths,profile_rgb[:,c]) for c in range(3)],axis=1)
weight=np.clip((68-distance)/22,0,1)[:,None]
pixels[by,bx,:3]=np.rint(shore*weight+native_fill*(1-weight)).astype('uint8')
# Preserve the old soft alpha contour while extending shore colour into its
# fractional-alpha rim, so no transparent-black fringe is composited into grass.
box=water.getchannel('A').getbbox();l,t,r,b=box;subshape=shape[t:b,l:r]
indices=distance_transform_edt(~subshape,return_distances=False,return_indices=True)
rim=(a[t:b,l:r]>0)&~subshape;ry,rx=np.nonzero(rim)
pixels[t+ry,l+rx,:3]=pixels[t+indices[0,ry,rx],l+indices[1,ry,rx],:3]
pixels[:,:,3]=a
water=Image.fromarray(pixels);water.save(R/'layers/water.png',optimize=True);floor.alpha_composite(water)
floor.save(R/'layers/ground.png',optimize=True)
del pixels,dist,soil,grass

data=read(OLD/'map.json');data['revision']=REV;data['terrainEdgeRevision']=REV
for chunk in data['scene']['floorChunks']:
    x,y=chunk['x'],chunk['y'];im=floor.crop((x,y,x+1024,y+1024)).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
    path=R/'ground-chunks'/(Path(chunk['texture']).name+'.png');im.save(path,optimize=True);chunk['sha256']=sha(path)
data['scene']['terrainSourceRevision']=REV
dump('map.json',data)
for p in (OLD/'assets').glob('*.png'):
    dest=R/'assets'/p.name
    if dest.exists():assert sha(p)==sha(dest)
    else:shutil.copyfile(p,dest)
preview=floor.copy()
for prop in sorted(data['scene']['props'],key=lambda o:(0 if o['layer']=='rear' else 1,o['depth'])):
    im=Image.open(R/'assets'/(prop['assetId']+'.png')).convert('RGBA');im=im.convert('RGBa').resize((round(im.width*prop['scale']),round(im.height*prop['scale'])),Image.Resampling.LANCZOS).convert('RGBA')
    preview.alpha_composite(im,(round(prop['x']-im.width*prop['pivot'][0]),round(prop['y']-im.height*prop['pivot'][1])))
preview.convert('RGB').save(R/'town-final.png',optimize=True)
preview.crop((0,800,S,5408)).resize((2048,1536),Image.Resampling.LANCZOS).convert('RGB').save(R/'town-overview-preview.jpg',quality=95)
for name,box in [('road-junction',(2360,2860,3630,3800)),('river-bank',(4010,2860,4910,3890)),('road-arm',(1550,2480,2360,3180))]:
    old=Image.open(OLD/'town-final.png').crop(box).convert('RGB');new=preview.crop(box).convert('RGB');w,h=new.size
    contact=Image.new('RGB',(w*2,h));contact.paste(old,(0,0));contact.paste(new,(w,0));contact.thumbnail((1800,1000));contact.save(R/'qa'/(name+'-before-after.jpg'),quality=95)
preview.convert('RGB').resize((3072,3072),Image.Resampling.LANCZOS).save(R/'town-3072.png',optimize=True)
dump('source-assets.json',{'revision':REV,'art_source':'existing','route':'original-game-png-composition','originals':registry,'imageGenerationCalls':0,'externalApiCalls':0})
dump('design-record.json',{'revision':REV,'previousRevision':OLD.name,'layoutUnchanged':True,'propsUnchanged':True,'collisionUnchanged':True,'waterAlphaUnchanged':True,
 'waterRepair':'Native sand/shallow strip before foam, calm native fill beyond it; no continuous foam contour.',
 'roadRepair':'Measured alpha silhouettes of native Tile_Road_12..17 for shoulders, gentle single-cross centre shifts and native Tile_Road_18 broad rounded grass-corner caps.',
 'corners':corners,'maxCentreShiftLogical':.012,'nominalRoadWidthLogical':.085,'nativeTextures':list(registry),'imageGenerationCalls':0,'externalApiCalls':0})
bundle=read(OLD/'map-bundle.json');bundle['layers'][0]['sha256']=sha(R/'layers/ground.png');bundle['name']='Town with repaired native terrain edges'
bundle['provenance']['terrainRepair']=REV;dump('map-bundle.json',bundle)
print(json.dumps({'output':str(R),'waterContourUnchanged':True,'props':len(data['scene']['props']),'sourceImages':len(registry)}))

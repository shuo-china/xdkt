from pathlib import Path
import json, hashlib
import numpy as np
from scipy import ndimage as nd
from PIL import Image
import cv2

source=Path(__file__).resolve().parent
proj=source.parents[2]
res=proj/'assets/resources'
out=proj.parent/'outputs'/source.name
orig=source/'originals'
def read(path): return json.loads(path.read_text(encoding='utf-8-sig'))
def write(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
m=read(source/'before.json')
scene=m['scene']
assets=scene['assets']
R=64/12
sprites={}
manifest=[]
widths={k:max(p['width'] for p in scene['props'] if p['assetId']==k) for k in assets}
sheets={
'rock':(3,2,'butte spires ledge boulders terrace rock-arch'),
'rim':(3,2,'rim-three rim-short rim-end rim-high rim-elbow rim-low'),
'core':(4,2,'jade-gate silk-gate well indigo-camp dais column ochre-camp copper-ore'),
'flora':(4,3,'needlegrass sage dry-thorn shale pebbles crystal stele plinth stairs cactus-pair cactus-pad silt-plates')}
def register(name,im,original):
    a=assets[name];path=res/(a['texture']+'.png')
    im.save(path,compress_level=6)
    w,h=im.size; meta=read(path.with_suffix('.png.meta'))
    details=meta['subMetas']['f9941']['userData']
    details.update(width=w,height=h,rawWidth=w,rawHeight=h,trimX=0,trimY=0)
    x,y=w/2,h/2
    details['vertices'].update(rawPosition=[-x,-y,0,x,-y,0,-x,y,0,x,y,0],uv=[0,h,w,h,0,0,w,0],minPos=[-x,-y,0],maxPos=[x,y,0])
    write(path.with_suffix('.png.meta'),meta)
    a.update(width=w,height=h,sha256=sha(path))
    sprites[name]=im;manifest.append(dict(asset=name,source=original,width=w,height=h,sha256=a['sha256']))
def cuts(profile,count):
    edges=[0];size=len(profile)
    for i in range(1,count):
        mid=round(size*i/count);r=round(size/count*.19);interval=profile[mid-r:mid+r+1]
        edges.append(mid-r+min(np.flatnonzero(interval==min(interval)),key=lambda j:abs(j-r)))
    return edges+[size]
for sheet,(cols,rows,names) in sheets.items():
    im=np.array(Image.open(orig/(sheet+'.png')).convert('RGBA'))
    mask=im[:,:,3]>190
    xs=cuts(mask.sum(0),cols);ys=cuts(mask.sum(1),rows)
    for i,name in enumerate(names.split()):
        row,col=divmod(i,cols)
        tile=im[ys[row]:ys[row+1],xs[col]:xs[col+1]].copy()
        alpha=tile[:,:,3].astype(float)
        # The generated cliff sheet has a translucent gray backdrop, separated in opacity from the rock.
        threshold=210 if sheet=='rim' else 94
        labels,_=nd.label(alpha>threshold)
        areas=np.bincount(labels.ravel());areas[0]=0
        solid=np.isin(labels,np.flatnonzero(areas>max(14,areas.max()*.007)))
        assert areas.max()>600,name
        solid=nd.binary_closing(solid,iterations=1)
        if sheet=='rim':
            alpha=255*nd.gaussian_filter(solid.astype(float),.82)
        else:
            alpha=np.where(nd.binary_dilation(solid,iterations=2),np.clip((alpha-15)*255/233,0,255),0)
            alpha=nd.gaussian_filter(alpha,.50)
        if name=='silt-plates':alpha*=.6
        tile[:,:,3]=np.rint(alpha).astype('uint8')
        rgba=Image.fromarray(tile);bbox=rgba.getchannel('A').getbbox()
        sw=min(round(widths[name]*1.33),bbox[2]-bbox[0])
        sw=max(20,sw)
        rgba=rgba.crop(bbox).convert('RGBa').resize((sw,max(4,round(sw*(bbox[3]-bbox[1])/(bbox[2]-bbox[0])))),Image.Resampling.LANCZOS).convert('RGBA')
        # Fill RGB below partially covered contour texels from the nearest covered pixel.
        data=np.array(rgba);a=data[:,:,3]; low=a<100
        if low.any():
            nearest=nd.distance_transform_edt(low,return_distances=False,return_indices=True)
            data[low,:3]=data[tuple(nearest[:,low])][:,:3]
        canvas=Image.new('RGBA',(sw+4,rgba.height+4))
        canvas.paste(Image.fromarray(data),(2,2))
        register(name,canvas,sheet+'.png')
# A sand wash is a subtle flat inward-fading patch of the new ground material.
sandim=Image.open(orig/'sand.png').convert('RGB')
prev=read(source/'before.json')['scene']['assets']['sand-wash']
oldsw=Image.open(proj/'art-source/maps/unknown-hall-field-style-20261210/originals/desert.png').convert('RGBA')
oldsw=oldsw.crop((0,oldsw.height//2,oldsw.width//2,oldsw.height))
mask=oldsw.getchannel('A');mask=mask.crop(mask.point(lambda v:255 if v>40 else 0).getbbox()).resize((160,76),Image.Resampling.LANCZOS)
alpha=nd.gaussian_filter(np.asarray(mask,dtype='float32'),3)*.13
wash_y,wash_x=np.indices(alpha.shape)
fade=np.minimum.reduce([wash_y,wash_x,alpha.shape[0]-1-wash_y,alpha.shape[1]-1-wash_x])
alpha*=np.clip((fade-1)/8,0,1)
wash=sandim.resize(mask.size,Image.Resampling.LANCZOS);wash.putalpha(Image.fromarray(alpha.astype('uint8')))
register('sand-wash',wash,'sand.png + prior wash silhouette')
for p in scene['props']:
    a=assets[p['assetId']];p['scale']=p['width']/a['width']
    # Authored feet, occupied silhouette area and gate openings retain their world-space registration.
    # Preserve landmark height on this replacement kit; the renderer uses explicit display dimensions.
assert len(sprites)==33
# Reconstruct the approved plateau border in source coordinates and smooth the signed contour
# before enlargement, to remove the stair steps on the external and internal banks.
prior_source=source.parent/'unknown-hall-field-style-20261210'
base=read(prior_source/'layout-before.json')
routes=read(prior_source/'routes.json')
ref=np.array(Image.open(proj.parent/'outputs/unknown-hall-ingame-20261210/unknown-hall-roadless.png').convert('RGB'),dtype=np.int16)
labels,_=nd.label((ref[:,:,0]-ref[:,:,1]<16)|(ref[:,:,0]-ref[:,:,2]<28))
outline=~np.isin(labels,[labels[y,x] for x,y in [[0,0]]+routes['centers']])
g=base['collisionGrid']
def bits(line):
    if not line:return '0'*g['columns']
    return ''.join(str(i%2)*int(v) for i,v in enumerate(line.split(',')))
old=np.array([list(bits(line)) for line in g['passableRle'].split(';')])=='1'
sil=nd.gaussian_filter(outline.astype('float32'),3.5)>.55
top=(nd.distance_transform_edt(sil)>7)|(nd.distance_transform_edt(~old.repeat(2,0).repeat(2,1))<3.2)
top=nd.gaussian_filter(top.astype('float32'),2.7)>.48
field=nd.gaussian_filter(nd.distance_transform_edt(top)-nd.distance_transform_edt(~top),2.6).astype('float32')
W,H=scene['sourceWidth'],int(np.ceil(scene['sourceHeight']))
field=cv2.resize(field,(W,H),interpolation=cv2.INTER_CUBIC)
sand=np.array(sandim.resize((900,900),Image.Resampling.LANCZOS),dtype='float32')
wall=np.array(Image.open(orig/'wall.png').convert('RGB').resize((500,335),Image.Resampling.LANCZOS),dtype='float32')
def fold(idx,n):
    k=np.floor(idx).astype('int32')%(2*n);return np.minimum(k,2*n-k-1)
def sample(im,x,y):return im[fold(y,im.shape[0]),fold(x,im.shape[1])]
avg=sand.mean((0,1))
overview=Image.new('RGB',(1536,1024))
for chunk in scene['floorChunks']:
    x,y,w,h=[chunk[k] for k in ('x','y','width','height')]
    yy,xx=np.ogrid[y:y+h,x:x+w]
    rows=np.arange(y,y+h)
    band=field[y:y+h,x:x+w]
    depth=70
    sides=nd.maximum_filter1d(field[max(y-depth,0):y+h,x:x+w],size=depth+1,axis=0,origin=depth//2,mode='nearest')[-h:]
    soil=sample(sand,xx+.14*yy,yy*1.22)
    soil2=sample(sand,xx*.68-yy*.22,yy*.73+xx*.12+303)
    soil=(soil*.70+soil2*.30-avg)*.82+np.array([151,125,88])
    wallrgb=sample(wall,xx*.8+yy*.22,yy*.9)
    wallrgb=wallrgb*.77+np.array([12,10,8])
    lip=np.clip(1-np.maximum(0,band)*.93,0,1)[:,:,None]
    soil*=1-.065*lip
    edge=np.clip(sides*R*.72+.5,0,1)[:,:,None]
    face=wallrgb*edge+np.array(scene['background'])*(1-edge)
    blend=np.clip(band*R*.69+.5,0,1)[:,:,None]
    tile=Image.fromarray(np.clip(soil*blend+face*(1-blend),0,255).astype('uint8'))
    path=res/(chunk['texture']+'.png');tile.save(path,compress_level=4);chunk['sha256']=sha(path)
    l,t,r,b=round(x/R),round(y/R),round((x+w)/R),round((y+h)/R)
    overview.paste(tile.resize((r-l,b-t),Image.Resampling.LANCZOS),(l,t))
for p in sorted(scene['props'],key=lambda v:(v['layer']!='rear',v['depth'])):
    im=sprites[p['assetId']].resize((max(1,round(p['width']/R)),max(1,round(p['height']/R))),Image.Resampling.LANCZOS)
    if p['flipX']:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    overview.paste(im,(round(p['x']/R-im.width/2),round(p['y']/R-im.height*p['pivot'][1])),im)
overview.save(out/'overview.png');overview.resize((768,512),Image.Resampling.LANCZOS).save(res/'art/combat-minimap/unknown-hall.png')
write(source/'art-register.json',dict(art_source='host_image',styleReference='square-forest',sourceHashes={p.name:sha(p) for p in orig.glob('*.png')},sprites=manifest))
m['revision']=source.name;scene['registrySha256']=sha(source/'art-register.json')
write(res/'data/maps/unknown-hall.json',m)
print(len(sprites),'sprites',len(scene['props']),'placements',len(scene['floorChunks']),'chunks')

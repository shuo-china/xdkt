"""Author the Unknown Hall from original material plates, independent sprite art and world-space geometry."""
from pathlib import Path
import argparse, hashlib, itertools, json, math, random
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import cv2, uuid

SOURCE=Path(__file__).resolve().parent
PROJECT=SOURCE.parents[2]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--clean-edges',action='store_true',help='Finish sprite and bank edges on the original red-rock kit.')
parser.add_argument('--ground-props',action='store_true',help='Keep complete painted silhouettes on the finished banks.')
parser.add_argument('--open-sand',action='store_true',help='Remove the central stairs and the southeast gate and stepped platform from the settled layout.')
args=parser.parse_args()
ground_props=args.ground_props or args.open_sand
clean_edges=args.clean_edges or ground_props
revision='unknown-hall-red-edges-20261210' if clean_edges else SOURCE.name
if ground_props:
    revision='unknown-hall-bank-footing-20261210'
if args.open_sand:
    revision='unknown-hall-open-sand-20261210'
OUT=PROJECT.parent/'outputs'/revision
RES=PROJECT/'assets/resources'
ASSET=RES/'maps/unknown-hall-field-style-20261210'
ORIG=SOURCE/'originals'
R=64/12
SW,SH=1536,1024
WIDTH,HEIGHT=8192,math.ceil(SH*R)
MAP='maps/unknown-hall-field-style-20261210/'
rng=random.Random(611206)
def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def metadata(template,p):
    base=read(template)
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'xdkt/'+p.relative_to(RES).as_posix()))
    return json.loads(json.dumps(base).replace(base['uuid'],uid))
def texture_meta(p,im,alpha):
    m=metadata(RES/'art/combat-minimap/boss-home.png.meta',p)
    w,h=im.size
    for sub in m['subMetas'].values():sub['displayName']=p.stem
    d=m['subMetas']['f9941']['userData']
    d.update(width=w,height=h,rawWidth=w,rawHeight=h)
    x,y=w*.5,h*.5
    d['vertices'].update(rawPosition=[-x,-y,0,x,-y,0,-x,y,0,x,y,0],uv=[0,h,w,h,0,0,w,0],minPos=[-x,-y,0],maxPos=[x,y,0])
    m['userData']['hasAlpha']=alpha
    write(p.with_suffix('.png.meta'),m)
def save_texture(p,im,alpha=False):
    im.save(p,compress_level=3)
    texture_meta(p,im,alpha)
    return digest(p)

def finish_sprite_edges(sprite,name):
    pixels=np.array(sprite)
    alpha=pixels[:,:,3]
    # Stay inside a narrow band around the visible cutout, including openings in gates.
    visible=alpha>12
    labels,count=nd.label(visible,structure=np.ones((3,3)))
    areas=np.bincount(labels.ravel(),minlength=count+1)
    isolated=(labels>0)&(areas[labels]<=5)
    clean=alpha.copy()
    clean[isolated]=0
    visible=clean>12
    inside=nd.distance_transform_edt(np.pad(visible,1))[1:-1,1:-1]
    band=inside<=3
    # Median cleanup removes spikes; subpixel coverage keeps diagonals smooth.
    filtered=nd.gaussian_filter(nd.median_filter(clean,size=3,mode='constant').astype('float32'),.65,mode='constant')
    clean[band]=np.clip(np.rint(filtered[band]),0,255)
    clean[[0,-1],:]=0
    clean[:,[0,-1]]=0
    # Extend the nearby edge colour below transparent texels for linear sampling.
    # Opaque interiors and painted shadows keep their original RGB.
    donor=clean>=48
    near,indices=nd.distance_transform_edt(~donor,return_indices=True)
    fringe=band&(clean<48)&(near<=4)
    pixels[fringe,:3]=pixels[tuple(indices[:,fringe])][:,:3]
    # A few source sheets baked their staging ground into the cutout. Only replace
    # matching matte pixels along each column's bottom edge with a contact shadow.
    if name.startswith('rim-') or name in ('dais','silk-gate','jade-gate','butte','spires','ledge','boulders','terrace','rock-arch'):
        r,g,b=pixels[:,:,:3].astype('float32').transpose(2,0,1)
        rows=np.arange(clean.shape[0])[:,None]
        foot=np.max(np.where(clean>30,rows,-1),axis=0)
        distance=foot-rows
        foot_band=(rows>clean.shape[0]*.50)&(distance>=0)&(distance<clean.shape[0]*.065)
        if name.startswith('rim-') or name in ('butte','spires','ledge','boulders','terrace','rock-arch'):
            matte=np.clip((g-.612*r)/8,0,1)*np.clip((b-.318*r)/7,0,1)
        else:
            matte=np.clip((b-.73*g)/9,0,1)*np.clip((g-.62*r)/10,0,1)
        mix=(matte*foot_band*(clean>0))[:,:,None]
        pixels[:,:,:3]=np.rint(pixels[:,:,:3]*(1-mix)+np.array([74,43,29])*mix).astype('uint8')
        clean=np.rint(clean*(1-.68*mix[:,:,0])).astype('uint8')
    pixels[:,:,3]=clean
    return Image.fromarray(pixels)
ASSET.mkdir(exist_ok=True);OUT.mkdir(exist_ok=True)
write(ASSET.with_suffix('.meta'),metadata(RES/'art/combat-minimap.meta',ASSET))
mapdata=read(SOURCE/'layout-before.json')
routes=read(SOURCE/'routes.json')
source_layout=PROJECT.parent/'outputs/unknown-hall-ingame-20261210/unknown-hall-roadless.png'
ref=np.array(Image.open(source_layout).convert('RGB')).astype(np.int16)
# Read only the authored plateau silhouettes. No colour from the overview is used for runtime art.
dark=(ref[:,:,0]-ref[:,:,1]<16)|(ref[:,:,0]-ref[:,:,2]<28)
labels,_=nd.label(dark)
void_ids=[labels[y,x] for x,y in [[0,0]]+routes['centers']]
assert len(set(void_ids))==7
outline=~np.isin(labels,void_ids)
oldgrid=mapdata['collisionGrid']
def rowbits(line):
    if not line:return '0'*oldgrid['columns']
    return ''.join(str(i%2)*int(length) for i,length in enumerate(line.split(',')))
old=np.array([list(rowbits(line)) for line in oldgrid['passableRle'].split(';')])=='1'
old=old.repeat(2,0).repeat(2,1)
# Compensate for the visible front faces of the prior draft. Preserve all verified walking widths.
sil=nd.gaussian_filter(outline.astype('float32'),3.5)>.55
interior=nd.distance_transform_edt(sil)
top=(interior>7.0)|(nd.distance_transform_edt(~old)<3.2)
top=nd.gaussian_filter(top.astype('float32'),2.7)>.48
surface=nd.distance_transform_edt(top)-nd.distance_transform_edt(~top)
render_surface=surface.astype('float32')
if clean_edges:
    smooth=nd.gaussian_filter(render_surface,2.6)
    weight=np.clip((8-np.abs(render_surface))/4,0,1)
    render_surface+=weight*(smooth-render_surface)
# Keep the confirmed contour and the entrance clear of solid prop feet.
route_img=Image.new('L',(SW,SH))
pen=ImageDraw.Draw(route_img)
for loop in routes['loops']:pen.line(list(map(tuple,loop)),fill=255,width=2)
pen.line(list(map(tuple,routes['cross'])),fill=255,width=2)
pen.line([(1151,858),(1137,846),(1092,833)],fill=255,width=2)
clear=nd.distance_transform_edt(np.asarray(route_img)==0)
walk=Image.fromarray((surface>2.2).astype('uint8')*255)
block=ImageDraw.Draw(walk)
assets={};sprites={};props=[];occupied=[];manifest=[];collision_shapes=[]
sheets={
'rocks':(3,2,['butte','spires','ledge','boulders','terrace','rock-arch']),
'ruins':(2,2,['jade-gate','silk-gate','well','indigo-camp']),
'dressing':(3,3,['needlegrass','sage','dry-thorn','shale','pebbles','crystal','stele','plinth','stairs']),
'landmarks':(2,2,['dais','column','ochre-camp','copper-ore']),
'desert':(2,2,['cactus-pair','cactus-pad','sand-wash','silt-plates']),
'rims':(3,2,['rim-three','rim-short','rim-end','rim-high','rim-elbow','rim-low'])}
def breaks(a,n,axis):
    profile=np.count_nonzero(a>35,axis=axis);size=len(profile)
    cuts=[0]
    for i in range(1,n):
        mid=round(size*i/n);band=round(size/n*.14)
        region=profile[mid-band:mid+band+1]
        cuts.append(mid-band+min(np.where(region==region.min())[0],key=lambda index:abs(index-band)))
    return cuts+[size]
for sheet,(cols,rows,names) in sheets.items():
    arr=np.array(Image.open(ORIG/(sheet+'.png')).convert('RGBA'))
    xs=breaks(arr[:,:,3],cols,0);ys=breaks(arr[:,:,3],rows,1)
    for i,name in enumerate(names):
        row,col=divmod(i,cols)
        data=arr[ys[row]:ys[row+1],xs[col]:xs[col+1]].copy()
        alpha=data[:,:,3]
        # Remove isolated artefacts and pixels from the next sprite without trimming legitimate fronds.
        labels,num=nd.label(alpha>12);areas=np.bincount(labels.ravel());areas[0]=0
        dominant=areas.argmax()
        candidates=np.flatnonzero(areas>max(30,areas[dominant]*.02))
        interior_ids=[dominant]
        for cid in candidates:
            yy,xx=np.where(labels==cid)
            if .07*alpha.shape[1]<xx.mean()<.93*alpha.shape[1] and .07*alpha.shape[0]<yy.mean()<.93*alpha.shape[0]:interior_ids.append(cid)
        largest=np.isin(labels,interior_ids)
        keep=nd.distance_transform_edt(~largest)<max(data.shape[:2])*.1
        alpha[~keep]=0
        ghost=(np.ptp(data[:,:,:3].astype(int),axis=2)<20)&(alpha<205)
        data[ghost,:3]=[53,41,39];alpha[ghost]=(alpha[ghost]*.55).astype('uint8')
        # Tone the pale matte in generated sandstone contact shadows to match the dark ochre floor.
        if sheet in ['rocks','rims']:
            rr,gg,bb=data[:,:,:3].astype('float32').transpose(2,0,1)
            shadow=np.clip((70-(rr-gg))/15,0,1)*np.clip((24-(gg-bb))/8,0,1)*np.clip((bb-63)/20,0,1)
            shadow*=np.indices(alpha.shape)[0]>np.quantile(np.where(alpha>30)[0],.52)
            data[:,:,:3]=(data[:,:,:3]*(1-shadow[:,:,None])+np.array([68,39,28])*shadow[:,:,None]).astype('uint8')
            alpha[:]=(alpha*(1-.64*shadow)).astype('uint8')
        if name in ['sand-wash','silt-plates']:
            feather=np.clip(nd.distance_transform_edt(alpha>16)/11,0,1)
            alpha[:]=(alpha*feather*(.65 if name=='sand-wash' else .58)).astype('uint8')
        bbox=Image.fromarray(alpha).point(lambda v:255 if v>8 else 0).getbbox()
        sprite=Image.fromarray(data).crop(bbox)
        if clean_edges:
            sprite=finish_sprite_edges(sprite,name)
        sprites[name]=sprite
        p=ASSET/(name+'.png');sha=save_texture(p,sprite,True)
        assets[name]=dict(texture=MAP+name,width=sprite.width,height=sprite.height,sha256=sha)
        manifest.append(dict(asset=name,original=sheet+'.png',cell=[col,row],sha256=sha))
def add(name,x,y,width,*,solid=True,ground=False,foot=.84,occupy=True,flip=False):
    im=sprites[name];height=width*im.height/im.width
    props.append(dict(assetId=name,x=round(x*R,3),y=round(y*R,3),width=round(width*R,3),height=round(height*R,3),scale=width*R/im.width,pivot=[.5,foot],rotation=0,depth=round(y*R,3),layer='rear' if ground else 'objects',flipX=flip))
    if occupy:occupied.append((x,y,width*.45))
    shapes=[]
    collision_shapes.append(shapes)
    def ellipse(cx,cy,rx,ry):
        shapes.append((cx-rx,cy-ry,cx+rx,cy+ry))
    if solid:
        if name in ['jade-gate','silk-gate','rock-arch']:
            for offset in [-.33,.30]:ellipse(x+width*offset,y,width*.096,max(2,width*.06))
        else:ellipse(x,y,width*.32,max(2.2,height*.115))
# Main landmarks: feet and entrance floor use distinct draw layers.
add('dais',1150,844,93,solid=False,ground=True,foot=.57)
add('silk-gate',1151,824,65)
add('jade-gate',297,110,71)
add('well',1400,248,33);add('well',409,157,21)
add('indigo-camp',131,733,48);add('ochre-camp',122,365,46)
add('spires',1257,94,42);add('terrace',805,92,61)
add('copper-ore',646,707,29);add('crystal',628,699,14)
add('stele',367,125,13);add('column',1060,329,18)
add('plinth',391,377,15);add('stairs',766,505,34,solid=False,ground=True,foot=.66)
add('ledge',667,425,36);add('shale',691,429,12,solid=False,ground=True)
add('boulders',1009,498,24);add('sage',1028,495,8,solid=False)
def spaced(x,y,rad):
    return all((a-x)**2+(b-y)**2>(r+rad)**2 for a,b,r in occupied)
# Boulders sit along the escarpment, leaving junctions and walking bands open.
rocks=['butte','boulders','ledge','terrace','spires','rock-arch']
for _ in range(18000):
    x,y=rng.randrange(8,SW-8),rng.randrange(8,SH-8)
    if not 3<surface[y,x]<23:continue
    name=rng.choices(rocks,weights=[20,31,26,15,6,2])[0]
    width=rng.uniform(20,56)
    if surface[y,x]<width*.22 or clear[y,x]<9+width*.36 or not spaced(x,y,width*.48):continue
    add(name,x,y,width,flip=rng.random()<.22)
# Small cliff chains occupy selected outer and inner banks; joints follow the local contour tangent.
rim_contours,_=cv2.findContours((surface>10).astype('uint8'),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
for contour in rim_contours:
    points=contour[:,0,:]
    if len(points)<350:continue
    j=rng.randrange(40)
    while j<len(points):
        x,y=map(int,points[j]);near=points[(j+9)%len(points)]-points[(j-9)%len(points)]
        if abs(int(near[0]))<5 or clear[y,x]<22 or not spaced(x,y,6):
            j+=12;continue
        if rng.random()<.45:
            j+=rng.randrange(34,80);continue
        for k in range(rng.randint(2,4)):
            if j>=len(points):break
            x,y=map(int,points[j]);near=points[(j+8)%len(points)]-points[(j-8)%len(points)]
            width=rng.uniform(15,26)
            if abs(int(near[0]))<4 or clear[y,x]<12+width*.3 or not spaced(x,y,3):break
            name=rng.choice(['rim-three','rim-short','rim-end','rim-high','rim-elbow','rim-low'])
            add(name,x,y,width,foot=.86,flip=int(near[0])*int(near[1])<0)
            j+=max(12,round(width*.87))
        j+=rng.randrange(32,70)
for _ in range(6000):
    x,y=rng.randrange(10,SW-10),rng.randrange(10,SH-10)
    if not 5<surface[y,x]<32 or clear[y,x]<18 or not spaced(x,y,8):continue
    name=rng.choice(['plinth','stele','column','copper-ore','crystal'])
    if sum(q['assetId']==name for q in props)>6:continue
    add(name,x,y,rng.uniform(10,20))
# Ground dressing uses native cutouts with small varied clusters and wide open sand between.
for _ in range(1950):
    x,y=rng.randrange(10,SW-10),rng.randrange(10,SH-10)
    if surface[y,x]<5 or (surface[y,x]>20 and rng.random()<.8) or not spaced(x,y,3):continue
    for _ in range(rng.choice([1,1,2,3])):
        px,py=x+rng.uniform(-8,8),y+rng.uniform(-5,5)
        if surface[int(py),int(px)]<3:continue
        name=rng.choices(['needlegrass','sage','dry-thorn','shale','pebbles','cactus-pad','cactus-pair'],[22,15,7,22,25,5,4])[0]
        width=rng.uniform(4,10) if name in ['needlegrass','sage','shale','pebbles'] else rng.uniform(9,16)
        add(name,px,py,width,solid=False,ground=name in ['shale','pebbles'],foot=.83,occupy=False,flip=rng.random()<.32)
    occupied.append((x,y,6))
# Soft sand washes and sparse angular earth plates, individually placed, leave the central crossing open.
for _ in range(1550):
    x,y=rng.randrange(15,SW-15),rng.randrange(15,SH-15)
    width=rng.uniform(12,35)
    if surface[y,x]<width*.47 or not spaced(x,y,width*.34):continue
    name=rng.choices(['sand-wash','silt-plates'],[3,2])[0]
    add(name,x,y,width,ground=True,solid=False,foot=.50,flip=rng.random()<.5)
# Repaint the original collision footprints at their final feet, including both legs of arches.
shifts=np.zeros((len(props),2),dtype=int)
if ground_props:
    from bank_footing import settle
    shifts,report=settle(props,sprites,collision_shapes,render_surface,clear,R)
    write(OUT/'bank-audit.json',report)
    print('Adjusted',report['moved'],'of',report['checked'],'placements',flush=True)
if args.open_sand:
    # Filter after settlement so all neighboring decorations retain their approved positions.
    removed={'stairs','silk-gate','dais'}
    keep=[i for i,p in enumerate(props) if p['assetId'] not in removed]
    props=[props[i] for i in keep]
    collision_shapes=[collision_shapes[i] for i in keep]
    shifts=shifts[keep]
    assets={name:art for name,art in assets.items() if name not in removed}
    manifest=[entry for entry in manifest if entry['asset'] not in removed]
for shapes,(dx,dy) in zip(collision_shapes,shifts):
    for l,t,r,b in shapes:
        block.ellipse((l+dx,t+dy,r+dx,b+dy),fill=0)
# Use the same transform for collision, rendered sprites and the minimap.
cells=np.asarray(walk).reshape(SH//2,2,SW//2,2).mean((1,3))>127
islands,_=nd.label(cells)
cells=islands==islands[858//2,1151//2]
def encode(row):
    line=''.join('1' if v else '0' for v in row)
    if '1' not in line:return ''
    runs=[str(sum(1 for _ in vals)) for _,vals in itertools.groupby(line)]
    return ','.join((['0'] if line[0]=='1' else [])+runs)
mapdata['collisionGrid']['passableRle']=';'.join(encode(row) for row in cells)
# Sample generated materials in continuous world coordinates before cutting Cocos texture chunks.
sand=np.asarray(Image.open(ORIG/'sand.png').convert('RGB').resize((1024,1024),Image.Resampling.LANCZOS))
wall=np.asarray(Image.open(ORIG/'wall.png').convert('RGB').resize((990,660),Image.Resampling.LANCZOS))
sand_mean=sand.mean(axis=(0,1)).astype('float32')
def mirror(coord,size):
    z=coord.astype('int32')%(2*size)
    return np.minimum(z,2*size-1-z)
def sample(tex,x,y):return tex[mirror(y,tex.shape[0]),mirror(x,tex.shape[1])].astype('float32')
field=cv2.resize(render_surface,(WIDTH,HEIGHT),interpolation=cv2.INTER_CUBIC)
overview=Image.new('RGB',(SW,SH))
chunks=[]
for y in range(0,HEIGHT,1024):
    for x in range(0,WIDTH,1024):
        tw,th=min(1024,WIDTH-x),min(1024,HEIGHT-y)
        above=max(0,y-125)
        zone=field[above:y+th,x:x+tw]
        yy,xx=np.ogrid[y:y+th,x:x+tw]
        # The last top-surface sample determines the height down a front cliff.
        last=np.maximum.accumulate(np.where(zone>0,np.arange(above,y+th)[:,None],-9999),axis=0)[y-above:]
        drop=yy-last
        sdf=field[y:y+th,x:x+tw]
        height=73+15*np.sin(xx*.006+yy*.002)+8*np.sin(xx*.026)
        if clean_edges:
            # Interpolate the fractional crossing instead of advancing a whole row at a time.
            column=np.arange(tw)[None,:]
            sampled=np.clip(last-above,0,zone.shape[0]-1)
            a=zone[sampled,column]
            b=zone[np.minimum(sampled+1,zone.shape[0]-1),column]
            crossing=np.divide(a,a-b,out=np.zeros_like(a),where=(a>0)&(b<=0))
            drop=drop-np.where((drop>0)&(last>=above),crossing,0)
        stone=sample(wall,xx*.86+yy*.30,drop*1.1+yy*.29)
        quartz=sample(wall,xx*.52-yy*.21,yy*.42+130)
        soil=sample(sand,xx+17*np.sin(yy*.003),yy*1.3+12*np.sin(xx*.006))
        other=sample(sand,xx*.61+yy*.26+326,yy*.77-xx*.21+678)
        mottling=(.22+.12*np.sin(xx*.004+yy*.001))[:,:,None]
        soil=soil*(1-mottling)+other*mottling
        # The field reference uses broad, almost even clay colours. Normalise our new painted
        # material to that warm-value range, reserving strong shade changes for the cliff walls.
        soil=(soil-sand_mean)*.60+np.array([162,104,67],dtype=np.float32)
        terrain_tone=(2*np.sin(xx*.0023+yy*.0017)+1.5*np.sin(yy*.0041-xx*.0012))[:,:,None]
        soil+=terrain_tone
        lip=np.clip(1-sdf/2.4,0,1)[:,:,None]*.50
        soil=soil*(1-lip)+quartz*lip
        back=np.array([29,40,43],np.float32)+(quartz-quartz.mean(axis=2,keepdims=True))*.035
        shadow=np.clip(1-(drop-height)/26,0,1)[:,:,None]
        back=back*(1-.23*shadow)
        depth=np.clip(drop/height,0,1)[:,:,None]
        face=stone*(1-.30*depth)
        edge=np.clip((height-drop)/2,0,1)[:,:,None]
        if clean_edges:
            # Sweep the smooth signed contour down the original variable-height bank.
            # This also antialiases steep sidewalls where a Y-only coverage test jumps a column.
            swept=sdf.copy()
            for fraction in np.linspace(1/12,1,12):
                pos=np.maximum(yy-above-height*fraction,0)
                row=pos.astype(np.int32)
                t=pos-row
                sample_sdf=zone[row,column]*(1-t)+zone[np.minimum(row+1,zone.shape[0]-1),column]*t
                np.maximum(swept,sample_sdf,out=swept)
            edge=np.clip(swept*R*.70+.5,0,1)[:,:,None]
        base=face*edge+back*(1-edge)
        blend=np.clip(sdf*R+.5,0,1)[:,:,None]
        rgb=np.clip(soil*blend+base*(1-blend),0,255).astype('uint8')
        tile=Image.fromarray(rgb)
        name=f'floor-{x//1024}-{y//1024}'
        sha=save_texture(ASSET/(name+'.png'),tile)
        chunks.append(dict(texture=MAP+name,x=x,y=y,width=tw,height=th,sha256=sha))
        l,t,rr,bb=round(x/R),round(y/R),round((x+tw)/R),round((y+th)/R)
        overview.paste(tile.resize((rr-l,bb-t),Image.Resampling.LANCZOS),(l,t))
for p in sorted(props,key=lambda item:(item['layer']!='rear',item['depth'])):
    im=sprites[p['assetId']].resize((max(1,round(p['width']/R)),max(1,round(p['height']/R))),Image.Resampling.LANCZOS)
    if p['flipX']:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    overview.paste(im,(round(p['x']/R-im.width/2),round(p['y']/R-im.height*p['pivot'][1])),im)
overview.save(OUT/'overview.png')
mini=RES/'art/combat-minimap/unknown-hall.png'
save_texture(mini,overview.resize((768,512),Image.Resampling.LANCZOS))
manifest_file=(OUT if clean_edges else SOURCE)/'art-register.json'
write(manifest_file,dict(art_source='host_image',generator='ImageGen',sourcePixelsPerWorldUnit=64,sourceImages={p.name:digest(p) for p in ORIG.glob('*.png')},sprites=manifest,terrainChunks=len(chunks),placements=len(props)))
mapdata['revision']=revision
mapdata['scene']=dict(sourceWidth=WIDTH,sourceHeight=SH*R,displayScale=1280/26/64,background=[29,40,43],floorChunks=chunks,assets=assets,props=props,sourceMapId='unknownHall',registrySha256=digest(manifest_file))
write(RES/'data/maps/unknown-hall.json',mapdata)
print(len(chunks),'floor chunks,',len(assets),'unique prop sprites,',len(props),'placements')







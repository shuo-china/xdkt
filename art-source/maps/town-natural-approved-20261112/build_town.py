"""Approved layout + original Top Heroes ecology, exported as layered Cocos data.
Existing-art composition only; no generated or code-painted terrain/props.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps,ImageFilter,ImageChops
from functools import lru_cache
import numpy as np
import json,math,random,hashlib,shutil
from scipy.ndimage import distance_transform_edt,binary_fill_holes

R=Path(__file__).resolve().parent
E=R/'editor-source' if (R/'editor-source').exists() else Path('E:/game/outputs/town-layout-editor-20261112')
LAYOUT=json.loads((R/'references/user-layout.json').read_text(encoding='utf8'))
BLUEPRINT=json.loads((E/'scene.json').read_text(encoding='utf8'))
SOURCE=json.loads((E/'sources.json').read_text(encoding='utf8'))
CANDIDATES=json.loads((R/'environment-candidates.json').read_text(encoding='utf8'))
REV='town-natural-approved-20261112';SIZE=6144;PPU=64;DISPLAY=(1280/26)/PPU
TOP=np.array([3072,1520.]);U=np.array([2700,1350*565/924*2]);V=np.array([-2700,U[1]])
randomizer=random.Random(202611121805)
for folder in ['assets','sources','ground-chunks','layers','qa']:(R/folder).mkdir(exist_ok=True)
ASSETS={};PROPS=[];PROVENANCE={};BLOCKERS=[]
def dump(name,value):(R/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def p(u,v):return tuple(TOP+U*u+V*v)
def uv(x,y):
    dx=(x-TOP[0])/U[0];dy=(y-TOP[1])/U[1];return ((dy+dx)/2,(dy-dx)/2)
def resize(im,w,h=None):
    h=round(im.height*w/im.width) if h is None else h
    return im.convert('RGBa').resize((round(w),round(h)),Image.Resampling.LANCZOS).convert('RGBA')
def source(key,path):
    path=Path(path);target=R/'sources'/f'{key}.png'
    if target.exists():assert sha(target)==sha(path),key
    else:shutil.copyfile(path,target)
    PROVENANCE[key]={'original':str(path),'copy':str(target.relative_to(R)),'sha256':sha(path),'art_source':'existing'}
    return Image.open(target).convert('RGBA')
def save_asset(key,im,recipe):
    path=R/'assets'/f'{key}.png';im.save(path,optimize=True)
    ASSETS[key]={'texture':'maps/mengzhong-natural/'+key,'width':im.width,'height':im.height,'sha256':sha(path),'recipe':recipe}
    return key
def candidate(key,cid):
    row=next(v for v in CANDIDATES if v['id']==cid);im=source(key,row['path']);box=im.getchannel('A').getbbox()
    return save_asset(key,im.crop(box),{'source':key,'alphaCrop':box})
for key,cid in [('tree-broad-a','tree-8'),('tree-broad-b','tree-20'),('tree-pine','tree-5'),
                ('bush-small','field-1'),('bush-wide','field-2'),('grass-sprigs','field-5'),('grass-specks','field-0'),('pebbles','field-10')]:candidate(key,cid)
# Same-name original variants differ in shape; choose substantial original rocks.
for key,name,minimum in [('boulder','Dec_Stone_1',70),('mossy-slab','Dec_Stone_2',100),('reeds','Dec_water_7',60)]:
    choices=[c for c in CANDIDATES if c['id']==name and c['size'][0]>=minimum]
    
    if key=='boulder':
        choices.sort(key=lambda c:float(np.array(Image.open(c['path']).convert('RGBA'))[:,:,:3][:,:,0].mean()-np.array(Image.open(c['path']).convert('RGBA'))[:,:,:3][:,:,2].mean()))
    row=choices[0];im=source(key,row['path']);box=im.getchannel('A').getbbox();save_asset(key,im.crop(box),{'source':key,'alphaCrop':box})

@lru_cache(maxsize=200)
def image(key,width,flip=False):
    im=Image.open(R/'assets'/f'{key}.png').convert('RGBA')
    if flip:im=ImageOps.mirror(im)
    return resize(im,width)
def add(key,x,y,width=None,scale=None,role='decoration',layer='objects',depth=None,flip=False,collision=None,**extra):
    a=ASSETS[key];scale=float(scale if scale is not None else width/a['width'])
    if flip:
        mirror=key+'-mirror'
        if mirror not in ASSETS:save_asset(mirror,ImageOps.mirror(Image.open(R/'assets'/f'{key}.png').convert('RGBA')),{'operation':'horizontal-mirror','sourceAsset':key})
        key=mirror
    prop={'assetId':key,'x':float(x),'y':float(y),'scale':scale,'pivot':[.5,1],'rotation':0,'layer':layer,'depth':float(y if depth is None else depth),'role':role,**extra}
    PROPS.append(prop)
    if collision:BLOCKERS.append({'kind':role,'x':float(x),'y':float(y),'rx':collision[0],'ry':collision[1]})
    return prop

# Preserve the approved subjects byte-for-byte in their existing editor artwork.
SUBJECT_BOUNDS=[];SUBJECTS={}
for row in LAYOUT['entities']:
    if row['hidden']:continue
    template=next(v for v in BLUEPRINT['entities'] if v['id']==row['id']);parts=[]
    for s in template['sprites']:
        if s['shadow']:continue
        im=source('subject-'+Path(s['src']).stem,E/s['src']);im=resize(im,s['width'],s['height'])
        if bool(s['flip'])!=bool(row['flip']):im=ImageOps.mirror(im)
        x=s['dx']*(-1 if row['flip'] else 1)-im.width*s['anchor'][0];y=s['dy']-im.height*s['anchor'][1]
        parts.append((im,round(x),round(y)))
    box=[min(v[1] for v in parts),min(v[2] for v in parts),max(v[1]+v[0].width for v in parts),max(v[2]+v[0].height for v in parts)]
    im=Image.new('RGBA',(box[2]-box[0],box[3]-box[1]))
    for part,x,y in parts:im.alpha_composite(part,(x-box[0],y-box[1]))
    key='mengzhong-center-teleport-stone' if row['id']=='portal' else 'subject-'+row['id']
    save_asset(key,im,{'operation':'approved-subject-composition','editorId':row['id'],'sourceLayout':'references/user-layout.json','relativeBounds':box})
    prop=add(key,row['x'],row['y'],scale=1,role=template['kind'],depth=row['y']+box[3],editorId=row['id'])
    prop['pivot']=[-box[0]/im.width,-box[1]/im.height]
    SUBJECTS[row['id']]=prop
    SUBJECT_BOUNDS.append((row['id'],[row['x']+box[0]-110,row['y']+box[1]-100,row['x']+box[2]+110,row['y']+box[3]+145]))
    if template['kind'] in ['building','landmark']:
        BLOCKERS.append({'kind':row['id'],'x':row['x'],'y':row['y']+box[3]-30,'rx':im.width*.35,'ry':35 if template['kind']=='building' else 43})

floor=Image.open(E/'layers/ground.png').convert('RGBA')
road=np.array(Image.open(E/'qa/paving-mask.png').convert('L'))>30
road_distance=distance_transform_edt(~road).astype(np.float32)
water_tiles={}
for i in range(1,10):
    row=next(v for v in CANDIDATES if v['id']==f'Tile_Water_{i}')
    water_tiles[i]=source(f'water-{i}',row['path'])

# Original water autotiles form a short meander ending in an uneven pond.
river_path=[(1,1),(2,1),(3,2),(4,2),(5,2),(5,3),(5,4),(4,5),(4,6),(4,7),(5,8),(6,8)]
water_cells=set()
for i,j in river_path:
    water_cells.update([(i,j),(i+1,j),(i,j+1)])
for i in range(3,10):
    for j in range(6,12):
        if ((i-6)/3.1)**2+((j-8.5)/2.4)**2<=1:water_cells.add((i,j))
step=.025;origin=(.66,.14);tile_w=round(2*U[0]*step)+2;tile_h=round(2*U[1]*step)+2
water_layer=Image.new('RGBA',(SIZE,SIZE));water_mask=Image.new('L',(SIZE,SIZE))
edge_polygons={1:[(100,60),(200,60),(100,120),(76,91)],2:[(0,60),(100,0),(124,29),(100,60)],
               3:[(100,0),(200,60),(151,75),(100,60)],4:[(0,60),(100,60),(125,90),(100,120)]}
for i,j in sorted(water_cells,key=lambda q:sum(q)):
    tile=water_tiles[5].copy()
    for di,dj,bank in [(1,0,1),(-1,0,2),(0,-1,3),(0,1,4)]:
        if (i+di,j+dj) not in water_cells:
            mask=Image.new('L',(200,120));ImageDraw.Draw(mask).polygon(edge_polygons[bank],fill=255)
            shore=water_tiles[bank].copy();shore.putalpha(ImageChops.multiply(shore.getchannel('A'),mask));tile.alpha_composite(shore)
    tile=resize(tile,tile_w,tile_h);x,y=p(origin[0]+i*step,origin[1]+j*step)
    water_layer.alpha_composite(tile,(round(x-tile.width/2),round(y-tile.height/2)))
# Soften the tile-union geometry, then wrap original bank pixels around it.
# Every visible color still comes from the native water/shore tiles.
rough=water_layer.getchannel('A').filter(ImageFilter.GaussianBlur(37))
shape=np.array(rough)>127
distance_in=distance_transform_edt(shape).astype(np.float32)
ys,xs=np.nonzero(shape);colors=np.asarray(water_tiles[5])
colored=np.zeros((SIZE,SIZE,4),dtype='uint8')
colored[ys,xs]=colors[45+ys%18,64+xs%70]
near=distance_in[ys,xs]<65;by,bx=ys[near],xs[near]
along=18+(bx*.11+by*.17)%63;inward=distance_in[by,bx]*.66
sx=np.clip(np.rint(200-along-.5145*inward).astype(int),0,199)
sy=np.clip(np.rint(60+along*.6-.8575*inward).astype(int),0,119)
shore=np.asarray(water_tiles[1])[sy,sx]
colored[by,bx,:3]=shore[:,:3];colored[ys,xs,3]=255
water_layer=Image.fromarray(colored,'RGBA');water_layer.putalpha(Image.fromarray(shape.astype('uint8')*255).filter(ImageFilter.GaussianBlur(.8)))
floor.alpha_composite(water_layer)
arr=np.array(water_layer);blue=(arr[:,:,3]>80)&(arr[:,:,2]>arr[:,:,1]+20)&(arr[:,:,2]>arr[:,:,0]+45)
del colored,distance_in,rough,shape
blue=binary_fill_holes(blue);Image.fromarray(blue.astype('uint8')*255).save(R/'qa/water-block-mask.png')
water_layer.save(R/'layers/water.png',optimize=True)
water_distance=distance_transform_edt(~blue).astype(np.float32)
del arr

def clear(x,y,width,height=0,minimum_road=110,minimum_water=45):
    if not (0<=x<SIZE and 0<=y<SIZE):return False
    if road_distance[round(y),round(x)]<minimum_road:return False
    if water_distance[round(y),round(x)]<minimum_water:return False
    corners=[(x-width/2,y-height),(x+width/2,y-height),(x-width/2,y),(x+width/2,y)]
    if any(not(.045<uv(cx,cy)[0]<.955 and .045<uv(cx,cy)[1]<.955) for cx,cy in corners):return False
    for _,b in SUBJECT_BOUNDS:
        if x+width/2>b[0] and x-width/2<b[2] and y>b[1] and y-height<b[3]:return False
    return True

# Unequal groves follow the existing land and water, with loose, offset edges.
groves=[(.20,.22,.075,.027,7),(.23,.78,.073,.038,8),(.82,.84,.068,.026,5),(.87,.16,.038,.025,4),(.82,.62,.028,.035,2)]
trees=[]
for number,(cu,cv,su,sv,count) in enumerate(groves):
    for attempt in range(count*18):
        if sum(t['grove']==number for t in trees)>=count:break
        gu=cu+randomizer.gauss(0,su);gv=cv+randomizer.gauss(0,sv);x,y=p(gu,gv)
        key=randomizer.choices(['tree-broad-a','tree-broad-b','tree-pine'],[4,4,2])[0]
        w=randomizer.uniform(155,245);h=ASSETS[key]['height']*w/ASSETS[key]['width']
        if not clear(x,y,w,h,130) or any(math.hypot(x-t['x'],y-t['y'])<140 for t in trees):continue
        prop=add(key,x,y,width=w,role='tree',flip=randomizer.random()<.45,collision=(23,15),grove=number);trees.append(prop)
        if randomizer.random()<.7:
            bx=x+randomizer.uniform(-60,75);by=y+randomizer.uniform(-12,20)
            if clear(bx,by,90,55,105):add('bush-small',bx,by,width=randomizer.uniform(60,105),role='shrub')
for gu,gv,w in [(.34,.17,180),(.13,.40,175),(.69,.88,170),(.88,.69,200),(.37,.83,155)]:
    x,y=p(gu,gv);key='tree-broad-b';h=ASSETS[key]['height']*w/ASSETS[key]['width']
    if clear(x,y,w,h,130) and all(math.hypot(x-t['x'],y-t['y'])>150 for t in trees):
        trees.append(add(key,x,y,width=w,role='tree',collision=(23,15),grove=-1))

# Natural boulders and reeds around the spring/pond and the uneven grove edges.
rock_places=[(.70,.17,145),(.72,.19,90),(.85,.38,135),(.89,.34,100),(.78,.405,120),(.15,.29,130),(.28,.18,95),(.16,.75,145),(.31,.86,100),(.75,.86,150),(.85,.77,85),(.88,.66,135)]
for i,(gu,gv,w) in enumerate(rock_places):
    x,y=p(gu,gv)
    if clear(x,y,w,80,100):add('boulder' if i%3 else 'mossy-slab',x,y,width=w,role='boulder',collision=(w*.28,18),flip=bool(i%2))
bank_y,bank_x=np.nonzero((water_distance>12)&(water_distance<35))
reed_points=[]
for trial in range(80):
    if len(reed_points)>=7:break
    k=randomizer.randrange(len(bank_x));x,y=float(bank_x[k]),float(bank_y[k])
    if clear(x,y,60,90,110,minimum_water=10) and all(math.hypot(x-px,y-py)>120 for px,py in reed_points):
        add('reeds',x,y,width=randomizer.uniform(38,65),role='reeds');reed_points.append((x,y))

# Low understory is denser by trees and water; the main service area stays calm.
for attempt in range(360):
    gu=randomizer.uniform(.11,.91);gv=randomizer.uniform(.11,.91);x,y=p(gu,gv)
    near_tree=min([math.hypot(x-t['x'],y-t['y']) for t in trees] or [9999])
    near_water=water_distance[round(y),round(x)]
    probability=.68 if near_tree<200 or near_water<160 else .15
    if randomizer.random()>probability:continue
    key=randomizer.choices(['grass-sprigs','grass-specks','bush-small','pebbles'],[4,5,1,2])[0]
    w=randomizer.uniform(25,65) if key!='bush-small' else randomizer.uniform(55,95)
    h=ASSETS[key]['height']*w/ASSETS[key]['width']
    if clear(x,y,w,h,95):add(key,x,y,width=w,role='understory',layer='rear',flip=randomizer.random()<.5)

# Native walls remain their original raster layers, isolated from the floor.
# Recreate wall-only rear pixels by rendering the original placements, not color keying.
original=json.loads((E/'layout.json').read_text(encoding='utf8'))
rear=Image.new('RGBA',(SIZE,SIZE));front=Image.new('RGBA',(SIZE,SIZE))
for obj in original['placements']:
    if obj['layer'] not in ['back-boundary','front-boundary']:continue
    part=SOURCE['parts'][obj['asset']];im=Image.open(E/part['file']).convert('RGBA')
    if obj['flip_x']:im=ImageOps.mirror(im)
    im=resize(im,obj['width'],obj['height']);canvas=rear if obj['layer']=='back-boundary' else front
    canvas.alpha_composite(im,tuple(obj['bounds'][:2]))
for layer_name,canvas,layer,depth in [('rear-wall',rear,'rear',0),('front-wall',front,'objects',6000)]:
    for y in range(1024,5120,1024):
        for x in range(0,SIZE,1024):
            tile=canvas.crop((x,y,x+1024,y+1024));box=tile.getbbox()
            if not box:continue
            tile=tile.crop(box);key=f'{layer_name}-{x//1024}-{y//1024}';save_asset(key,tile,{'operation':'lossless-native-wall-layer-crop','sourceRevision':original['revision'],'box':[x+box[0],y+box[1],x+box[2],y+box[3]]})
            prop=add(key,x+box[0],y+box[1],scale=1,role='city-wall',layer=layer,depth=depth);prop['pivot']=[0,0]

floor.save(R/'layers/ground.png',optimize=True)
chunks=[]
for y in range(0,SIZE,1024):
    for x in range(0,SIZE,1024):
        tile=floor.crop((x,y,x+1024,y+1024)).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
        name=f'ground-{x//1024}-{y//1024}';path=R/'ground-chunks'/f'{name}.png';tile.save(path,optimize=True)
        chunks.append({'texture':'maps/mengzhong-natural/'+name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(path),'physicalWidth':512,'physicalHeight':512})
scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':DISPLAY,'background':[127,156,65],
       'floorChunks':chunks,'props':PROPS,'assets':ASSETS,'sourceMapId':REV,'registrySha256':'pending',
       'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'actorScaleUnchanged':True,'floorTextureDensity':.5,'policy':'Approved full-size subject sprites; half-density ground chunks only, original wall sprites at full resolution.'}}
dump('source-assets.json',{'revision':REV,'art_source':'existing','route':'original-game-png-composition','originals':PROVENANCE,'derived':ASSETS,'image_generation_calls':0,'external_api_calls':0})
scene['registrySha256']=sha(R/'source-assets.json')

# Semantic collision follows the enclosed wall, water, trunks and object bases.
grid_rows=[]
for row in range(192):
    sy=(row+.5)*32;line=[]
    for col in range(192):
        sx=(col+.5)*32;gu,gv=uv(sx,sy)
        ok=.022<gu<.978 and .022<gv<.978 and not blue[round(sy),round(sx)]
        if ok:
            for b in BLOCKERS:
                if (max(0,abs(sx-b['x'])-16)/b['rx'])**2+(max(0,abs(sy-b['y'])-16)/b['ry'])**2<1:ok=False;break
        line.append('1' if ok else '0')
    grid_rows.append(''.join(line))
spawn_source=(3063,3410)
world=lambda x,y:{'x':(x-SIZE/2)/PPU,'y':(SIZE/2-y)/PPU}
map_data={'id':'mengzhong','name':'盟重土城','revision':REV,'width':96,'height':96,'heroSpawn':world(*spawn_source),
          'wolfSpawns':[],'redBoarSpawns':[],'whiteBoarSpawns':[],'previewSpawns':[],'safeZone':True,'obstacles':[],'seed':20261112,
          'collisionGrid':{'columns':192,'rows':192,'cellWidth':.5,'cellHeight':.5,'originX':-48,'originY':48,'passable':grid_rows},'scene':scene,
          'approvedLayout':{'source':'references/user-layout.json','sha256':sha(R/'references/user-layout.json'),'entities':LAYOUT['entities'],'spacingRules':LAYOUT.get('spacingRules'),'positionsFrozen':True},
          }
# Keep runtime metadata compact; detailed habitat recipe remains in the design source.
map_data['landscape']={'waterMaskSha256':sha(R/'qa/water-block-mask.png'),'treeCount':len(trees),'blockers':BLOCKERS}
dump('map.json',map_data)
dump('design-record.json',{'revision':REV,'userLayoutSha256':sha(R/'references/user-layout.json'),'frozenEntities':LAYOUT['entities'],'waterRecipe':{'origin':origin,'step':step,'cells':sorted([list(c) for c in water_cells]),'path':river_path},
       'groves':groves,'trees':len(trees),'props':len(PROPS),'sourcePngs':len(PROVENANCE),'imageGenerationCalls':0,'externalApiCalls':0,'scope':'Approved layout frozen, natural internal decorations; no trees outside walls.'})

preview=floor.copy()
for prop in sorted(PROPS,key=lambda o:(0 if o['layer']=='rear' else 1,o['depth'])):
    im=Image.open(R/'assets'/f"{prop['assetId']}.png").convert('RGBA');im=resize(im,round(im.width*prop['scale']),round(im.height*prop['scale']))
    preview.alpha_composite(im,(round(prop['x']-im.width*prop['pivot'][0]),round(prop['y']-im.height*prop['pivot'][1])))
preview.convert('RGB').save(R/'town-final.png',optimize=True)
preview.crop((0,800,SIZE,5408)).resize((2048,1536),Image.Resampling.LANCZOS).convert('RGB').save(R/'town-overview-preview.jpg',quality=95)
preview.crop((1750,2380,4310,4070)).resize((1600,1056),Image.Resampling.LANCZOS).convert('RGB').save(R/'town-service-preview.jpg',quality=95)
print(json.dumps({'output':str(R),'trees':len(trees),'props':len(PROPS),'assets':len(ASSETS),'groundChunks':len(chunks),'world':[96,96]},ensure_ascii=False))

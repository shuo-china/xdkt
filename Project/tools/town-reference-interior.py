"""Reference-led interior, immutable native walls, separately registered props.

Art is supplied by built-in imagegen or existing registered PNGs. This tool
only extracts, scales, composes and exports it; geometry is authored data.
"""
from pathlib import Path
from copy import deepcopy
from functools import lru_cache
import json, hashlib, shutil, uuid, sys, math, concurrent.futures
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, label

ROOT=Path(__file__).resolve().parents[1]
REV='town-reference-interior-20261112'
ART=ROOT/'art-source/maps'/REV
OUT=ROOT.parent/'outputs'/REV
REPORT=ROOT/'reports'/REV
MAP='assets/resources/data/maps/mengzhong.json'
NPC='assets/resources/data/mengzhong-npcs.json'
ACTIVE='art-source/maps/mengzhong-active.json'
PREFIX='maps/mengzhong-reference-interior'
SIZE=6144;PPU=64
TOP=np.array([3072.,1520.]);U=np.array([2700.,1650.974025974026]);V=np.array([-2700.,1650.974025974026])
REF_TOP=np.array([724.,100.]);REF_U=np.array([687.,475.]);REF_V=np.array([-687.,475.])
ART_SCALE=U[1]/REF_U[1]
ASSETS={};PROPS=[];BLOCKERS=[];RECEIPTS={};ENTITIES=[]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def inventory(root):
    files=[p for p in (root/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(lambda p:(p.relative_to(root).as_posix(),sha(p)),files))

def point(x,y):
    dx=(x-REF_TOP[0])/REF_U[0];dy=(y-REF_TOP[1])/REF_U[1]
    return TOP+U*((dy+dx)/2)+V*((dy-dx)/2)

def uv(x,y):
    dx=(x-TOP[0])/U[0];dy=(y-TOP[1])/U[1]
    return (dy+dx)/2,(dy-dx)/2

def resized(im,w,h=None):
    h=round(im.height*w/im.width) if h is None else round(h)
    return im.convert('RGBa').resize((round(w),h),Image.Resampling.LANCZOS).convert('RGBA')

def clean(im):
    a=np.array(im.convert('RGBA'));a[a[:,:,3]<=3]=0
    # Dust is removed by area, never by retaining only one component: furniture
    # and character kits deliberately contain separate legitimate elements.
    labs,n=label(a[:,:,3]>3)
    sizes=np.bincount(labs.ravel());small=sizes<12;small[0]=False
    a[small[labs]]=0
    im=Image.fromarray(a);box=im.getchannel('A').getbbox()
    assert box,'Empty artwork'
    return im.crop(box),list(box)

def asset(key,im,recipe):
    p=OUT/'assets'/(key+'.png');p.parent.mkdir(exist_ok=True)
    im.save(p,optimize=True)
    ASSETS[key]={'texture':PREFIX+'/'+key,'width':im.width,'height':im.height,'sha256':sha(p),'recipe':recipe}
    return key

def generated(key,source,box=None):
    p=ART/'creation'/(source+'.png');im=Image.open(p).convert('RGBA')
    if box:im=im.crop(tuple(box))
    im,crop=clean(im)
    # A source can be large without forcing an oversized mobile texture.
    if max(im.size)>1024:im=resized(im,round(im.width*1024/max(im.size)))
    RECEIPTS[key]={'art_source':'host_image','route':'built-in-imagegen','source':str(p),'sourceSha256':sha(p),'box':box,'alphaCrop':crop}
    return asset(key,im,RECEIPTS[key])

def existing(key,oldkey,old):
    a=old['scene']['assets'][oldkey];p=ROOT/'assets/resources'/(a['texture']+'.png')
    RECEIPTS[key]={'art_source':'existing','source':str(p),'sourceSha256':sha(p),'previousRevision':old['revision']}
    return asset(key,Image.open(p).convert('RGBA'),RECEIPTS[key])

def add(key,x,y,w,role='decoration',layer='objects',pivot=(.5,1),base=None,editor=None,depthOffset=0):
    sx,sy=map(float,point(x,y));a=ASSETS[key];scale=w*ART_SCALE/a['width']
    p={'assetId':key,'x':sx,'y':sy,'scale':scale,'pivot':list(pivot),'rotation':0,'layer':layer,'depth':sy+depthOffset,'role':role}
    if editor:p['editorId']=editor
    PROPS.append(p)
    if base:
        # Ground footprints are measured in reference-screen units, not roofs.
        rx,ry,dy=base;BLOCKERS.append({'kind':role,'assetId':key,'x':sx,'y':sy+dy*ART_SCALE,'rx':rx*ART_SCALE,'ry':ry*ART_SCALE,'placementIndex':len(PROPS)-1})
    if editor:ENTITIES.append({'id':editor,'x':sx,'y':sy,'scale':scale,'flip':False,'hidden':False,'label':editor,'kind':role})
    return p

def smooth(points,closed=False,count=500):
    p=np.array(points,dtype=float)
    if closed:p=np.vstack([p,p[0]])
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    cs=CubicSpline(t,p,bc_type='periodic' if closed else 'natural')
    return cs(np.linspace(0,t[-1],count))

def refine_walkspace(lines,spawn,radius=41.6):
    """Drop enclosed navigation islands, never modify the native wall boundary.

    This is the usual connected nav-surface filter: small ground gaps fully
    enclosed by water/roots/furniture do not become inaccessible spawn surfaces.
    The native TS movement test independently checks every resulting stand spot.
    """
    g=np.array([[c=='1' for c in row] for row in lines]);removed=[]
    def can(x,y):
        for r in range(math.floor((y-radius)/32),math.floor((y+radius)/32)+1):
            for c in range(math.floor((x-radius)/32),math.floor((x+radius)/32)+1):
                if 0<=r<192 and 0<=c<192 and g[r,c]:continue
                nx=max(c*32,min(x,(c+1)*32));ny=max(r*32,min(y,(r+1)*32))
                if (x-nx)**2+(y-ny)**2<radius*radius-1e-9:return False
        return True
    start=(int(spawn[1]//32),int(spawn[0]//32))
    for iteration in range(6):
        walk=np.zeros_like(g)
        for r,c in zip(*np.nonzero(g)):walk[r,c]=can((c+.5)*32,(r+.5)*32)
        assert walk[start],'Spawn cannot fit its full body'
        visited=np.zeros_like(g);visited[start]=True;queue=[start]
        for r,c in queue:
            for dr,dc in [(1,0),(-1,0),(0,1),(0,-1)]:
                nr=r+dr;nc=c+dc
                if not(0<=nr<192 and 0<=nc<192) or visited[nr,nc] or not walk[nr,nc]:continue
                if not can((c+nc+1)*16,(r+nr+1)*16):continue
                visited[nr,nc]=True;queue.append((nr,nc))
        islands=np.argwhere(walk&~visited)
        if not len(islands):break
        assert len(islands)<64,'Large isolated district requires a layout correction'
        for r,c in islands:
            u,v=uv((c+.5)*32,(r+.5)*32)
            assert min(u,v,1-u,1-v)>.022,'Cannot alter native outside collision'
            g[r,c]=False;removed.append({'row':int(r),'column':int(c),'iteration':iteration+1})
    else:raise AssertionError('Navigation island refinement did not converge')
    record={'policy':'Connected native player-body navigation surface; enclosed water/vegetation/furniture pockets excluded','actorRadiusSourcePixels':radius,'sealedCells':removed,'finalReachableStandCells':int(visited.sum()),'outsideWallCollisionChanged':False}
    save(OUT/'qa/navigation-surface-refinement.json',record)
    return [''.join('1' if v else '0' for v in row) for row in g],record

def floor_from_chunks(old):
    im=Image.new('RGB',(SIZE,SIZE))
    for c in old['scene']['floorChunks']:
        p=ROOT/'assets/resources'/(c['texture']+'.png')
        im.paste(Image.open(p).convert('RGB').resize((c['width'],c['height']),Image.Resampling.NEAREST),(c['x'],c['y']))
    return im

def png_meta(path):
    w,h=Image.open(path).size
    t=read(ART/'before/assets/resources/maps/mengzhong-natural/tree-broad-a.png.meta')
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'game/'+REV+'/'+path.name));old=t['uuid']
    t=json.loads(json.dumps(t).replace(old,uid).replace('tree-broad-a',path.stem))
    d=t['subMetas']['f9941']['userData']
    d.update(width=w,height=h,rawWidth=w,rawHeight=h,trimX=0,trimY=0,offsetX=0,offsetY=0,trimType='none')
    d['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    save(str(path)+'.meta',t)

def assemble_ground(old):
    base=floor_from_chunks(old).resize((3072,3072),Image.Resampling.NEAREST)
    yy,xx=np.ogrid[:3072,:3072]
    du=(xx*2-TOP[0])/U[0];dv=(yy*2-TOP[1])/U[1]
    u=((du+dv)/2).astype('float32');v=((dv-du)/2).astype('float32')
    edge=np.minimum(np.minimum(u,v),np.minimum(1-u,1-v))
    interior=edge>.035
    # Existing user-supplied grass, mirrored at joins. No synthetic/code art.
    ref=Image.open(ART/'sources/user-reference.png').convert('RGB')
    patch=np.array(ref.crop((0,0,384,192)))
    patch=np.concatenate([patch,patch[:,::-1]],axis=1)
    patch=np.concatenate([patch,patch[::-1]],axis=0)
    grass=patch[(yy%patch.shape[0]),(xx%patch.shape[1])]
    alpha=np.clip((edge-.035)/.018,0,1).astype('float32')
    arr=np.array(base);arr=np.rint(arr*(1-alpha[:,:,None])+grass*alpha[:,:,None]).astype('uint8')
    floor=Image.fromarray(arr)
    paths=[
      ('main-northeast-southwest',[(1030,335),(900,420),(775,500),(710,552),(590,645),(496,736),(434,824)],60),
      ('main-northwest-southeast',[(398,334),(520,419),(642,486),(724,545),(848,637),(962,725),(1042,799)],60),
      ('tavern',[(723,537),(710,465),(696,403),(735,347)],49),
      ('tailor',[(390,554),(458,575),(522,548),(564,513)],43),
      ('gem-shop',[(367,773),(421,797),(478,758)],40),
      ('forge',[(1086,557),(1015,560),(945,527),(893,489)],55),
      ('market',[(855,826),(894,790),(930,745)],43),
      ('pond-rest',[(1115,752),(1064,759),(1000,718)],35),
    ]
    road=Image.new('L',(3072,3072));draw=ImageDraw.Draw(road)
    for _,points,width in paths:
        coords=[tuple(point(x,y)/2) for x,y in smooth(points)]
        w=round(width*ART_SCALE/2)
        # One continuous offset polygon avoids Pillow's fat-line notches when
        # a curve is sampled into many short diagonal segments.
        pts=np.array(coords);tangent=np.gradient(pts,axis=0)
        tangent/=np.maximum(np.linalg.norm(tangent,axis=1)[:,None],1e-6)
        normal=np.stack([-tangent[:,1],tangent[:,0]],axis=1)*w/2
        polygon=np.vstack([pts+normal,(pts-normal)[::-1]])
        draw.polygon([tuple(p) for p in polygon],fill=255)
        for x,y in [coords[0],coords[-1]]:draw.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=255)
    # Circular closing rounds the grass tips at multi-way intersections without
    # changing the square-paver texture or inventing decorative outlines.
    binary=np.array(road)>127
    expanded=distance_transform_edt(~binary)<=34
    rounded=distance_transform_edt(expanded)>34
    road=np.array(Image.fromarray((rounded*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.1)))
    road[~interior]=0
    road_image=Image.open(ART/'creation/road-material.png').convert('RGB').resize((768,768),Image.Resampling.LANCZOS)
    tex=np.array(road_image);tex=np.concatenate([tex,tex[:,::-1]],1);tex=np.concatenate([tex,tex[::-1]],0)
    tx=np.floor(u*2700/600*768).astype('int32')%tex.shape[1]
    ty=np.floor(v*2700/600*768).astype('int32')%tex.shape[0]
    material=tex[ty,tx]
    floor.paste(Image.fromarray(material),(0,0),Image.fromarray(road))
    (OUT/'layers').mkdir(exist_ok=True);(OUT/'qa').mkdir(exist_ok=True)
    floor=floor.resize((SIZE,SIZE),Image.Resampling.NEAREST).convert('RGBA')
    Image.fromarray(road).save(OUT/'qa/paving-mask.png')
    Image.fromarray((interior*255).astype('uint8')).save(OUT/'qa/interior-mask.png')
    # The pond is an independent low ground sprite; its blue alpha is the
    # water footprint, rather than a guessed ellipse or its rectangular box.
    pa=ASSETS['pond'];im=Image.open(OUT/'assets/pond.png').convert('RGBA');w=round(238*ART_SCALE)
    im=resized(im,w);px,py=point(1125,645);px=round(px-im.width/2);py=round(py-im.height/2)
    water=np.zeros((SIZE,SIZE),dtype='uint8');a=np.array(im)
    wet=(a[:,:,3]>80)&(a[:,:,2]>a[:,:,0].astype('int16')+30)&(a[:,:,2]>a[:,:,1].astype('int16')+5)
    water[py:py+im.height,px:px+im.width]=wet*255
    floor.alpha_composite(im,(px,py))
    Image.fromarray(water).save(OUT/'qa/water-block-mask.png')
    ASSETS.pop('pond')
    # Reapply the frozen native pixels outside the strictly interior mask after
    # downsampling; even a one-channel interpolation drift is not accepted.
    native=np.array(floor.convert('RGB').resize((3072,3072),Image.Resampling.LANCZOS))
    old_native=np.array(base);native[~interior]=old_native[~interior]
    floor=Image.fromarray(native).resize((SIZE,SIZE),Image.Resampling.NEAREST).convert('RGBA')
    floor.save(OUT/'layers/ground.png',optimize=True)
    chunks=[];(OUT/'ground-chunks').mkdir(exist_ok=True)
    for y in range(0,3072,512):
        for x in range(0,3072,512):
            name=f'ground-{x//512}-{y//512}';p=OUT/'ground-chunks'/(name+'.png')
            Image.fromarray(native[y:y+512,x:x+512]).save(p,optimize=True)
            chunks.append({'texture':PREFIX+'/'+name,'x':x*2,'y':y*2,'width':1024,'height':1024,'physicalWidth':512,'physicalHeight':512,'sha256':sha(p)})
    save(OUT/'road-layout.json',{'paths':paths,'source':'generated paver material; original Top Heroes corner and junction references inspected','grassSource':'sources/user-reference.png crop 0,0,384,192','noContinuousFoam':True})
    return floor,chunks,water

def generate():
    ASSETS.clear();PROPS.clear();BLOCKERS.clear();RECEIPTS.clear();ENTITIES.clear()
    for folder in ['assets','qa','layers','ground-chunks']:(OUT/folder).mkdir(exist_ok=True)
    old=read(ART/'before'/MAP)
    for key,source in [('tavern','tavern'),('subject-smith-building','forge'),('tailor','tailor'),('gemshop','gemshop'),('cottage','cottage'),('pond','pond')]:generated(key,source)
    # Cell bounds are the reviewed atlas geometry, not connected-component
    # guesses, so separated mugs, flower petals and pole tips survive.
    kit_defs={
      'furniture-kit':['picnic-table','lamp','clothing-rack','weapon-rack','fruit-cart','market-table','wagon','fence','bunting'],
      'ecology-kit':['tree-round','tree-tall','tree-pine','flowers-pink','flowers-yellow','flowers-white','bush','rocks','lilies'],
      'people-kit':['subject-smith-npc','subject-bloodstone-npc','subject-vip-npc','subject-recycle-npc','villager-woman','villager-explorer'],
      'utility-kit':['bench','anvil','smith-workbench','barrels','crates-sacks','bar-counter'],
      'crystal-counter-kit':['mengzhong-center-teleport-stone','subject-bloodstone-building','low-market-table'],
    }
    for kit,names in kit_defs.items():
        im=Image.open(ART/'creation'/(kit+'.png'));cols=3;rows=len(names)//cols
        for i,key in enumerate(names):
            c=i%cols;r=i//cols;box=[round(c*im.width/cols),round(r*im.height/rows),round((c+1)*im.width/cols),round((r+1)*im.height/rows)]
            if kit=='crystal-counter-kit':
                edges=[0,round(im.width*.33),round(im.width*.635),im.width];box=[edges[c],0,edges[c+1],im.height]
            generated(key,kit,box)
    existing('subject-merchant-building','subject-merchant-building',old)
    # Native wall assets and complete placement records are reused verbatim.
    walls=[p for p in old['scene']['props'] if p.get('role')=='city-wall']
    for p in walls:ASSETS[p['assetId']]=deepcopy(old['scene']['assets'][p['assetId']])
    PROPS.extend(deepcopy(walls))
    floor,chunks,water=assemble_ground(old)
    add('tavern',727,328,212,'building',base=(76,26,-20),editor='tavern')
    add('cottage',549,330,120,'building',base=(42,17,-10),editor='cottage-west')
    add('cottage',916,329,120,'building',base=(42,17,-10),editor='cottage-east')
    add('tailor',358,529,218,'building',base=(82,26,-16),editor='tailor')
    add('subject-smith-building',1100,540,260,'building',base=(99,29,-16),editor='smith-building')
    add('gemshop',363,768,194,'building',base=(72,25,-14),editor='gemshop')
    add('subject-merchant-building',914,599,100,'building',base=(36,16,-9),editor='merchant-building')
    add('mengzhong-center-teleport-stone',724,607,140,'landmark',base=(48,15,-9),editor='portal')
    add('subject-bloodstone-building',727,731,122,'landmark',base=(40,16,-10),editor='bloodstone-building')
    add('picnic-table',675,371,90,base=(31,12,-9));add('picnic-table',798,393,86,base=(29,12,-9))
    add('clothing-rack',505,513,102,base=(39,8,-5));add('market-table',432,552,87,base=(33,10,-8))
    add('weapon-rack',948,493,82,base=(30,8,-4));add('weapon-rack',1172,551,72,base=(27,8,-4))
    add('smith-workbench',1029,514,82,base=(30,10,-6));add('anvil',1092,574,58,base=(20,9,-5))
    add('fruit-cart',561,623,103,base=(34,13,-8));add('market-table',851,826,145,base=(55,14,-9),editor='market-stall')
    add('wagon',1055,804,118,base=(44,15,-7))
    add('barrels',623,324,42,base=(12,7,-4));add('barrels',811,337,39,base=(12,7,-4))
    add('barrels',479,755,45,base=(14,7,-4));add('crates-sacks',1232,499,44,base=(15,7,-4))
    add('crates-sacks',1006,816,49,base=(16,8,-4));add('bar-counter',426,760,75,base=(27,9,-5))
    for x,y,w in [(270,550,92),(335,594,93),(504,563,94)]:add('fence',x,y,w,base=(36,5,-3))
    for x,y,w in [(438,342,105),(1005,344,105),(836,774,150)]:add('bunting',x,y,w,base=None)
    for x,y in [(480,371),(654,446),(605,509),(852,542),(550,689),(914,742),(969,354)]:add('lamp',x,y,30,'lamp',base=(4,4,-2))
    for key,x,y,w,editor in [('subject-smith-npc',1095,568,34,'smith-npc'),('subject-bloodstone-npc',779,737,33,'bloodstone-npc'),('subject-vip-npc',789,468,32,'vip-npc'),('subject-recycle-npc',855,808,35,'recycle-npc')]:
        add(key,x,y,w,'npc',editor=editor)
    for key,x,y,w in [('villager-woman',505,409,28),('villager-woman',416,540,29),('villager-explorer',491,629,31),('villager-woman',430,756,29),('villager-woman',506,797,29),('villager-explorer',894,427,29),('villager-woman',883,883,29),('villager-explorer',565,908,30),('villager-explorer',969,805,31)]:add(key,x,y,w,'townsperson')
    tree_places=[(601,241,65),(642,216,74),(754,170,67),(788,211,72),(847,238,65),
      (150,559,65),(180,535,65),(218,615,68),(260,617,66),(233,529,65),
      (574,404,66),(867,389,67),(1254,540,72),(1311,585,67),(1264,625,69),(1237,664,65),
      (471,694,65),(576,860,72),(677,827,66),(648,905,72),(735,886,75),(805,918,66)]
    for i,(x,y,w) in enumerate(tree_places):add('tree-tall' if i%4==1 else 'tree-round',x,y,w,'tree',base=(6,4,-3),editor='tree-'+str(i))
    for x,y,w in [(177,528,70),(210,580,65),(723,169,58)]:add('tree-pine',x,y,w,'tree',base=(6,4,-3))
    flower_places=[(468,308),(602,336),(974,304),(579,430),(632,424),(770,416),(831,421),(896,440),(331,555),(387,582),(443,580),(887,516),(972,579),(855,606),(979,641),(1058,648),(1214,618),(1172,716),(1091,737),(1123,774),(802,721),(651,699),(636,747),(428,808),(549,858),(615,919),(750,940),(822,918),(1240,567),(1242,690)]
    for i,(x,y) in enumerate(flower_places):add(['flowers-pink','flowers-yellow','flowers-white'][i%3],x,y,42+(i%3)*4,'flowers',layer='rear')
    for i,(x,y) in enumerate([(631,269),(807,255),(585,386),(904,374),(1289,574),(706,841),(595,869),(769,886),(467,719),(247,627),(1213,710)]):add('bush',x,y,48,'shrub',base=(9,5,-3))
    for x,y,w in [(656,835,49),(714,949,57),(971,640,49),(1206,566,42),(1175,742,46),(277,644,42)]:add('rocks',x,y,w,'boulder',base=(12,5,-2))
    for i,(x,y,w) in enumerate([(1170,697,66),(1049,610,57)]):add('bench',x,y,w,'bench',base=(22,8,-5),editor='pond-bench-east' if i==0 else 'pond-rest-bench')
    # Keep complete opaque silhouettes inside the frozen wall silhouette. The
    # reference and existing wall diamonds have different aspect ratios; only
    # individual placement translations are permitted, never sprite stretching.
    fitted=[]
    for index,p in enumerate(PROPS):
        if p['role']=='city-wall':continue
        a=ASSETS[p['assetId']];im=resized(Image.open(OUT/'assets'/(p['assetId']+'.png')),a['width']*p['scale'])
        ay,ax=np.nonzero(np.array(im.getchannel('A'))>3)
        ax=ax-im.width*p['pivot'][0];ay=ay-im.height*p['pivot'][1]
        ru,rv=uv(ax+TOP[0],ay+TOP[1]);cu,cv=uv(p['x'],p['y'])
        nu=float(np.clip(cu,.018-float(ru.min()),.982-float(ru.max())))
        nv=float(np.clip(cv,.018-float(rv.min()),.982-float(rv.max())))
        delta=U*(nu-cu)+V*(nv-cv)
        if np.linalg.norm(delta)>.1:
            p['x']+=float(delta[0]);p['y']+=float(delta[1]);p['depth']+=float(delta[1])
            for b in BLOCKERS:
                if b.get('placementIndex')==index:b['x']+=float(delta[0]);b['y']+=float(delta[1])
            for e in ENTITIES:
                if e['id']==p.get('editorId'):e['x']=p['x'];e['y']=p['y']
            fitted.append({'assetId':p['assetId'],'editorId':p.get('editorId'),'translation':delta.tolist()})
    save(OUT/'qa/wall-clearance-adjustments.json',fitted)
    def relocate(p,x,y):
        dx=x-p['x'];dy=y-p['y'];index=PROPS.index(p)
        p.update(x=float(x),y=float(y),depth=float(p['depth']+dy))
        for b in BLOCKERS:
            if b.get('placementIndex')==index:b['x']+=dx;b['y']+=dy
        for e in ENTITIES:
            if e['id']==p.get('editorId'):e.update(x=p['x'],y=p['y'])
    def entity(name):return next(p for p in PROPS if p.get('editorId')==name)
    forge=entity('smith-building')
    relocate(entity('smith-npc'),forge['x']-60,forge['y']+120)
    anvil=next(p for p in PROPS if p['assetId']=='anvil');relocate(anvil,forge['x']+125,forge['y']+350)
    work=next(p for p in PROPS if p['assetId']=='smith-workbench');relocate(work,forge['x']-245,forge['y']+100)
    # The right rack originally closed the narrow passage between forge and
    # grove after fitting the building to the unchanged wall diamond.
    rack=[p for p in PROPS if p['assetId']=='weapon-rack'][-1];relocate(rack,forge['x']+380,forge['y']+60)
    # Move the festival poles away from the cleric and altar sight line.
    bunting=[p for p in PROPS if p['assetId']=='bunting'][-1]
    relocate(bunting,*point(906,826))
    table=[p for p in PROPS if p['assetId']=='market-table'][-1]
    if 'low-market-table' in ASSETS:
        table['assetId']='low-market-table';table['scale']=118*ART_SCALE/ASSETS['low-market-table']['width']
    relocate(table,*point(884,831))
    relocate(entity('recycle-npc'),table['x'],table['y']-135)
    # Bench sits on the dry rest area, with a broad approach around both ends.
    pondbench=[p for p in PROPS if p['assetId']=='bench'][0];relocate(pondbench,*point(1172,704))
    restbench=[p for p in PROPS if p['assetId']=='bench'][1];relocate(restbench,forge['x']-230,forge['y']+275)
    gem=entity('gemshop')
    relocate(gem,gem['x']+200,gem['y']-125)
    # Ground footprint follows its plinth rather than the projecting sign/eaves.
    for b in BLOCKERS:
        if b['assetId']=='gemshop':b['rx']=210;b['ry']=72
    tailor=entity('tailor');shopcounter=[p for p in PROPS if p['assetId']=='market-table'][0]
    shopcounter['assetId']='low-market-table';shopcounter['scale']=87*ART_SCALE/ASSETS['low-market-table']['width']
    relocate(shopcounter,tailor['x']+160,tailor['y']+300)
    woman=min([p for p in PROPS if p['assetId']=='villager-woman'],key=lambda p:abs(p['x']-point(416,540)[0])+abs(p['y']-point(416,540)[1]))
    relocate(woman,shopcounter['x'],shopcounter['y']-110)
    gemcounter=next(p for p in PROPS if p['assetId']=='bar-counter')
    gemcounter['assetId']='low-market-table';gemcounter['scale']=80*ART_SCALE/ASSETS['low-market-table']['width']
    relocate(gemcounter,gem['x']+335,gem['y']+75)
    woman=min([p for p in PROPS if p['assetId']=='villager-woman'],key=lambda p:abs(p['x']-point(430,756)[0])+abs(p['y']-point(430,756)[1]))
    relocate(woman,gemcounter['x'],gemcounter['y']-95)
    # Freeze the actual native wall boundary (.022); the interior shoulder is
    # authored anew with the new furnishings, rather than retaining old props.
    for e in ENTITIES:
        p=next(p for p in PROPS if p.get('editorId')==e['id']);e.update(x=p['x'],y=p['y'],scale=p['scale'])
    collision=[]
    oldgrid=old['collisionGrid']['passable']
    for r in range(192):
        sy=(r+.5)*32;line=[]
        for c in range(192):
            sx=(c+.5)*32;gu,gv=uv(sx,sy)
            boundary=min(gu,gv,1-gu,1-gv)<=.022
            ok=oldgrid[r][c]=='1' if boundary else True
            if not boundary:
                ok=not water[round(sy),round(sx)]
                if ok:
                    for b in BLOCKERS:
                        if (max(0,abs(sx-b['x'])-16)/b['rx'])**2+(max(0,abs(sy-b['y'])-16)/b['ry'])**2<1:ok=False;break
            line.append('1' if ok else '0')
        collision.append(''.join(line))
    world=lambda x,y:{'x':float((x-SIZE/2)/PPU),'y':float((SIZE/2-y)/PPU)}
    spawn=point(650,646)
    collision,refinement=refine_walkspace(collision,spawn)
    used={p['assetId'] for p in PROPS}
    for key in list(ASSETS):
        if key not in used:ASSETS.pop(key)
    scene=deepcopy(old['scene']);scene.update(floorChunks=chunks,props=PROPS,assets=ASSETS,sourceMapId=REV,terrainSourceRevision=REV)
    save(OUT/'source-assets.json',{'revision':REV,'route':'host_image:built-in-imagegen + existing registered PNGs','assets':RECEIPTS,'generatedCalls':len(list((ART/'creation').glob('*.receipt.json'))),'externalApiCalls':0})
    scene['registrySha256']=sha(OUT/'source-assets.json')
    m=deepcopy(old);m.update(revision=REV,heroSpawn=world(*spawn),scene=scene,terrainEdgeRevision=REV)
    m['collisionGrid']['passable']=collision
    save(OUT/'reference-layout.json',{'reference':'user-reference.png','projection':{'referenceTop':REF_TOP.tolist(),'referenceU':REF_U.tolist(),'referenceV':REF_V.tolist(),'targetTop':TOP.tolist(),'targetU':U.tolist(),'targetV':V.tolist()},'entities':ENTITIES,'smithHidden':False})
    m['approvedLayout']={'source':'reference-layout.json','sha256':sha(OUT/'reference-layout.json'),'entities':ENTITIES,'positionsFrozen':True,'replacesPreviouslyFrozenLayout':True}
    m['landscape']={'waterMaskSha256':sha(OUT/'qa/water-block-mask.png'),'treeCount':25,'blockers':BLOCKERS,'collisionRefinement':refinement}
    save(OUT/'map.json',m)
    npc=read(ART/'before'/NPC);npc.update(revision=REV,layoutSource=REV)
    for n in npc['npcs']:
        if n['functionId']=='strengthen':n.update(assetId='subject-smith-npc',additionalHitAssetIds=['subject-smith-building'])
    save(OUT/'npcs.json',npc)
    preview=floor.copy()
    for p in sorted(PROPS,key=lambda v:(0 if v['layer']=='rear' else 1,v['depth'])):
        a=ASSETS[p['assetId']];f=ROOT/'assets/resources'/(a['texture']+'.png') if p.get('role')=='city-wall' else OUT/'assets'/(p['assetId']+'.png')
        im=resized(Image.open(f).convert('RGBA'),a['width']*p['scale'])
        preview.alpha_composite(im,(round(p['x']-im.width*p['pivot'][0]),round(p['y']-im.height*p['pivot'][1])))
    preview.convert('RGB').save(OUT/'town-final.png',optimize=True)
    preview.resize((3072,3072),Image.Resampling.LANCZOS).convert('RGB').save(OUT/'town-3072.png',optimize=True)
    preview.crop((100,1100,6044,5100)).resize((2048,1378),Image.Resampling.LANCZOS).convert('RGB').save(OUT/'town-overview.jpg',quality=95)
    save(OUT/'design-record.json',{'revision':REV,'nativeWallsUnchanged':True,'outerCollisionFrozenMarginUV':.022,'interiorOnly':True,'smithVisible':True,'staticPeople':True,'world':[96,96],'sourcePixelsPerWorldUnit':64,'actorScaleUnchanged':True,'newEconomyRules':False,'treeCount':25,'props':len(PROPS),'assets':len(ASSETS),'generation':'built-in imagegen, no paid API calls'})
    print(json.dumps({'revision':REV,'props':len(PROPS),'assets':len(ASSETS),'blockers':len(BLOCKERS)}))

def install():
    assert not (ART/'registration.json').exists(),'Installed once; never overwrite an accepted revision'
    before=read(ART/'Project-before-assets.json');receipts=read(ART/'before-receipts.json')
    for rel in [MAP,NPC,ACTIVE]:assert sha(ROOT/rel)==receipts[rel],'Concurrent target changed: '+rel
    for name in ['mengzhong-map.py','return-to-town.py','town-interactions.py']:
        assert "('town-natural-approved-20261112','town-native-terrain-edges-20261112')" in (ROOT/'tools'/name).read_text(encoding='utf-8'),'Historical guard changed: '+name
    m=read(OUT/'map.json');old=read(ART/'before'/MAP)
    walls=lambda d:[p for p in d['scene']['props'] if p.get('role')=='city-wall']
    assert walls(m)==walls(old),'Native wall placements cannot change'
    for p in walls(old):
        a=old['scene']['assets'][p['assetId']];rel='assets/resources/'+a['texture']+'.png'
        assert sha(ROOT/rel)==before[rel],'Native wall bytes cannot change'
    folder=ROOT/'assets/resources'/PREFIX;assert not folder.exists(),'New runtime folder already exists'
    folder.mkdir();save(str(folder)+'.meta',{'ver':'1.2.0','importer':'directory','imported':True,'uuid':str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/directory')),'files':[],'subMetas':{},'userData':{}})
    textures=[]
    for key,a in m['scene']['assets'].items():
        if a['texture'].startswith(PREFIX+'/'):textures.append((OUT/'assets'/(key+'.png'),folder/(key+'.png')))
    for c in m['scene']['floorChunks']:textures.append((OUT/'ground-chunks'/(Path(c['texture']).name+'.png'),folder/(Path(c['texture']).name+'.png')))
    for src,dst in textures:shutil.copyfile(src,dst);png_meta(dst)
    save(ROOT/MAP,m);save(ROOT/NPC,read(OUT/'npcs.json'))
    oldactive=read(ROOT/ACTIVE);active=deepcopy(oldactive)
    active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,tool='tools/town-reference-interior.py',previousSource=oldactive,
      interactionsRevision=REV,interactionsSource=f'art-source/maps/{REV}/registration.json')
    save(ROOT/ACTIVE,active)
    ui=read(ROOT/'art-source/ui/town-interactions-active.json');ui['townLayoutOverrideSource']=f'art-source/maps/{REV}/registration.json';save(ROOT/'art-source/ui/town-interactions-active.json',ui)
    now=inventory(ROOT);changed=sorted(p for p in before if p in now and before[p]!=now[p]);added=sorted(set(now)-set(before))
    own=[MAP,NPC,'assets/scripts/MengzhongNpcDialogue.ts']
    concurrent={p:{'before':before[p],'observed':now[p]} for p in changed if p not in own}
    save(ART/'concurrent-observed.json',concurrent)
    hashes={p:now[p] for p in own+added if not p.endswith('.meta')}
    for rel,h in hashes.items():
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel,h in hashes.items():
        row={'path':rel,'sha256':h,'source':str(ART/'runtime'/rel),'sourceSha256':h,'artSource':REV}
        if rel in rows:row['previousSource']=rows[rel]
        rows[rel]=row
    manifest['resources']=sorted(rows.values(),key=lambda v:v['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    for name in ['map.json','npcs.json','source-assets.json','reference-layout.json','road-layout.json','design-record.json']:
        shutil.copyfile(OUT/name,ART/name)
    # Preserve old revisions as records while routing read-only checks to the
    # active revision. Their installers already refuse repeat installation.
    for name in ['town-terrain-edges.py','town-natural-approved.py']:
        p=ROOT/'tools'/name;code=p.read_text(encoding='utf-8')
        for action in ['verify','compiled']:
            needle=f'def {action}():\n'
            guard=f"    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='{REV}':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-reference-interior.py'),'{action}'],check=True)\n        return\n"
            assert needle in code;code=code.replace(needle,needle+guard,1)
        p.write_text(code,encoding='utf-8')
    for name in ['mengzhong-map.py','return-to-town.py','town-interactions.py']:
        p=ROOT/'tools'/name;code=p.read_text(encoding='utf-8');needle="('town-natural-approved-20261112','town-native-terrain-edges-20261112')"
        assert needle in code,name
        p.write_text(code.replace(needle,"('town-natural-approved-20261112','town-native-terrain-edges-20261112','"+REV+"')"),encoding='utf-8')
    reg={'revision':REV,'previousRevision':old['revision'],'runtimeHashes':hashes,'ownChanged':own,'ownAdded':added,'existingMetaPreserved':True,'nativeWallAssetsAndPlacementsUnchanged':True,
      'outsideFloorPixelsUnchanged':True,'world':[96,96],'smithVisible':True,'fourExistingFunctionsPreserved':True,'newEconomyRules':False,'artRoute':'host_image:built-in-imagegen',
      'imageGenerationCalls':len(list((ART/'creation').glob('*.receipt.json'))),'externalApiCalls':0,'estimateUsd':0,'limitations':['No physical phone tested; browser touch is simulated.','New townspeople and scene fire/water are static art.']}
    save(ART/'registration.json',reg);verify();print('Installed reference interior; native walls retained.')

def verify():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'verify'],check=True);return
    reg=read(ART/'registration.json');before=read(ART/'Project-before-assets.json');now=inventory(ROOT)
    for rel,h in reg['runtimeHashes'].items():assert sha(ROOT/rel)==h,rel
    for rel,h in reg.get('newMetaHashes',{}).items():assert sha(ROOT/rel)==h,'New metadata changed: '+rel
    for name,h in reg.get('generatedSourceHashes',{}).items():assert sha(ART/'creation'/name)==h,'Archived generated master changed: '+name
    old=read(ART/'before'/MAP);m=read(ROOT/MAP)
    assert m==read(OUT/'map.json'),'Runtime and authored map differ'
    assert read(ROOT/NPC)==read(OUT/'npcs.json')
    assert m['width']==m['height']==96 and m['safeZone'] and m['heroSpawn']!=old['heroSpawn']
    for k in ['wolfSpawns','redBoarSpawns','whiteBoarSpawns','previewSpawns']:assert not m[k]
    for k in ['displayScale','sourceWidth','sourceHeight','background','scaleBasis']:assert m['scene'][k]==old['scene'][k],k
    walls=lambda d:[p for p in d['scene']['props'] if p.get('role')=='city-wall']
    assert walls(m)==walls(old)
    for p in walls(old):
        k=p['assetId'];assert m['scene']['assets'][k]==old['scene']['assets'][k]
        rel='assets/resources/'+old['scene']['assets'][k]['texture']+'.png';assert sha(ROOT/rel)==before[rel]
    for r,row in enumerate(m['collisionGrid']['passable']):
        for c,value in enumerate(row):
            u,v=uv((c+.5)*32,(r+.5)*32)
            if min(u,v,1-u,1-v)<=.022:assert value==old['collisionGrid']['passable'][r][c],'Outside collision changed'
    oldfloor=np.array(floor_from_chunks(old).resize((3072,3072),Image.Resampling.NEAREST))
    floor=np.array(floor_from_chunks(m).resize((3072,3072),Image.Resampling.NEAREST));mask=np.array(Image.open(OUT/'qa/interior-mask.png'))>0
    assert np.array_equal(oldfloor[~mask],floor[~mask]),'Outside native floor pixels changed'
    props=m['scene']['props'];ids={p['assetId'] for p in props}
    npcs=read(ROOT/NPC)['npcs'];assert len(npcs)==4
    assert {n['functionId'] for n in npcs}=={'strengthen','membership','bloodstone','recycle'}
    assert all(n['assetId'] in ids for n in npcs)
    assert any(p.get('editorId')=='smith-npc' for p in props)
    assert next(n for n in npcs if n['functionId']=='strengthen')['additionalHitAssetIds']==['subject-smith-building']
    outside=[]
    for p in props:
        if p['role']=='city-wall':continue
        a=m['scene']['assets'][p['assetId']];im=resized(Image.open(ROOT/'assets/resources'/(a['texture']+'.png')),a['width']*p['scale'])
        ay,ax=np.nonzero(np.array(im.getchannel('A'))>3)
        u,v=uv(ax+p['x']-im.width*p['pivot'][0],ay+p['y']-im.height*p['pivot'][1])
        assert np.all((u>=.017)&(u<=.983)&(v>=.017)&(v<=.983)),p.get('editorId',p['assetId'])+' crosses exterior'
    changed={p for p in before if p in now and before[p]!=now[p]};added=set(now)-set(before);deleted=set(before)-set(now)
    concurrent=read(ART/'concurrent-observed.json')
    assert changed==set(reg['ownChanged'])|set(concurrent),sorted(changed-set(reg['ownChanged'])-set(concurrent))
    assert added==set(reg['ownAdded']) and not deleted
    for p in reg['ownChanged']:
        if ROOT.joinpath(p+'.meta').exists():assert sha(ROOT/(p+'.meta'))==before[p+'.meta']
    assert inventory(ROOT.parent/'Demo')==read(ART/'Demo-before-assets.json'),'Demo changed'
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
    rows={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    for rel,h in reg['runtimeHashes'].items():assert rows[rel]['sha256']==h and sha(rows[rel]['source'])==h
    save(REPORT/'verification.json',{'status':'pass','ownChanged':reg['ownChanged'],'ownAdded':len(added),'deleted':0,'concurrentChangesPreserved':list(concurrent),'unrelatedProjectAssetsPreserved':len(before)-len(changed),
      'demoAssetsPreserved':len(read(ART/'Demo-before-assets.json')),'nativeWallPngs':len(walls(m)),'nativeWallPlacementsIdentical':True,'outsideFloorPixelDifferences':0,'exteriorPropPixelDifferences':0,'outsideCollisionDifferences':0,'smithVisible':True,'fourServices':True,'existingMetaUnchanged':True})
    print('PASS runtime scope, exact native walls/outside, all existing UUIDs, four services and visible smith.')

def compiled():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'compiled'],check=True);return
    reg=read(ART/'registration.json');m=read(ROOT/MAP);build=ROOT/'build/web-desktop'
    textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}
    for texture in textures:
        p=ROOT/'assets/resources'/(texture+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(p),'Compiled PNG '+texture
    def contains(o,w):
        if o==w:return True
        if isinstance(o,dict):return any(contains(v,w) for v in o.values())
        return isinstance(o,list) and any(contains(v,w) for v in o)
    for rel in [MAP,NPC]:
        uid=read(ROOT/(rel+'.meta'))['uuid'];files=list((build/'assets/resources').rglob(uid+'.json'));assert len(files)==1 and contains(read(files[0]),read(ROOT/rel)),rel
    sources={}
    for p in build.rglob('*.js.map'):
        data=read(p)
        for n,c in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    names=['DemoGame','SharedMapScene','MengzhongNpcDialogue','MengzhongWorldMap','PopupManager','TownInteractionUi','BottomNavigation','ReferencePopup']
    for n in names:assert sources.get(n+'.ts')==(ROOT/f'assets/scripts/{n}.ts').read_text(encoding='utf-8').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','pngs':len(textures),'mapAndNpcJsonExact':True,'fullTsSourceMaps':names})
    print('PASS',len(textures),'compiled PNGs, two complete JSON assets and eight full TS source maps.')

def revise():
    """Finalize a QA correction in this still-active task, retaining all drafts."""
    reg=read(ART/'registration.json');assert not reg.get('finalized'),'Accepted revision is immutable; create a new revision'
    assert read(ROOT/ACTIVE)['revision']==REV
    assert sha(ROOT/MAP)==reg['runtimeHashes'][MAP],'Concurrent map changes require reconciliation'
    previous=read(ROOT/MAP);new=read(OUT/'map.json')
    for key in ['scene','approvedLayout','width','height','safeZone']:assert previous[key]==new[key],key+' changed during spawn correction'
    hdir=REPORT/'qa-history';hdir.mkdir(exist_ok=True)
    p=hdir/'map-before-visible-spawn.json';assert not p.exists(),'Retain prior draft once'
    shutil.copyfile(ROOT/MAP,p)
    save(ROOT/MAP,new);shutil.copyfile(ROOT/MAP,ART/'runtime'/MAP);shutil.copyfile(OUT/'map.json',ART/'map.json')
    h=sha(ROOT/MAP);reg['runtimeHashes'][MAP]=h
    reg['spawnCorrection']={'before':previous['heroSpawn'],'after':new['heroSpawn'],'reason':'Clear front-left portal arrival, outside red altar occlusion; hero render and scale unchanged','evidence':'reports/'+REV+'/390-hero-occlusion-normal.png'}
    save(ART/'registration.json',reg)
    manifest=read(ROOT/'resource-manifest.json');row=next(r for r in manifest['resources'] if r['path']==MAP)
    assert row['artSource']==REV;row['sha256']=row['sourceSha256']=h;save(ROOT/'resource-manifest.json',manifest)
    verify();print('Finalized visible portal arrival; all before snapshots retained.')

def bundle():
    m=read(OUT/'map.json');nav=read(REPORT/'navigation.json');objects=[]
    preview_ground=Image.open(OUT/'layers/ground.png').convert('RGBA')
    preview_front=Image.new('RGBA',(SIZE,SIZE))
    for i,p in enumerate(m['scene']['props']):
        a=m['scene']['assets'][p['assetId']];f=OUT/'assets'/(p['assetId']+'.png')
        if p['role']=='city-wall' and not f.exists():shutil.copyfile(ROOT/'assets/resources'/(a['texture']+'.png'),f)
        foreground=p['role']=='city-wall' and p['layer']=='objects'
        layer='foreground' if foreground else ('rear' if p['layer']=='rear' else 'objects')
        if foreground or p['layer']=='rear':
            im=resized(Image.open(f),a['width']*p['scale'])
            (preview_front if foreground else preview_ground).alpha_composite(im,(round(p['x']-im.width*p['pivot'][0]),round(p['y']-im.height*p['pivot'][1])))
            continue
        objects.append({'id':'prop-'+str(i).zfill(3),'prop':p['assetId'],'image':'assets/'+p['assetId']+'.png','image_sha256':sha(f),'x':p['x'],'y':p['y'],'scale':p['scale'],
          'anchor_px':[a['width']*p['pivot'][0],a['height']*p['pivot'][1]],'solid':False,'layer':layer,'sortY':p['depth'],
          'occlusion':'foreground' if foreground else ('tall' if p['role'] in ['building','tree','lamp','landmark'] else 'low'),
          'occupant_policy':'static_front' if foreground else ('static_back' if layer=='rear' else 'y_sort')})
    rects=[]
    for r,row in enumerate(m['collisionGrid']['passable']):
        c=0
        while c<192:
            if row[c]=='1':c+=1;continue
            start=c
            while c<192 and row[c]=='0':c+=1
            rects.append([start*32,r*32,(c-start)*32,32])
    spawn={'id':'arrival','x':m['heroSpawn']['x']*64+3072,'y':3072-m['heroSpawn']['y']*64}
    interactions=[{'id':r['name'],'x':r['approach']['x']*64+3072,'y':3072-r['approach']['y']*64,'reach':70} for r in nav['routes']]
    adapter=read(ART/'preview-adapter.json') if (ART/'preview-adapter.json').exists() else None
    if adapter:
        assert adapter['nativeCollisionSha256']==hashlib.sha256(json.dumps(m['collisionGrid'],sort_keys=True).encode()).hexdigest()
        rects.extend(adapter['conservativeRects'])
        for target in interactions:
            if target['id'] in adapter['interactionApproaches']:target.update(adapter['interactionApproaches'][target['id']])
    preview_ground.save(OUT/'layers/preview-ground.png',optimize=True);preview_front.save(OUT/'layers/preview-foreground.png',optimize=True)
    b={'schema':'generate2dmap.map_bundle.v2','id':'mengzhong','name':'Reference town interior — native walls preserved','world':{'width':6144,'height':6144,'unit':'px'},
      'layers':[{'name':'ground','kind':'image','image':'layers/preview-ground.png','sha256':sha(OUT/'layers/preview-ground.png')},{'name':'objects','kind':'objects'},{'name':'foreground','kind':'image','image':'layers/preview-foreground.png','sha256':sha(OUT/'layers/preview-foreground.png')}],
      'objects':objects,'collision':{'actorRadius':nav['radius']*64,'ySquash':1,'rects':rects,'rectCell':32},'nav':{'cell':21},'spawns':[spawn],'interactions':interactions,'portals':[],
      'art_source':'host_image','camera':{'tiltDeg':0,'pixelToWorld':1/64,'bounds':[0,0,6144,6144]},
      'provenance':{'route':'built-in-imagegen + existing native walls','tool':'town-reference-interior','version':'1.0','params':{'nativeCollisionSource':'Cocos Battle.canOccupy','radius':nav['radius'],'nativeWallPlacementsUnchanged':True},'inputs':[],
       'imageGenerationCalls':len(list((ART/'creation').glob('*.receipt.json'))),'externalApiCalls':0,'previewStaticLayers':'The standalone renderer has one object band. Native rear props and front walls are flattened into separate before/after image layers here; all 146 native runtime placements remain independent in map.json.'}}
    if adapter:b['provenance']['previewAdapter']={k:v for k,v in adapter.items() if k!='conservativeRects'}
    save(OUT/'map-bundle.json',b);print('Exported map bundle with',len(objects),'independent objects and',len(interactions),'walk routes.')


# The current accepted town supersedes historical runtime installers.

# Latest road floor artwork extends and preserves the accepted greenery scene.
if __name__ == '__main__':
    import sys as _road_sys, subprocess as _road_sub, json as _road_json
    from pathlib import Path as _RoadPath
    _road_root = _RoadPath(__file__).resolve().parents[1]
    _road_active = _road_json.loads((_road_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _road_active.get('revision') == 'town-road-ground-dressing-20261115':
        _road_cmd = _road_sys.argv[1] if len(_road_sys.argv)>1 else 'verify'
        if _road_cmd in ('verify','compiled','http_verify','scope','installed'):
            _road_cmd = 'verify' if _road_cmd in ('scope','installed') else _road_cmd
            _road_sys.exit(_road_sub.call([_road_sys.executable,'-X','utf8',str(_road_root/'tools/town-road-dressing.py'),_road_cmd]))
        raise SystemExit('Historical town writing disabled: preserve town-road-ground-dressing-20261115; use current source workflow.')

if __name__ == '__main__':
    import sys as _town_sys, subprocess as _town_sub
    from pathlib import Path as _TownPath
    import json as _town_json
    _town_root = _TownPath(__file__).resolve().parents[1]
    _town_active = _town_json.loads((_town_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _town_active.get('revision') == 'town-greenery-decoration-20261115':
        _town_cmd = _town_sys.argv[1] if len(_town_sys.argv)>1 else 'verify'
        if _town_cmd in ('verify','compiled','http_verify','scope','installed'):
            _town_cmd = 'verify' if _town_cmd in ('scope','installed') else _town_cmd
            _town_sys.exit(_town_sub.call([_town_sys.executable,'-X','utf8',str(_town_root/'tools/town-decoration.py'),_town_cmd]))
        raise SystemExit('Historical town writing is disabled: preserve town-greenery-decoration-20261115; use the current authoring workflow.')

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

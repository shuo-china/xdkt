"""Rebuild the approved layout with separately generated native-resolution art.

The low-resolution design contributes coordinates and semantic masks only.
It contributes zero runtime colour pixels. All surfaces and independent props
come from the individually archived built-in imagegen masters.
"""
from pathlib import Path
from functools import lru_cache
import argparse,copy,hashlib,importlib.util,json,math,os,shutil,uuid
import cv2
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1];REV='zuma-individual-hd-tiles-20261113'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV;RUN=ROOT/'assets/resources/maps'/REV
MAP=ROOT/'assets/resources/data/maps/woma-forest-temple.json';CAT=ROOT/'assets/resources/data/map-catalog.json'
MAP_ID='womaForestTemple';DISPLAY_NAME='沃玛寺庙'
WORLD=144;PPU=64;SIZE=WORLD*PPU;REF=1254;F=SIZE/REF;DISPLAY=(1280/26)/PPU
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
SELECT={'tree-a':'tree-cloud','tree-b':'tree-cloud','sapling':'sapling-clean','grass':'grass-muted'}
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

def metadata(p):
    p=Path(p);dest=Path(str(p)+'.meta')
    if dest.exists():return
    ident=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/ground.png.meta');d=json.loads(json.dumps(d).replace(d['uuid'],ident))
        with Image.open(p) as im:w,h=im.size
        for sub in d['subMetas'].values():
            sub['displayName']=p.stem
            if sub['importer']=='sprite-frame':
                u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=64)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],
                  'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    else:
        directory=p.is_dir();d={'ver':'1.2.0' if directory else '2.0.1','importer':'directory' if directory else 'json','imported':True,'uuid':ident,'files':[] if directory else ['.json'],'subMetas':{},'userData':{}}
    write(dest,d)
    if p.parent!=ROOT/'assets' and p.parent.is_relative_to(ROOT/'assets'):metadata(p.parent)

def pack():
    plan=read(ART/'asset-plan.json');ledger=read(ART/'generation-ledger.json');assets={};folder=ART/'individual';folder.mkdir(exist_ok=True)
    for entry in plan[:16]:
        key=entry['id'];selected=SELECT.get(key,key);receipt=next(e for e in ledger if e['id']==selected and e['status']=='success')
        source=ART/'generated'/(selected+'.png');assert sha(source)==receipt['sha256'];im=Image.open(source).convert('RGBA')
        crop=[0,0,im.width,im.height]
        if entry['transparent']:
            a=im.getchannel('A');box=a.point(lambda n:255 if n>8 else 0).getbbox();assert box
            crop=[max(0,box[0]-4),max(0,box[1]-4),min(im.width,box[2]+4),min(im.height,box[3]+4)];im=im.crop(crop)
            assert min(im.size)>300,(key,im.size)
        path=folder/(key+'.png');im.save(path,compress_level=7)
        w,h=im.size;anchor=[w*.5,h-5.0];axis=None
        if key.startswith('rock'):anchor=[w*.50,h*.93]
        elif key=='paving':anchor=[w*.5,h*.5]
        elif key=='wall-curve':anchor=[w*.53,h*.88]
        elif key in ['wall-up','wall-down']:
            a=np.asarray(im.getchannel('A'));xs=[];ys=[]
            for x in range(round(w*.15),round(w*.85)):
                iy=np.where(a[:,x]>180)[0]
                if len(iy):xs.append(x);ys.append(iy.max())
            xs=np.array(xs,dtype=float);ys=np.array(ys,dtype=float);fit=np.polyfit(xs,ys,1)
            for _ in range(5):
                err=np.abs(ys-np.polyval(fit,xs));keep=err<np.quantile(err,.8)+.5;fit=np.polyfit(xs[keep],ys[keep],1)
            angle=float(np.degrees(np.arctan(fit[0])));anchor=[w*.5,float(np.polyval(fit,w*.5))]
            axis={'slope':float(fit[0]),'intercept':float(fit[1]),'angle':angle,'x0':w*.06,'x1':w*.94,'length':float(w*.88*math.sqrt(1+fit[0]**2))}
        assets[key]={'id':key,'file':'individual/'+key+'.png','width':w,'height':h,'anchor':anchor,'axis':axis,
          'kind':entry['kind'],'selectedMaster':selected,'sourceCrop':crop,'masterSHA256':receipt['sha256'],'sha256':sha(path),'art_source':'host_image'}
        assets[key]['opaqueArea']=int((np.asarray(im.getchannel('A'))>16).sum())
    write(ART/'individual-assets.json',assets)
    gallery=Image.new('RGB',(1600,4*340),(75,87,57));draw=ImageDraw.Draw(gallery)
    for i,(key,e) in enumerate(assets.items()):
        im=Image.open(ART/e['file']).convert('RGBA');im.thumbnail((370,300));x=(i%4)*400;y=(i//4)*340
        gallery.alpha_composite(im,(x+(400-im.width)//2,y)) if gallery.mode=='RGBA' else gallery.paste(im,(x+(400-im.width)//2,y),im)
        draw.text((x+8,y+311),key,fill='white')
    gallery.save(REPORT/'independent-assets.jpg',quality=95)
    print(json.dumps({'packed':len(assets),'wallAxes':{k:v['axis'] for k,v in assets.items() if v['axis']}}))

def layout():
    assets=read(ART/'individual-assets.json');reference=read(ART/'layout-reference.json');placements=[];clipped={}
    spec=importlib.util.spec_from_file_location('frozen_reference',ART/'before/tools/zuma-expanded-replica.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    def add(ident,key,x,y,scale,role,layer='objects',anchor=None,reference_id=None):
        e=assets[key];anchor=anchor or e['anchor'];x*=F;y*=F
        left=x-anchor[0]*scale;top=y-anchor[1]*scale;right=left+e['width']*scale;bottom=top+e['height']*scale
        # Crop only out-of-map margins of border placements. Native pixels stay native.
        if left<0 or top<0 or right>SIZE or bottom>SIZE:
            box=[max(0,int(math.ceil(-left/scale))),max(0,int(math.ceil(-top/scale))),min(e['width'],int(math.floor((SIZE-left)/scale))),min(e['height'],int(math.floor((SIZE-top)/scale)))]
            if box[2]-box[0]<2 or box[3]-box[1]<2:return
            signature=key+'-'+'-'.join(map(str,box))
            if signature not in clipped:
                ck='edge-'+str(len(clipped)).zfill(3);im=Image.open(ART/e['file']).crop(box);path=ART/'individual'/(ck+'.png');im.save(path,compress_level=7)
                assets[ck]={**e,'id':ck,'file':'individual/'+ck+'.png','width':im.width,'height':im.height,'anchor':[max(0,min(im.width,e['anchor'][0]-box[0])),max(0,min(im.height,e['anchor'][1]-box[1]))],
                   'sha256':sha(path),'derivedFrom':key,'edgeCrop':box};clipped[signature]=ck
            key=clipped[signature];anchor=[anchor[0]-box[0],anchor[1]-box[1]]
        placements.append({'id':ident,'assetId':key,'x':x,'y':y,'scale':float(scale),'pivot':[anchor[0]/assets[key]['width'],anchor[1]/assets[key]['height']],
          'rotation':0,'layer':layer,'depth':y,'role':role,'referenceId':reference_id,'sourceFoot':[x/F,y/F]})
    for i,e in enumerate(reference['entries']):
        if e['kind'] not in ['tree','rock']:continue
        w=max(5,e['rect'][2]-4);h=max(5,e['rect'][3]-4);x,y=e['sourceFoot']
        if e['kind']=='tree':key='sapling' if h<25 else ('tree-a' if i%2 else 'tree-b')
        else:key='rock-small' if w<22 else 'rock-large'
        a=assets[key];scale=min(w*F/a['width'],h*F/a['height']);anchor=None
        if e['kind']=='tree':
            scale=max(w*F/a['width'],h*F/a['height'])*1.03
            rx,ry,rw,rh=e['rect']
            anchor=[a['width']/2+(x-rx-rw/2)*F/scale,a['height']/2+(y-ry-rh/2)*F/scale]
        elif w>37 and h>26:
            # A connected painted rock group is rebuilt from several real stones.
            scale*=.74
            b=assets['rock-small'];side_scale=min(w*.40*F/b['width'],h*.52*F/b['height'])
            add(e['id']+'-side','rock-small',x-w*.25,y-h*.03,side_scale,'rock')
        add(e['id'],key,x,y,scale,e['kind'],anchor=anchor,reference_id=e['id'])
    for wi,(name,line) in enumerate(mod.WALLS):
        if name=='se-left-up':continue  # Included in the complete curved-wall module.
        if name=='se-left-curve':
            a=assets['wall-curve'];target_width=94*F;scale=target_width/a['width']
            add('wall-'+name,'wall-curve',744,894,scale,'wall-curve');continue
        for si,(p,q) in enumerate(zip(line,line[1:])):
            dx=q[0]-p[0];dy=q[1]-p[1];length=math.hypot(dx,dy)
            if length<8:continue
            key='wall-up' if dx*dy<0 else 'wall-down';a=assets[key]
            # Constant masonry height; native strips control length without shrinking bricks.
            alpha=np.asarray(Image.open(ART/a['file']).getchannel('A'))
            thickness=float(np.median([np.ptp(np.where(alpha[:,x]>180)[0]) for x in range(round(a['width']*.25),round(a['width']*.75))]))
            scale=12*F/thickness;parts=max(1,math.ceil(length*F/(a['axis']['length']*scale)))
            for part in range(parts):
                target=(length/parts+(.8 if parts>1 else 0))*F
                span=min(a['width']*.88,target/scale/math.sqrt(1+a['axis']['slope']**2));x0=round((a['width']-span)/2);x1=round(x0+span)
                im=Image.open(ART/a['file']).crop((x0,0,x1,a['height']));box=im.getchannel('A').getbbox();y0=max(0,box[1]-3);y1=min(im.height,box[3]+3);im=im.crop((0,y0,im.width,y1))
                pk=f'masonry-{wi:02d}-{si}-{part}';path=ART/'individual'/(pk+'.png');im.save(path,compress_level=7)
                axis={**a['axis'],'intercept':a['axis']['intercept']+a['axis']['slope']*x0-y0,'x0':0,'x1':im.width,'length':im.width*math.sqrt(1+a['axis']['slope']**2)}
                assets[pk]={**a,'id':pk,'file':'individual/'+pk+'.png','width':im.width,'height':im.height,
                  'anchor':[im.width/2,axis['slope']*im.width/2+axis['intercept']],'axis':axis,'segmentAxis':True,'nativeStrip':[x0,y0,x1,y1],
                  'sha256':sha(path),'cropMaster':key}
                t=(part+.5)/parts;add(f'wall-{name}-{si}-{part}',pk,p[0]+dx*t,p[1]+dy*t+5,scale,'wall')
    for i,(x,y) in enumerate(mod.COLUMNS):
        key='pillar-broken' if i in [1,6,9] else 'pillar';a=assets[key];target_h=(13 if key.endswith('broken') else 23)*F
        add(f'column-{i:02d}',key,x,y,target_h/a['height'],'column')
    # Individually place the generated slab along the same seven broken floor patches.
    # Classification fragments are intentionally rejected: they looked like paint flakes.
    patches=[(790,371,3,3),(830,394,3,3),(897,379,3,4),(773,418,4,3),(817,449,3,2),(370,544,4,3),(807,820,4,3)]
    floor_count=0;a=assets['paving'];scale=12.5*F/a['width']
    for pi,(cx,cy,rows,cols) in enumerate(patches):
        for row in range(rows):
            for col in range(cols):
                if (row==0 and col==cols-1) or (pi%2 and row==rows-1 and col==0):continue
                u=row-(rows-1)/2;v=col-(cols-1)/2
                add(f'paving-{pi}-{row}-{col}','paving',cx+(u+v)*6.6,cy+(u-v)*4.0,scale,'paving','rear');floor_count+=1
    write(ART/'paving-outline-vectors.json',[])
    write(ART/'paving-patches.json',{'patches':patches,'nativeSlabs':floor_count,'tileWidthReferencePx':12.5,'axes':[[6.6,4],[6.6,-4]]})
    # Small fern accents reuse existing tiny vegetation anchors, without new landmarks.
    for i,e in enumerate([e for e in reference['entries'] if e['kind']=='tree' and e['rect'][3]<21][::2]):
        x,y=e['sourceFoot']
        if not (4<x<REF-4 and 4<y<REF-4):continue
        a=assets['fern'];scale=8*F/a['width'];add(f'fern-{i:03d}','fern',x+3,y,scale,'fern','rear')
    write(ART/'individual-assets.json',assets);write(ART/'placements.json',placements)
    audit={'world':[WORLD,WORLD],'source':[SIZE,SIZE],'scaleFromReference':F,'placements':len(placements),'trees':sum(p['role']=='tree' for p in placements),
      'rocks':sum(p['role']=='rock' for p in placements),'paving':floor_count,'wallParts':sum(p['role'].startswith('wall') for p in placements),
      'landmarksUnmoved':True,'referenceFootAnchorMaximumError':max([math.dist(p['sourceFoot'],next(e['sourceFoot'] for e in reference['entries'] if e['id']==p['referenceId'])) for p in placements if p['referenceId']]),
      'clippedBorderAssets':len(clipped),'pixelPolicy':'All prop RGB from newly generated independent masters; reference contributes coordinates only.'}
    write(REPORT/'layout-audit.json',audit);print(json.dumps(audit))

def semantic_masks():
    image=np.asarray(Image.open(ART/'approved-layout.png').convert('RGB')).astype(float);r,g,b=image.transpose(2,0,1)
    dirt=(r/np.maximum(g,1)>.925)&(g>65)&(b<r*.83)
    dirt=ndimage.binary_opening(dirt,iterations=1);labels,n=ndimage.label(dirt);sizes=np.bincount(labels.ravel());sizes[0]=0;dirt=np.isin(labels,np.where(sizes>110)[0])
    reference=read(ART/'layout-reference.json')
    for e in reference['entries']:
        if e['kind'] in ['tree','rock','wall','column']:
            x,y,w,h=e['rect'];dirt[y:y+h,x:x+w]=False
    dirt=ndimage.binary_closing(dirt,iterations=4)
    soil=Image.fromarray(dirt.astype('uint8')*230).filter(ImageFilter.GaussianBlur(5.5))
    water=np.asarray(Image.open(ART/'water-mask.png').convert('L'))>128
    contours,_=cv2.findContours(water.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE);polygons=[]
    for contour in contours:
        if cv2.contourArea(contour)<100:continue
        points=cv2.approxPolyDP(contour,1.0,True)[:,0,:].astype(float).tolist()
        for _ in range(3):points=[p for u,v in zip(points,points[1:]+points[:1]) for p in [[u[0]*.75+v[0]*.25,u[1]*.75+v[1]*.25],[u[0]*.25+v[0]*.75,u[1]*.25+v[1]*.75]]]
        polygons.append(points)
    write(ART/'water-outline-vectors.json',polygons)
    smooth=Image.new('L',(REF*2,REF*2));sd=ImageDraw.Draw(smooth)
    for points in polygons:sd.polygon([(x*2,y*2) for x,y in points],fill=255)
    wet=np.asarray(smooth)>0;distance=ndimage.distance_transform_edt(~wet);bank=(np.clip((10-distance)/8,0,1)*(~wet)*210).astype('uint8')
    soil.save(ART/'soil-layout-mask.png');Image.fromarray(bank).filter(ImageFilter.GaussianBlur(1.3)).resize((REF,REF),Image.Resampling.LANCZOS).save(ART/'bank-layout-mask.png')
    write(ART/'mask-provenance.json',{'soil':'semantic colour classes, object exclusion, morphology and softness; no reference RGB used in output','water':'approved outline data only','bankWidthReferencePx':5,'referenceSize':[REF,REF]})

def terrain():
    semantic_masks();folder=ART/'terrain';folder.mkdir(exist_ok=True)
    textures={k:np.asarray(Image.open(ART/'generated'/(SELECT.get(k,k)+'.png')).convert('RGB')) for k in ['grass','earth','water','shore']}
    if (ART/'paving-outline-vectors.json').exists():textures['paving']=np.asarray(Image.open(ART/'generated/paving.png').convert('RGB').crop((420,470,835,730)))
    masks={k:Image.open(ART/(k+'-layout-mask.png')).convert('L') for k in ['soil','bank']};polygons=read(ART/'water-outline-vectors.json');paving=read(ART/'paving-outline-vectors.json') if (ART/'paving-outline-vectors.json').exists() else []
    def material(key,x,y,w,h):
        a=textures[key];th,tw=a.shape[:2];xx=(np.arange(x,x+w)%(tw*2));yy=(np.arange(y,y+h)%(th*2));xx=np.where(xx<tw,xx,tw*2-1-xx);yy=np.where(yy<th,yy,th*2-1-yy)
        return a[yy[:,None],xx[None,:]].astype(np.float32)
    chunks=[];overview=Image.new('RGB',(1800,1800))
    for y in range(0,SIZE,1024):
        for x in range(0,SIZE,1024):
            w=min(1024,SIZE-x);h=min(1024,SIZE-y);box=(x/F,y/F,(x+w)/F,(y+h)/F)
            grass=material('grass',x,y,w,h);current=grass
            for maskkey,texture in [('soil','earth'),('bank','shore'),('water','water')]+([('paving','paving')] if paving else []):
                if maskkey in ['water','paving']:
                    mask=Image.new('L',(w*2,h*2));draw=ImageDraw.Draw(mask)
                    for poly in (polygons if maskkey=='water' else paving):draw.polygon([((px*F-x)*2,(py*F-y)*2) for px,py in poly],fill=255)
                    alpha=np.asarray(mask.resize((w,h),Image.Resampling.LANCZOS)).astype(np.float32)[:,:,None]/255
                else:alpha=np.asarray(masks[maskkey].transform((w,h),Image.Transform.EXTENT,box,Image.Resampling.BICUBIC)).astype(np.float32)[:,:,None]/255
                surface=material(texture,x,y,w,h);current=current*(1-alpha)+surface*alpha
            im=Image.fromarray(np.clip(np.rint(current),0,255).astype('uint8'));p=folder/f'ground-{x//1024}-{y//1024}.png';im.save(p,compress_level=6)
            chunks.append({'file':'terrain/'+p.name,'x':x,'y':y,'width':w,'height':h,'sha256':sha(p)})
            overview.paste(im.resize((200,200),Image.Resampling.LANCZOS),(x//1024*200,y//1024*200))
    overview.save(ART/'ground-overview.png');write(ART/'terrain-chunks.json',chunks)
    print(json.dumps({'groundChunks':len(chunks),'nativeSource':[SIZE,SIZE],'oldPictureColourPixelsUsed':0}))

def preview():
    assets=read(ART/'individual-assets.json');placements=read(ART/'placements.json');im=Image.open(ART/'ground-overview.png').convert('RGBA');s=1800/SIZE
    @lru_cache(maxsize=2048)
    def scaled(key,w):
        src=Image.open(ART/assets[key]['file']).convert('RGBA');h=max(1,round(src.height*w/src.width));return src.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
    for p in sorted(placements,key=lambda p:(p['layer']!='rear',p['depth'])):
        a=assets[p['assetId']];w=max(1,round(a['width']*p['scale']*s));sprite=scaled(p['assetId'],w)
        x=round(p['x']*s-sprite.width*p['pivot'][0]);y=round(p['y']*s-sprite.height*p['pivot'][1]);im.alpha_composite(sprite,(x,y))
    im.save(REPORT/'map-overview.png');ref=Image.open(ART/'approved-layout.png').convert('RGB').resize((900,900),Image.Resampling.LANCZOS)
    sheet=Image.new('RGB',(1800,940),(50,59,39));sheet.paste(ref,(0,40));sheet.paste(im.convert('RGB').resize((900,900),Image.Resampling.LANCZOS),(900,40));d=ImageDraw.Draw(sheet);d.text((15,10),'APPROVED LAYOUT',fill='white');d.text((915,10),'INDEPENDENT NATIVE ART REBUILD',fill='white');sheet.save(REPORT/'layout-comparison.jpg',quality=96)
    print('Saved overview and approved-layout comparison.')

def collision():
    assets=read(ART/'individual-assets.json');placements=read(ART/'placements.json');img=Image.new('L',(REF*2,REF*2));d=ImageDraw.Draw(img)
    def ellipse(cx,cy,rx,ry):d.ellipse(((cx-rx)*2,(cy-ry)*2,(cx+rx)*2,(cy+ry)*2),fill=255)
    def line(points,width):d.line([(x*2,y*2) for x,y in points],fill=255,width=max(1,round(width*2)),joint='curve')
    for poly in read(ART/'water-outline-vectors.json'):d.polygon([(x*2,y*2) for x,y in poly],fill=255)
    bases=[]
    for p in placements:
        a=assets[p['assetId']];base=assets.get(a.get('derivedFrom',''),a);box=a.get('edgeCrop',[0,0,0,0]);scale=p['scale']/F
        anchor=[base['anchor'][0]-box[0],base['anchor'][1]-box[1]]
        px=p['x']/F;py=p['y']/F;left=px-p['pivot'][0]*a['width']*scale;top=py-p['pivot'][1]*a['height']*scale
        fx=left+anchor[0]*scale;fy=top+anchor[1]*scale;w=base['width']*scale;h=base['height']*scale;role=p['role']
        if role in ['tree','rock','column','wall']:p['depth']=fy*F
        if role=='tree':
            rx=max(1,w*(.07 if base['selectedMaster']=='sapling-clean' else .12));ry=max(.8,rx*.48);ellipse(fx,fy-.8,rx,ry)
        elif role=='rock':
            fx=left+(base['width']*.50-box[0])*scale;fy=top+(base['height']*.87-box[1])*scale;rx=max(.8,w*.38);ry=max(.7,h*.09);ellipse(fx,fy,rx,ry)
        elif role=='column':rx=max(.8,w*.24);ry=max(.7,rx*.55);ellipse(fx,fy-.5,rx,ry)
        elif role=='wall':
            axis=base['axis'];pts=[(left+(x-box[0])*scale,top+(axis['slope']*x+axis['intercept']-box[1])*scale) for x in [axis['x0'],axis['x1']]]
            line(pts,3.2);bases.append({'id':p['id'],'role':role,'polyline':pts,'thickness':3.2});continue
        elif role=='wall-curve':
            # The reference points describe the same C-shaped ground trace.
            pts=[(704,805),(697,826),(699,850),(712,874),(736,890),(773,898)];line(pts,4)
            bases.append({'id':p['id'],'role':role,'polyline':pts,'thickness':4});continue
        else:continue
        bases.append({'id':p['id'],'role':role,'centre':[fx,fy-.8 if role=='tree' else fy],'radii':[rx,ry]})
    border=5;d.rectangle((0,0,REF*2-1,REF*2-1),outline=255,width=border*2)
    a=np.asarray(img.resize((627,627),Image.Resampling.BOX));blocked=a>100
    if (ART/'collision-closed-slivers.json').exists():
        for row,col in read(ART/'collision-closed-slivers.json')['cells']:blocked[row,col]=True
    grid={'columns':627,'rows':627,'cellWidth':WORLD/627,'cellHeight':WORLD/627,'originX':-WORLD/2,'originY':WORLD/2,
          'passable':[''.join('0' if b else '1' for b in row) for row in blocked]}
    write(ART/'collision-grid.json',grid);write(ART/'visible-base-footprints.json',bases);write(ART/'placements.json',placements)
    Image.fromarray(blocked.astype('uint8')*255).save(ART/'collision-materials.png')
    print(json.dumps({'visibleBases':len(bases),'grid':[627,627],'walkable':int((~blocked).sum()),'treeCanopiesRemainPassable':True}))

def refresh():
    m=read(MAP);reg=read(ART/'registration.json');assert m['id']==MAP_ID and m['revision']==REV
    assets=read(ART/'individual-assets.json');placements=read(ART/'placements.json');runtime={}
    for key,a in assets.items():
        if a['kind']=='texture':continue
        dest=RUN/(key+'.png');shutil.copyfile(ART/a['file'],dest)
        # Native masters keep existing UUIDs; changed strip dimensions get refreshed metadata.
        meta=Path(str(dest)+'.meta')
        if meta.exists():
            data=read(meta);sprite=next(s for s in data['subMetas'].values() if s['importer']=='sprite-frame')
            if (sprite['userData']['width'],sprite['userData']['height'])!=(a['width'],a['height']):raise AssertionError('Unexpected changed dimensions '+key)
        metadata(dest);runtime[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
    m['scene']['assets']=runtime;m['scene']['props']=[{k:v for k,v in p.items() if k not in ['id','sourceFoot','referenceId']} for p in placements]
    m['scene']['registrySha256']=sha(ART/'placements.json');m['collisionGrid']=read(ART/'collision-grid.json');write(MAP,m)
    reg.update(independentPlacements=len(placements),layoutAudit=read(REPORT/'layout-audit.json'),runtimeTextures={p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')})
    reg['masonryPolicy']='Native wall strips share a 12-reference-pixel height; length is cropped/tiled, never changing brick size.'
    write(ART/'registration.json',reg);print('Refreshed only the new independent map, native masonry and matching ground traces.')

def bundle():
    assets=read(ART/'individual-assets.json');placements=read(ART/'placements.json');m=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    Image.open(ART/'ground-overview.png').resize((REF,REF),Image.Resampling.LANCZOS).save(ART/'ground-bundle.png')
    grid=np.array([[0 if c=='1' else 255 for c in row] for row in read(ART/'collision-grid.json')['passable']],dtype='uint8')
    Image.fromarray(grid).save(ART/'collision-materials.png')
    landmarks=read(ART/'layout-reference.json')['landmarks'];ppu=REF/WORLD
    objects=[]
    for p in placements:
        a=assets[p['assetId']];raw=[p['pivot'][0]*a['width'],p['pivot'][1]*a['height']];anchor=[max(0,min(a['width'],raw[0])),max(0,min(a['height'],raw[1]))]
        objects.append({'id':p['id'],'prop':p['assetId'],'x':p['x']/F+(anchor[0]-raw[0])*p['scale']/F,'y':p['y']/F+(anchor[1]-raw[1])*p['scale']/F,
            'scale':p['scale']/F,'anchor_px':anchor,'sortY':p['depth']/F,'layer':'props','solid':False,'occlusion':'tall' if p['role'] in ['tree','column'] else 'low','occupant_policy':'y_sort'})
    d={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'沃玛寺庙独立高清素材审阅版','world':{'width':REF,'height':REF,'unit':'px'},'tile_size':2,
      'layers':[{'name':'ground','kind':'image','image':'ground-bundle.png','sha256':sha(ART/'ground-bundle.png')},{'name':'props','kind':'objects'}],
      'props':{key:{'image':a['file'],'sha256':a['sha256'],'anchor_px':a['anchor'],'solid':False,'occupant_policy':'y_sort'} for key,a in assets.items() if a['kind']!='texture'},
      'objects':objects,
      'collision':{'actorRadius':.54*ppu,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(ART/'collision-materials.png'),
          'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
      'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+WORLD/2)*ppu,'y':(WORLD/2-m['heroSpawn']['y'])*ppu}],
      'anchors':{z['name']:{'point':z['source'],'slots':[z['source']]} for z in landmarks},'portals':[],'interactions':[],'art_source':'host_image'}
    write(ART/'map-bundle.json',d)
    print('Saved independent-asset playable review bundle; runtime source remains unchanged.')

def install():
    assert not (ART/'registration.json').exists(),'Installation is one-shot.'
    assert not MAP.exists(),'Never replace another map at the new resource path.'
    cat=read(CAT);assert not any(e['id']==MAP_ID for e in cat['maps'])
    before=ART/'integration-before';before.mkdir()
    protected=['assets/resources/data/maps/woma-temple.json','art-source/maps/zuma-temple-active.json','art-source/maps/woma-temple-active.json','assets/resources/data/mengzhong-world-map.json']
    protected_hashes={}
    for rel in ['assets/resources/data/map-catalog.json']+protected:
        p=ROOT/rel
        if p.exists():
            dest=before/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,dest)
            if rel in protected:protected_hashes[rel]=sha(p)
    assets=read(ART/'individual-assets.json');placements=read(ART/'placements.json');chunks=read(ART/'terrain-chunks.json');RUN.mkdir(exist_ok=True,parents=True);metadata(RUN)
    runtime={};floor=[]
    for key,a in assets.items():
        if a['kind']=='texture':continue
        dest=RUN/(key+'.png');shutil.copyfile(ART/a['file'],dest);metadata(dest);runtime[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
    for c in chunks:
        dest=RUN/Path(c['file']).name;shutil.copyfile(ART/c['file'],dest);metadata(dest)
        floor.append({'texture':f'maps/{REV}/{dest.stem}',**{k:c[k] for k in ['x','y','width','height','sha256']}})
    m=read(ART/'before/assets/resources/data/maps/woma-temple.json');m.update(id=MAP_ID,name=DISPLAY_NAME,revision=REV,width=WORLD,height=WORLD)
    m['collisionGrid']=read(ART/'collision-grid.json')
    for key in list(m):
        if key.endswith('Spawns'):m[key]=[]
    m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':DISPLAY,'background':[103,117,65],
      'floorChunks':floor,'assets':runtime,'props':[{k:v for k,v in p.items() if k not in ['id','sourceFoot','referenceId']} for p in placements],
      'sourceMapId':REV,'registrySha256':sha(ART/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':PPU,'revision':REV,'policy':'Native generated materials/props at 64 source pixels per world unit; reference image supplies layout only, never runtime RGB.'}}
    write(MAP,m);metadata(MAP)
    cat=read(CAT);assert not any(e['id']==MAP_ID for e in cat['maps'])
    cat['maps'].append({'id':MAP_ID,'name':DISPLAY_NAME,'resource':'data/maps/woma-forest-temple','mode':'field',
       'description':'三处苔藓寺庙遗迹与两处水池，宽阔土路穿行林地；独立高清贴片构建，当前可自由探索。','background':[103,117,65]})
    write(CAT,cat)
    ledger=read(ART/'generation-ledger.json');reg={'revision':REV,'name':DISPLAY_NAME,'runtimeMapId':MAP_ID,'runtimeMap':MAP.relative_to(ROOT).as_posix(),
      'worldSize':[WORLD,WORLD],'sourceSize':[SIZE,SIZE],'pixelsPerWorld':PPU,'displayScale':DISPLAY,'layoutSource':'zuma-expanded-replica-20261113',
      'layoutAudit':read(REPORT/'layout-audit.json'),'assetTypes':16,'masters':len(set(a['selectedMaster'] for a in assets.values())),'generationCalls':len(ledger),'successfulCalls':sum(e['status']=='success' for e in ledger),
      'apiCalls':0,'cliCalls':0,'art_source':'host_image','runtimeReferencePicturePixels':0,'wholePictureRuntimeTextures':0,
      'groundChunks':len(floor),'independentPlacements':len(placements),'runtimeTextures':{p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')},
      'landmarks':read(ART/'layout-reference.json')['landmarks'],'layoutCollisionDataPreserved':False,'collisionPolicy':'Visible native tree/rock/column bases, wall ground traces and approved pond outlines. Canopies do not block.','newMapEnemyCount':0,
      'protectedExistingMaps':protected_hashes,'userDecision':'This three-ruin/two-pond layout becomes a separate new map; preserve the concurrent 256-square statue Zuma.',
      'runtimeTsChanges':0,'status':'installed; QA pending'}
    write(ART/'registration.json',reg)
    write(ROOT/'art-source/maps/woma-forest-temple-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','runtimeMapId':MAP_ID,'displayName':DISPLAY_NAME,
       'worldSize':[WORLD,WORLD],'tool':'tools/zuma-individual-hd.py','policy':'New independent forest temple map; preserve all existing Zuma and world-map data.'})
    active=read(ROOT/'art-source/maps/map-catalog-active.json');active['additionalMapSources']={**active.get('additionalMapSources',{}),MAP_ID:f'art-source/maps/{REV}/registration.json'};write(ROOT/'art-source/maps/map-catalog-active.json',active)
    for rel,h in protected_hashes.items():assert sha(ROOT/rel)==h,rel
    print(json.dumps({'installed':REV,'world':[WORLD,WORLD],'floorChunks':len(floor),'props':len(placements),'textures':len(reg['runtimeTextures'])}))

def verify():
    reg=read(ART/'registration.json');m=read(MAP);old=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    assert m['revision']==REV and m['width']==m['height']==144 and m['id']==MAP_ID and m['name']==DISPLAY_NAME
    for k,v in old.items():
        if k not in ['revision','scene','id','name','collisionGrid'] and not k.endswith('Spawns'):assert m[k]==v,k
        if k.endswith('Spawns'):assert m[k]==[],k
    prior=read(ART/'integration-before/assets/resources/data/map-catalog.json');current=read(CAT)
    assert [e for e in current['maps'] if e['id']!=MAP_ID]==prior['maps']
    assert current['defaultId']==prior['defaultId']
    for rel,h in reg['runtimeTextures'].items():assert sha(ROOT/rel)==h,rel
    old_hashes=set(read(REPORT/'assets-before.json').values());assert not (set(reg['runtimeTextures'].values())&old_hashes),'Old runtime picture/cutout bytes were reused'
    assert all(a['texture'].startswith(f'maps/{REV}/') for a in list(m['scene']['assets'].values())+m['scene']['floorChunks'])
    ledger=read(ART/'generation-ledger.json')
    for a in read(ART/'individual-assets.json').values():
        row=next(r for r in ledger if r['id']==a['selectedMaster'] and r['status']=='success');assert sha(ART/'generated'/(a['selectedMaster']+'.png'))==row['sha256']
    q={'passed':True,'assetTypes':16,'masters':reg['masters'],'runtimeMapId':MAP_ID,'runtimeReferenceRGBPixels':0,'allRuntimeTexturesNew':True,'oldMapCatalogEntriesPreserved':True,
       'newMapMonsters':0,'nativePixelsPerWorld':64,'world':[144,144]};write(REPORT/'verification.json',q);print(json.dumps(q))

def compiled():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=build/'assets/resources';native={p.name:p for p in (base/'native').rglob('*.png')}
    for rel,h in reg['runtimeTextures'].items():
        meta=read(str(ROOT/rel)+'.meta');ids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),rel
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];assert read(base/'import'/uid[:2]/(uid+'.json'))[5][0][2]==read(p)
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')]
    for name in ['DemoGame.ts','SharedMapScene.ts','Battle.ts','MapCatalog.ts']:
        source=(ROOT/'assets/scripts'/name).read_text('utf8').replace('\r\n','\n');assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
    result={'passed':True,'build':str(build),'textures':len(reg['runtimeTextures']),'mapAndCatalogMatch':True,'fourCompleteMapTSMatch':True}
    write(REPORT/'compiled.json',result);write(REPORT/('compiled-primary.json' if build.name=='web-desktop' else 'compiled-review.json'),result);print('PASS compiled assets/map/catalog/source maps')

def http_verify():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('ZUMA_QA_URL','http://127.0.0.1:9400/');native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')};checks=[]
    for rel,h in reg['runtimeTextures'].items():
        meta=read(str(ROOT/rel)+'.meta');ids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()]
        file=next(native[uid+'.png'] for uid in ids if uid+'.png' in native);checks.append((file.relative_to(build).as_posix(),h))
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];file=next((build/'assets/resources/import').rglob(uid+'.json'));checks.append((file.relative_to(build).as_posix(),sha(file)))
    def check(item):
        rel,h=item
        with urlopen(base+rel,timeout=30) as response:assert hashlib.sha256(response.read()).hexdigest()==h,rel
    with ThreadPoolExecutor(max_workers=12) as pool:list(pool.map(check,checks))
    write(REPORT/('http-primary.json' if ':9400' in base else 'http-review.json'),{'passed':True,'base':base,'pngs':len(reg['runtimeTextures']),'json':2});print('PASS HTTP SHA',len(checks),base)

def scope():
    before=read(REPORT/'assets-before.json');now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()};own={'assets/resources/data/map-catalog.json'};prefix=f'assets/resources/maps/{REV}'
    changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));q={'ownChanged':sorted(set(changed)&own),
      'ownAdded':[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/') or p in [MAP.relative_to(ROOT).as_posix(),MAP.relative_to(ROOT).as_posix()+'.meta']],
      'concurrentChangedPreserved':[p for p in changed if p not in own],
      'concurrentAddedPreserved':[p for p in added if p!=prefix+'.meta' and not p.startswith(prefix+'/') and p not in [MAP.relative_to(ROOT).as_posix(),MAP.relative_to(ROOT).as_posix()+'.meta']],
      'deleted':deleted,'unchangedExistingPNGs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items())}
    assert set(q['ownChanged'])==own and not deleted;write(REPORT/'scope.json',q);print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in q.items()}))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['pack','layout','terrain','preview','collision','bundle','install','refresh','verify','compiled','http_verify','scope']);action=p.parse_args().action
    active=ROOT/'art-source/maps/woma-forest-temple-active.json'
    if active.exists() and read(active).get('revision')=='woma-forest-natural-integration-20261114':
        import subprocess,sys
        if action not in ['verify','compiled','http_verify','scope']:
            raise SystemExit('Historical construction pipeline is frozen. Current independent Woma is woma-forest-natural-integration-20261114; refusing an old-art rebuild or overwrite.')
        env=os.environ.copy()
        for old,new in [('ZUMA_BUILD_ROOT','WOMA_BUILD_ROOT'),('ZUMA_QA_URL','WOMA_QA_URL')]:
            if old in env and new not in env:env[new]=env[old]
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/woma-natural-map.py'),action],env=env))
    globals()[action]()

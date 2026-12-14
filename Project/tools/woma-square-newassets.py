# Preserve the accepted natural square layout and its broad travel lanes.
if __name__=='__main__':
 from pathlib import Path as _NaturalP
 import json as _NaturalJ,sys as _NaturalS,subprocess as _NaturalSub
 _naturalRoot=_NaturalP(__file__).resolve().parents[1]
 _naturalActive=_naturalRoot/'art-source/maps/zuma-temple-active.json'
 _naturalMeta=_NaturalJ.loads(_naturalActive.read_text('utf8')) if _naturalActive.exists() else {}
 if _naturalMeta.get('layoutRevision',_naturalMeta.get('revision'))=='zuma-natural-design-installed-20261115':
  _naturalCmd=_NaturalS.argv[1] if len(_NaturalS.argv)>1 else 'verify'
  if _naturalCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_NaturalSub.call([_NaturalS.executable,'-X','utf8',str(_naturalRoot/'tools/zuma-natural-design-install.py'),_naturalCmd]))
  raise SystemExit('Natural square layout owns the scene; obsolete mutation refused.')

# Preserve the selected square lava-rhythm design now installed with native tiles.
if __name__=='__main__':
 from pathlib import Path as _SquareP
 import json as _SquareJ,sys as _SquareS,subprocess as _SquareSub
 _squareRoot=_SquareP(__file__).resolve().parents[1]
 _squareActive=_squareRoot/'art-source/maps/zuma-temple-active.json'
 if _squareActive.exists() and _SquareJ.loads(_squareActive.read_text('utf8')).get('revision')=='zuma-square-design-installed-20261115':
  _squareCmd=_SquareS.argv[1] if len(_SquareS.argv)>1 else 'verify'
  if _squareCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_SquareSub.call([_SquareS.executable,'-X','utf8',str(_squareRoot/'tools/zuma-square-design-install.py'),_squareCmd]))
  raise SystemExit('Selected square design owns this scene; obsolete mutation refused.')

# Preserve the native-size tiled reconstruction; historical writers cannot restore oversized art.
if __name__=='__main__':
 from pathlib import Path as _ScalePath
 import json as _ScaleJson,sys as _ScaleSys,subprocess as _ScaleSub
 _scaleRoot=_ScalePath(__file__).resolve().parents[1]
 _scaleActive=_scaleRoot/'art-source/maps/woma-temple-active.json'
 if _scaleActive.exists() and _ScaleJson.loads(_scaleActive.read_text('utf8')).get('revision')=='zuma-native-tile-scale-20261114':
  _scaleCmd=_ScaleSys.argv[1] if len(_ScaleSys.argv)>1 else 'verify'
  if _scaleCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_ScaleSub.call([_ScaleSys.executable,'-X','utf8',str(_scaleRoot/'tools/zuma-native-tile-scale.py'),_scaleCmd]))
  raise SystemExit('Native-size map owns the scene. Historical map mutation refused; use tools/zuma-native-tile-scale.py verify.')

"""Build a real layered Woma map from newly generated independent atlases.

The approved image supplies placement/footprint DATA only. No original game
sprite or flattened reference-map artwork is installed into the new map.
"""
from pathlib import Path
from functools import lru_cache
from collections import Counter
import argparse,copy,hashlib,json,math,shutil,uuid
import numpy as np
from scipy import ndimage
from PIL import Image,ImageDraw,ImageFilter

ROOT=Path(__file__).resolve().parents[1]
REV='woma-square-newassets-20261112'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
RUN=ROOT/'assets/resources/maps'/REV
MAP=ROOT/'assets/resources/data/maps/woma-temple.json'
CAT=ROOT/'assets/resources/data/map-catalog.json'
ACTIVE=ROOT/'art-source/maps/woma-temple-active.json'
SIZE=6144;WORLD=96;PPU=64;CW=.25;N=384;RADIUS=.65
GROUND_ROLES={'native-clay-clearings','native-twilight-forest-floor','native-damp-lakeshore','native-ground-moss'}
SHEETS={
 'architecture':(['wall-up','wall-down','pillar-short','pillar-tall','brazier','candles','dais','fallen-slab','masonry-chips'],[0,450,900,1300],[0,403,850,1209]),
 'trees':(['dead-1','dead-2','dead-3','dead-4','pine-1','pine-2','stump','log','roots'],[0,448,868,1278],[0,446,912,1230]),
 'nature':(['rock-1','rock-2','rock-3','rock-4','shrub-purple-1','shrub-purple-2','leaf-clump','fern','reeds-teal','reeds-dry','fungi-1','fungi-2','pebbles','stone-chips','moss','flowers'],[0,332,664,996,1328],[0,296,592,888,1184]),
}
def read(p):return json.loads(Path(p).read_text('utf8'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def px(p):return tuple(round(v*PPU) for v in p)
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def baseline():
    assert not (REPORT/'Project-before-assets.json').exists(),'First-run baseline is immutable.'
    for label,root in [('Project',ROOT),('Demo',ROOT.parent/'Demo')]:
        write(REPORT/(label+'-before-assets.json'),inventory(root))
    print(json.dumps({'baseline':'frozen','Project':len(read(REPORT/'Project-before-assets.json')),'Demo':len(read(REPORT/'Demo-before-assets.json'))}))
def metadata(p):
    p=Path(p);dest=Path(str(p)+'.meta')
    if dest.exists():return
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/ground.png.meta');d=json.loads(json.dumps(d).replace(d['uuid'],uid))
        with Image.open(p) as im:w,h=im.size
        for sub in d['subMetas'].values():
            sub['displayName']=p.stem
            if sub['importer']=='sprite-frame':
                u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=64)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],
                  'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    else:
        directory=p.is_dir();d={'ver':'1.2.0' if directory else '2.0.1','importer':'directory' if directory else 'json','imported':True,'uuid':uid,'files':[] if directory else ['.json'],'subMetas':{},'userData':{}}
    write(dest,d)
    if p.parent!=ROOT/'assets' and p.parent.is_relative_to(ROOT/'assets'):metadata(p.parent)

def pack():
    target=ART/'individual';target.mkdir(exist_ok=True);entries={};audit=[]
    for group,(names,xs,ys) in SHEETS.items():
        sheet=Image.open(ART/'generated'/(group+'.png')).convert('RGBA')
        assert sheet.size==(xs[-1],ys[-1]),group
        assert sheet.getchannel('A').getextrema()[0]==0,'Atlas must have genuine alpha: '+group
        cols=len(xs)-1
        for i,key in enumerate(names):
            cell=(xs[i%cols],ys[i//cols],xs[i%cols+1],ys[i//cols+1]);im=sheet.crop(cell)
            a=np.asarray(im.getchannel('A')).copy();a[a<=8]=0;im.putalpha(Image.fromarray(a))
            bounds=im.getchannel('A').getbbox();assert bounds,(group,key)
            im=im.crop(bounds);path=target/(key+'.png');im.save(path,compress_level=7)
            entries[key]={'file':path.relative_to(ART).as_posix(),'width':im.width,'height':im.height,'sha256':sha(path),'artSource':'host_image','atlas':group,'cell':list(cell),'alphaCrop':list(bounds)}
            audit.append({'key':key,'size':list(im.size),'alpha':list(im.getchannel('A').getextrema())})
    terrain=Image.open(ART/'generated/terrain.png').convert('RGB');cuts=[0,627,1254]
    for i,key in enumerate(['earth','dust','water','slate']):
        cell=(cuts[i%2]+8,cuts[i//2]+8,cuts[i%2+1]-8,cuts[i//2+1]-8)
        im=terrain.crop(cell);path=target/(key+'.png');im.save(path)
        entries[key]={'file':path.relative_to(ART).as_posix(),'width':im.width,'height':im.height,'sha256':sha(path),'artSource':'host_image','atlas':'terrain','cell':list(cell)}
    write(ART/'individual-assets.json',entries);write(REPORT/'atlas-extraction.json',{'passed':True,'props':len(audit),'materials':4,'assets':audit})
    # A review contact sheet is a QA preview, not an input game asset.
    sheet=Image.new('RGB',(1200,math.ceil(len(entries)/8)*160),(62,60,66));d=ImageDraw.Draw(sheet)
    for i,(key,a) in enumerate(entries.items()):
        im=Image.open(ART/a['file']).convert('RGBA');im.thumbnail((140,130));x=i%8*150;y=i//8*160
        sheet.paste(im,(x+(150-im.width)//2,y),im);d.text((x+4,y+136),key,fill='white')
    sheet.save(REPORT/'new-assets-contact.jpg',quality=94)
    print(json.dumps({'new_independent_props':len(audit),'new_materials':4}))

def soften(poly):
    for _ in range(3):poly=[p for a,b in zip(poly,poly[1:]+poly[:1]) for p in [(a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25),(a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75)]]
    return poly
def render_ground():
    entries=read(ART/'individual-assets.json')
    def texture(key,target_mean=None,scale=1):
        im=Image.open(ART/entries[key]['file']).convert('RGB')
        if scale!=1:im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS)
        if target_mean is not None:
            a=np.asarray(im,dtype=float);a+=np.array(target_mean)-a.mean(axis=(0,1));im=Image.fromarray(np.clip(np.rint(a),0,255).astype('uint8'))
        return im.convert('RGBA')
    def tiled(im):
        w,h=im.size;tile=Image.new('RGBA',(w*2,h*2));tile.paste(im,(0,0));tile.paste(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(w,0));tile.paste(im.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(0,h));tile.paste(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT).transpose(Image.Transpose.FLIP_TOP_BOTTOM),(w,h))
        return Image.fromarray(np.tile(np.asarray(tile),(math.ceil(SIZE/(h*2)),math.ceil(SIZE/(w*2)),1))[:SIZE,:SIZE].copy())
    ground=tiled(texture('earth',(67,64,70)))
    zones=[[(8,77),(17,70),(29,73),(35,79),(28,88),(15,91),(8,86)],
      [(18,34),(28,34),(37,38),(43,47),(39,57),(28,64),(22,58),(25,48)],
      [(43,33),(56,33),(66,38),(69,48),(64,60),(51,64),(43,59),(39,49)],
      [(53,79),(63,81),(70,87),(64,92),(50,91),(42,86)],[(75,27),(86,27),(87,35),(79,39),(72,34)]]
    mask=Image.new('L',(SIZE,SIZE));d=ImageDraw.Draw(mask)
    for poly in zones:d.polygon([px(p) for p in soften(poly)],fill=190)
    mask=mask.filter(ImageFilter.GaussianBlur(70));dust=tiled(texture('dust',(82,73,74)));dust.putalpha(mask);ground.alpha_composite(dust);del dust,mask
    # 2026-11-13: user requested removal of the pale brick paving.
    # Keep the underlying normal earth/dust; water and all props stay unchanged.
    wet=np.asarray(Image.open(ART/'reference-water-semantic-mask.png').convert('L'))>128
    wet=ndimage.binary_fill_holes(wet);water=tiled(texture('water',(43,88,106)))
    mask=Image.fromarray((wet*255).astype('uint8'));water.putalpha(mask);ground.alpha_composite(water)
    distance=ndimage.distance_transform_edt(wet);edge=(wet&(distance<17)).astype('uint8')*220
    rim=tiled(texture('water',(81,155,159)));rim.putalpha(Image.fromarray(edge));ground.alpha_composite(rim)
    ground.save(ART/'assembled-ground.png',compress_level=6)
    return ground,wet

def replacement(r):
    key=r['asset'];name=r['name'];role=r['role']
    direct={'-3714426221944569073':'wall-up','-8727369633917162048':'wall-up','3897644451005450712':'wall-down','-2787751823296126788':'wall-down',
      '1801623157755694691':'pillar-short','3822148459063614802':'candles','-5177782893378358305':'candles','-2572663833328677424':'brazier','5924624731677575173':'fallen-slab'}
    if role=='inner-hall-stone-dais':return 'dais'
    if role in ['inner-hall-broken-dais','fallen-gate-capstone','fallen-gate-foundation']:return 'fallen-slab'
    if key in direct:return direct[key]
    if role=='wall-foot-rubble':return 'masonry-chips'
    if name.startswith('Dec_Tree_'):return 'dead-'+name.rsplit('_',1)[1]
    if name.startswith('tree_'):return 'pine-'+name.rsplit('_',1)[1]
    if name.startswith('mogu_'):return 'fungi-'+name.rsplit('_',1)[1]
    if name in ['kushu_1','kushu_2','shuzhuang']:return 'stump'
    if name in ['kushu_3','kushu_4','kushu_6']:return 'log'
    if name=='kushu_5':return 'roots'
    if name.startswith('grass_'):return ['leaf-clump','fern','reeds-teal','moss','reeds-dry','reeds-teal','fern','flowers'][int(name.rsplit('_',1)[1])-1]
    if name.startswith('Dec_Plant_'):return ['shrub-purple-1','shrub-purple-2','fungi-1','shrub-purple-2'][int(name.rsplit('_',1)[1])-1]
    if name.startswith('stone_'):return 'rock-'+str(1+int(hashlib.sha256(key.encode()).hexdigest()[:6],16)%4)
    if name.startswith('Dec_Stone_'):return 'pebbles' if name.endswith('_1') else 'stone-chips'
    raise AssertionError((key,name,role))

def body_structure():
    half=math.ceil((RADIUS+CW/2)/CW);yy,xx=np.mgrid[-half:half+1,-half:half+1]
    return np.maximum(0,np.abs(xx)*CW-CW/2)**2+np.maximum(0,np.abs(yy)*CW-CW/2)**2<RADIUS**2-1e-9

def install():
    assert (REPORT/'Project-before-assets.json').exists(),'Freeze baseline first'
    assert not (ART/'registration.json').exists(),'Installation is one-shot; use verify'
    for rel in ['assets/resources/data/maps/woma-temple.json','assets/resources/data/map-catalog.json','art-source/maps/woma-temple-active.json']:
        assert sha(ROOT/rel)==sha(REPORT/'before'/rel),'Concurrent change: '+rel
    entries=read(ART/'individual-assets.json');source=read(ART/'reference-composition.json')
    reference=[r for r in source['records'] if 'position_world' in r and r['role'] not in GROUND_ROLES]
    RUN.mkdir(parents=True,exist_ok=True);assets={};props=[];footprints=[];fore=Image.new('RGBA',(SIZE,SIZE))
    used=set(replacement(r) for r in reference)
    for key in sorted(used):
        a=entries[key];dest=RUN/(key+'.png');shutil.copyfile(ART/a['file'],dest);metadata(dest)
        assets[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
    @lru_cache(maxsize=1024)
    def scaled(key,w):
        im=Image.open(ART/entries[key]['file']).convert('RGBA');return im.convert('RGBa').resize((w,max(1,round(im.height*w/im.width))),Image.Resampling.LANCZOS).convert('RGBA')
    for r in reference:
        key=replacement(r);a=assets[key];w=r['pixel_rect'][2];im=scaled(key,w);h=im.height
        ax,ay=r['anchor'];x,y=r['position_world'];sx,sy=x*PPU,y*PPU
        left,top=round(sx-w*ax),round(sy-h*ay);fore.alpha_composite(im,(left,top))
        p={'assetId':key,'x':sx,'y':sy,'scale':w/a['width'],'pivot':[ax,ay],'rotation':0,'layer':'objects','depth':sy,'role':r['role']}
        props.append(p)
        rx=ry=0;cy=sy;kind='ellipse'
        if key.startswith('rock-'):rx=w/PPU*.33;ry=max(.22,h/PPU*.18);cy=sy-h*.10
        elif key.startswith(('dead-','pine-')):rx=max(.2,w/PPU*.12);ry=max(.18,w/PPU*.10)
        elif key.startswith('pillar'):rx=w/PPU*.28;ry=max(.22,w/PPU*.21)
        elif key=='brazier':rx=w/PPU*.20;ry=max(.18,w/PPU*.17)
        elif key in ['stump','log','roots']:rx=w/PPU*.25;ry=max(.14,h/PPU*.15);cy=sy-h*.06
        elif key in ['dais','fallen-slab']:rx=w/PPU*.34;ry=max(.22,h/PPU*.23);cy=sy-h*.12
        elif key.startswith('wall-'):rx=w/PPU*.42;ry=.27;cy=sy-h*.14;kind=key;p['depth']=cy
        if rx:footprints.append({'assetId':key,'role':r['role'],'sourcePixelFoot':[sx,cy],'radiusX':rx,'radiusY':ry,'kind':kind,'world':{'x':sx/PPU-48,'y':48-cy/PPU}})
    fore=Image.new('RGBA',(SIZE,SIZE))
    for p in sorted(props,key=lambda p:p['depth']):
        w=round(assets[p['assetId']]['width']*p['scale']);im=scaled(p['assetId'],w)
        fore.alpha_composite(im,(round(p['x']-im.width*p['pivot'][0]),round(p['y']-im.height*p['pivot'][1])))
    ground,water=render_ground();blocked=Image.fromarray((water*255).astype('uint8'));d=ImageDraw.Draw(blocked)
    border=round(1.75*PPU);d.rectangle((0,0,SIZE,border),fill=255);d.rectangle((0,SIZE-border,SIZE,SIZE),fill=255);d.rectangle((0,0,border,SIZE),fill=255);d.rectangle((SIZE-border,0,SIZE,SIZE),fill=255)
    for f in footprints:
        x,y=f['sourcePixelFoot'];rx,ry=f['radiusX']*PPU,f['radiusY']*PPU
        if f['kind'].startswith('wall-'):
            sign=-1 if f['kind']=='wall-up' else 1
            d.line((round(x-rx),round(y-sign*rx*.5),round(x+rx),round(y+sign*rx*.5)),fill=255,width=round(ry*2))
        else:d.ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
    raw=~(np.asarray(blocked)>0).reshape(N,16,N,16).any(axis=(1,3))
    safe=ndimage.binary_erosion(raw,structure=body_structure(),border_value=0)
    labels,total=ndimage.label(safe);areas=np.bincount(labels.ravel());areas[0]=0;main=int(areas.argmax());ys,xs=np.where(labels==main)
    assert len(xs)>70000,'Unexpectedly obstructed square map'
    # Remove point-sized decorative gaps no .65-radius player can enter. Keep
    # every reachable body position exactly; do not close any real passage.
    reachable=labels==main;clean=raw&ndimage.binary_dilation(reachable,structure=body_structure())
    cleaned_safe=ndimage.binary_erosion(clean,structure=body_structure(),border_value=0)
    assert np.array_equal(cleaned_safe,reachable),'Collision cleanup changed a reachable player cell'
    cleanup={'method':'retain only raw floor covered by radius-.65 reachable body space; morphological opening of the collision grid',
      'previousBodyComponents':int(total),'filledUnenterablePointCells':int((raw&~clean).sum()),
      'reachableBodyCellsBefore':len(xs),'reachableBodyCellsAfter':int(cleaned_safe.sum()),
      'reachableBodySetPixelIdentical':True,'artAndPlacementsChanged':False}
    raw=clean;safe=cleaned_safe;total=1
    def nearest(x,y):
        delta=(xs*CW+CW/2-x)**2+(ys*CW+CW/2-y)**2;j=int(delta.argmin())
        return {'x':float((xs[j]+.5)*CW-48),'y':float(48-(ys[j]+.5)*CW)},float(math.sqrt(delta[j]))
    requests=[('centre',48,48),('inner-court',70,18),('western-court',25,83),('northwest-upper-shore',24,14),
      ('northwest-lower-shore',24,36),('west-clearing',15,55),('north-pass',35,15),('temple-approach',58,30),
      ('southwest-opening',37,65),('southern-opening',57,74),('east-north-opening',87,33),('east-south-opening',87,61),
      ('east-waterside',89,55),('southeast-lower-shore',76,86),('south-clearing',43,87),('northeast-clearing',86,17)]
    landmarks=[]
    for name,x,y in requests:
        world,delta=nearest(x,y);landmarks.append({'name':name,'requested':[x,y],'world':world,'displacement':delta});assert delta<3,(name,delta)
    old=read(REPORT/'before/assets/resources/data/maps/woma-temple.json');m=copy.deepcopy(old)
    chunks=[]
    for y in range(0,SIZE,1024):
        for x in range(0,SIZE,1024):
            p=RUN/f'ground-{x//1024}-{y//1024}.png';ground.crop((x,y,x+1024,y+1024)).save(p,compress_level=7);metadata(p)
            chunks.append({'texture':f'maps/{REV}/{p.stem}','x':x,'y':y,'width':1024,'height':1024,'sha256':sha(p)})
    spawn,_=nearest(25,82);m.update(revision=REV,width=96,height=96,heroSpawn=spawn,obstacles=[],seed=261112731)
    roster_requests={'womaLeaderSpawns':(71,17),'womaWarriorSpawns':(48,46),'steelFangSpiderSpawns':(24,39),'flowerKissSpiderSpawns':(73,62)}
    roster={}
    for key,point in roster_requests.items():
        assert len(old[key])==1;world,delta=nearest(*point);assert delta<2,(key,delta);m[key]=[world];roster[key]={'before':old[key],'after':m[key]}
    assert m['safeZone'] is False
    m['collisionGrid']={'columns':N,'rows':N,'cellWidth':CW,'cellHeight':CW,'originX':-48,'originY':48,'passable':[''.join('1' if v else '0' for v in row) for row in raw]}
    m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':(1280/26)/PPU,'background':[67,64,70],
      'floorChunks':chunks,'assets':assets,'props':props,'sourceMapId':REV,'registrySha256':sha(ART/'reference-composition.json'),
      'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'revision':REV,'policy':'New independent sprites; same common actor density; source-image pixels are not runtime world units.'}}
    write(MAP,m);catalog=read(CAT)
    for e in catalog['maps']:
        if e['id']=='womaTemple':e.update(description='方形遗迹中的两处石砖庭院与三片水池，空地开阔；沃玛战士、两种蜘蛛与沃玛教主驻守。',background=[67,64,70])
    write(CAT,catalog)
    reg={'revision':REV,'runtimeMap':MAP.relative_to(ROOT).as_posix(),'worldSize':[96,96],'pixelsPerWorld':64,
      'artSource':'host_image','wholeMapGeneration':False,'newAtlases':4,'newIndependentPropAssets':len(assets),'groundChunks':36,'props':len(props),
      'referencePlacements':len(reference),'placementPositionsPreserved':True,'heroSpawn':spawn,'rosterPlacements':roster,
      'landmarks':landmarks,'footprints':footprints,'safeRadius':RADIUS,'bodyReachableCells':len(xs),'bodyComponents':int(total),
      'collisionCleanup':cleanup,
      'waterPixels':int(water.sum()),'pavedConnections':[],'bottomClosed':True,'centralHole':False,'archesVisible':False,
      'colliderPolicy':'Water, complete boundary, rock feet, tree trunks, masonry bases; low plants and canopy do not block.',
      'runtimeTextures':{p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')},
      'generatedSourceReceipt':'generated-sources.json','imageGenerationCalls':4,'separatePaidApiCalls':0,'runtimeTsChanges':0,
      'stageStatus':'implemented-needs-runtime-verification'}
    write(ART/'registration.json',reg)
    active=read(REPORT/'before/art-source/maps/woma-temple-active.json');active.update(previousSource=active['source'],parentRevision=active['revision'],previousSourceRevision=active.get('sourceRevision',active['revision']),sourceRevision=REV,revision=REV,source=f'art-source/maps/{REV}/registration.json',layoutRevision=REV,placementSource=f'art-source/maps/{REV}/registration.json',tool='tools/woma-square-newassets.py',mode='field',archesVisible=False)
    write(ACTIVE,active)
    image=Image.alpha_composite(ground,fore);image.resize((1800,1800),Image.Resampling.LANCZOS).convert('RGB').save(REPORT/'map-overview.jpg',quality=94)
    debug=image.resize((1536,1536)).convert('RGBA');tint=Image.new('RGBA',debug.size,(230,40,40,0));tint.putalpha(blocked.resize(debug.size).point(lambda a:round(a*.35)));debug.alpha_composite(tint);debug.convert('RGB').save(REPORT/'navigation-overlay.jpg',quality=92)
    Image.fromarray((safe*255).astype('uint8')).save(REPORT/'body-safe-grid.png')
    for name,rect in [('inner-court',(57,5,84,28)),('western-court',(7,69,39,92)),('open-centre',(31,33,67,69))]:
        crop=image.crop(px(rect[:2])+px(rect[2:]));crop.thumbnail((1500,1500));crop.convert('RGB').save(REPORT/(name+'.jpg'),quality=93)
    print(json.dumps({'installed':REV,'props':len(props),'newPropAssets':len(assets),'floorChunks':36,'bodyReachableCells':len(xs),'landmarks':len(landmarks),'world':[96,96]}))

def verify():
    reg=read(ART/'registration.json');m=read(MAP);old=read(REPORT/'before/assets/resources/data/maps/woma-temple.json');cat=read(CAT);before=read(REPORT/'before/assets/resources/data/map-catalog.json')
    assert m['revision']==read(ACTIVE)['revision']==REV
    assert m['width']==m['height']==96 and len(m['scene']['props'])==reg['props'] and len(m['scene']['floorChunks'])==36
    assert m['safeZone'] is False and {k:len(v) for k,v in m.items() if k.endswith('Spawns')}=={k:len(v) for k,v in old.items() if k.endswith('Spawns')}
    assert cat['defaultId']==before['defaultId'] and [e for e in cat['maps'] if e['id']!='womaTemple']==[e for e in before['maps'] if e['id']!='womaTemple']
    for p,h in reg['runtimeTextures'].items():assert sha(ROOT/p)==h,p
    previous_hashes=set(read(REPORT/'Project-before-assets.json').values())
    assert not (set(reg['runtimeTextures'].values())&previous_hashes),'An old runtime PNG was reused'
    entries=read(ART/'individual-assets.json')
    for key,asset in m['scene']['assets'].items():
        assert sha(ROOT/'assets/resources'/(asset['texture']+'.png'))==entries[key]['sha256']==sha(ART/entries[key]['file'])
    for a in read(ART/'generated-sources.json').values():assert sha(a['source'])==a['sha256']==sha(a['archive'])
    ids={}
    for p in (ROOT/'assets').rglob('*.meta'):
        u=read(p)['uuid'];assert u not in ids,(p,ids.get(u));ids[u]=str(p)
    q={'passed':True,'world':[96,96],'newIndependentProps':reg['newIndependentPropAssets'],'newGroundChunks':36,'independentPlacements':reg['props'],
      'sourceAtlasesAllNew':4,'oldRuntimePngsReused':0,'wholeMapGenerated':False,'monsterCountsPreserved':True,'otherMapsAndDefaultPreserved':True,'uniqueUUIDs':len(ids)}
    write(REPORT/'verification.json',q);print(json.dumps(q))

def scope():
    result={}
    allowed={'assets/resources/data/maps/woma-temple.json','assets/resources/data/map-catalog.json'}
    for label,root in [('Project',ROOT),('Demo',ROOT.parent/'Demo')]:
        old=read(REPORT/(label+'-before-assets.json'));now=inventory(root)
        changed=[p for p,h in old.items() if p in now and now[p]!=h];added=sorted(set(now)-set(old));deleted=sorted(set(old)-set(now))
        own_changed=[p for p in changed if label=='Project' and p in allowed]
        prefix=f'assets/resources/maps/{REV}'
        own_added=[p for p in added if label=='Project' and (p.startswith(prefix+'/') or p==prefix+'.meta')]
        concurrent=[p for p in changed if p not in own_changed]
        result[label]={'baseline':len(old),'unchanged':sum(now.get(p)==h for p,h in old.items()),'changed':changed,'added':added,'deleted':deleted,
          'ownChanged':own_changed,'ownAdded':own_added,'concurrentChanged':concurrent,'concurrentAdded':[p for p in added if p not in own_added]}
    assert set(result['Project']['ownChanged'])==allowed
    assert not result['Project']['deleted'] and not result['Demo']['deleted']
    # Other chats may be working on UI/equipment concurrently. Preserve their
    # files and report those differences instead of restoring an old baseline.
    write(REPORT/'scope.json',result)
    print(json.dumps({k:{f:len(v) if isinstance(v,list) else v for f,v in d.items()} for k,d in result.items()}))

def compiled():
    reg=read(ART/'registration.json');base=ROOT/'build/web-desktop/assets/resources';native={p.name:p for p in (base/'native').rglob('*.png')}
    for rel,h in reg['runtimeTextures'].items():
        meta=read(str(ROOT/rel)+'.meta');uids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in uids),rel
    def contains(o,w):return o==w or (any(contains(v,w) for v in (o.values() if isinstance(o,dict) else o)) if isinstance(o,(dict,list)) else False)
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];f=next((base/'import').rglob(uid+'.json'));assert contains(read(f),read(p)),p
    maps=[read(p) for p in (ROOT/'build/web-desktop/assets').rglob('*.js.map')]
    for name in ['SharedMapScene.ts','DemoGame.ts','Battle.ts','MapCatalog.ts']:
        content=(ROOT/'assets/scripts'/name).read_text('utf8');assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==content for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
    q={'passed':True,'compiledNewPngs':len(reg['runtimeTextures']),'mapJsonAssetIdentical':True,'catalogIdentical':True,'runtimeSourceMaps':['SharedMapScene.ts','DemoGame.ts','Battle.ts','MapCatalog.ts']};write(REPORT/'compiled.json',q);print(json.dumps(q))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['baseline','pack','install','verify','scope','compiled']);a=p.parse_args()
    if read(ACTIVE).get('revision')=='zuma-open-sanctuary-installed-20261113':
        if a.action not in ['verify','compiled','scope']:raise SystemExit('Current open-sanctuary map supersedes this scene; obsolete map writes refused.')
        import subprocess,sys
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/zuma-open-sanctuary.py'),a.action]))
    if read(ACTIVE).get('revision')=='zuma-expanded-replica-20261113':
        if a.action not in ['verify','compiled','scope']:raise SystemExit('The user replaced this scene with zuma-expanded-replica-20261113; old installation cannot overwrite it.')
        import subprocess,sys
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/zuma-expanded-replica.py'),a.action]))
    globals()[a.action]()

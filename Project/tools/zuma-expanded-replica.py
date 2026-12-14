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

"""Install the user-selected painted layout as a static, depth-layered map.

The accepted painting remains the exact ground/shadow plate. Pixel-identical
alpha cutouts provide independent tree, rock and masonry depth, while an
explicit mask defines water, trunks and wall-base collision. Moving a painted
landmark later requires revising its plate as well as its cutout.
"""
from pathlib import Path
import argparse, copy, hashlib, json, math, os, shutil, uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[1]
REV='zuma-expanded-replica-20261113'
ART=ROOT/'art-source/maps'/REV
REPORT=ROOT/'reports'/REV
RUN=ROOT/'assets/resources/maps'/REV
MAP=ROOT/'assets/resources/data/maps/woma-temple.json'
CAT=ROOT/'assets/resources/data/map-catalog.json'
SIZE=1254; WORLD=144; PPU=SIZE/WORLD; N=627; CW=WORLD/N; RADIUS=.65
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

def metadata(p):
    p=Path(p);dest=Path(str(p)+'.meta')
    if dest.exists():return
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/ground.png.meta')
        d=json.loads(json.dumps(d).replace(d['uuid'],uid))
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

# Tree-area guides are semantic extraction data, not newly painted art.
TREE_BOXES=[(300,104,415,174),(616,73,724,155),(1096,91,1202,159),
 (107,158,164,204),(205,219,303,282),(414,218,496,272),(507,223,566,270),
 (655,213,715,269),(554,260,643,320),(536,329,623,382),(805,180,920,250),
 (933,226,1047,297),(403,364,508,427),(970,405,1040,468),(992,488,1059,548),
 (722,571,859,656),(161,609,304,692),(225,685,295,745),(356,713,438,771),
 (183,804,292,892),(410,832,498,901),(544,930,620,984),(180,937,241,999),
 (745,1030,835,1083),(899,1123,977,1182),(397,1130,478,1196),
 (496,1172,565,1225),(554,1192,627,1253),(924,699,1066,785),
 (204,417,280,475),(421,505,501,581),(0,300,130,428),(0,464,112,565),
 (0,628,90,702),(0,788,95,867),(0,1076,131,1200),(1085,844,1253,937)]

# Visible masonry centre-lines. Collision is at the lower wall base, not top.
WALLS=[('ne-nw',[(791,324),(845,291)]),('ne-back',[(853,301),(872,313)]),
 ('ne-east-up',[(898,329),(953,361)]),('ne-east-down',[(954,371),(945,397),(901,425)]),
 ('ne-front-right',[(882,443),(820,480),(800,482)]),('ne-front-left',[(789,481),(754,464)]),
 ('ne-west-up',[(693,378),(727,357)]),('ne-west-down',[(685,389),(682,411),(703,425)]),
 ('ne-west-mid',[(719,431),(758,450)]),
 ('west-back-left',[(345,502),(377,481)]),('west-back-right',[(379,483),(411,502)]),
 ('west-left-up',[(312,540),(336,525)]),('west-left-down',[(304,545),(346,570)]),
 ('west-front',[(394,569),(421,551)]),
 ('se-back-left',[(819,747),(858,765)]),('se-back-right',[(862,755),(880,766)]),
 ('se-left-up',[(708,820),(743,800)]),('se-left-curve',[(702,824),(700,843),(711,867),(747,884),(784,893)]),
 ('se-right',[(866,817),(885,828)]),('se-front',[(809,885),(835,870)])]
COLUMNS=[(738,393),(750,379),(818,369),(855,349),(825,445),(870,422),
 (366,522),(401,542),(774,782),(832,813),(756,873),(780,882)]
COURTS=[(666,275,973,502),(290,472,438,582),(684,730,902,906)]
LANDMARKS=[('centre',620,595),('northeast-court',829,383),('western-court',380,543),
 ('southeast-court',821,839),('northwest-clearing',231,143),('north-loop',584,169),
 ('northeast-clearing',1035,151),('east-loop',1100,371),('east-water-north',944,567),
 ('east-water-south',880,714),('southeast-clearing',1065,1015),('south-loop',665,1120),
 ('southwest-clearing',239,1057),('west-loop',135,755),('west-water-west',220,378),
 ('west-water-south',320,447),('west-water-east',392,376)]

def shape_mask(points,width):
    m=Image.new('L',(SIZE,SIZE));ImageDraw.Draw(m).line(points,fill=255,width=width,joint='curve');return np.asarray(m)>0

def extract():
    assert not (ART/'registration.json').exists(),'Use a new revision to change an installed extraction.'
    assert sha(ART/'approved-design.png')=='a6cd228a3c02dd4bcf4d26957b7df6f787e25b1a13bbe01f91921e55ef842447'
    source=Image.open(ART/'approved-design.png').convert('RGBA');rgb=np.asarray(source)[:,:,:3];v=rgb.astype(float)
    red,green,blue=v.transpose(2,0,1)
    coarse=Image.new('L',(SIZE,SIZE));d=ImageDraw.Draw(coarse)
    for box in TREE_BOXES:d.rectangle(box,fill=255)
    d.rectangle((0,0,SIZE-1,70),fill=255);d.rectangle((0,SIZE-72,SIZE-1,SIZE-1),fill=255)
    d.rectangle((0,0,72,SIZE-1),fill=255);d.rectangle((SIZE-72,0,SIZE-1,SIZE-1),fill=255)
    seed=(green>red*1.20)&(green>blue*1.35)&(red<139)&(green<159)&(np.asarray(coarse)>0)
    canopy=ndimage.binary_closing(seed,iterations=1)
    canopy=ndimage.binary_fill_holes(canopy)
    labels,count=ndimage.label(canopy);entries=[];full_masks=[];footprints=[]
    individual=ART/'independent';individual.mkdir(exist_ok=True)
    def add(key,mask,foot,kind,collider=None):
        yy,xx=np.where(mask)
        if not len(xx):return
        left=max(0,int(xx.min())-2);top=max(0,int(yy.min())-2);right=min(SIZE,int(xx.max())+3);bottom=min(SIZE,int(yy.max())+3)
        im=source.crop((left,top,right,bottom));im.putalpha(Image.fromarray(mask[top:bottom,left:right].astype('uint8')*255))
        path=individual/(key+'.png');im.save(path,compress_level=7)
        anchor=[float(foot[0]-left),float(foot[1]-top)]
        entries.append({'id':key,'file':'independent/'+key+'.png','rect':[left,top,right-left,bottom-top],
          'sourceFoot':list(map(float,foot)),'anchor':anchor,'kind':kind,'width':im.width,'height':im.height,'sha256':sha(path)})
        full_masks.append(mask)
        if collider:footprints.append({'id':key,**collider})
    tree_index=0
    for component,sl in enumerate(ndimage.find_objects(labels),1):
        if sl is None:continue
        part=labels[sl]==component
        if part.sum()<35:continue
        dist=ndimage.distance_transform_edt(part)
        peaks=(dist==ndimage.maximum_filter(dist,size=19))&(dist>3.5)
        pl,pn=ndimage.label(peaks);seeds=[]
        for ss in ndimage.find_objects(pl):
            yy,xx=np.where(pl[ss]>0);seeds.append([ss[1].start+xx.mean(),ss[0].start+yy.mean()])
        if not seeds:
            iy,ix=np.unravel_index(np.argmax(dist),dist.shape);seeds=[[ix,iy]]
        yy,xx=np.where(part);_,assignment=cKDTree(seeds).query(np.column_stack([xx,yy]))
        for index,seedxy in enumerate(seeds):
            selected=assignment==index
            if selected.sum()<35:continue
            mask=np.zeros((SIZE,SIZE),bool);px=xx[selected]+sl[1].start;py=yy[selected]+sl[0].start;mask[py,px]=True
            x=seedxy[0]+sl[1].start;y=min(SIZE-1,py.max()+5)
            # Recover the narrow trunk below a green crown from the same painting.
            trunk=Image.new('L',(SIZE,SIZE));td=ImageDraw.Draw(trunk);td.rectangle((int(x)-1,int(py.max())-1,int(x)+1,int(y)),fill=255)
            mask|=np.asarray(trunk)>0
            collider={'shape':'ellipse','centre':[float(x),float(y)],'radii':[2.4,1.6]}
            add(f'tree-{tree_index:04d}',mask,[x,y],'tree',collider);tree_index+=1
    masonry=np.zeros((SIZE,SIZE),bool)
    for key,line in WALLS:
        mask=shape_mask(line,13);masonry|=mask
        foot=[sum(p[0] for p in line)/len(line),max(p[1] for p in line)+5]
        base=[[x,y+5] for x,y in line]
        add('wall-'+key,mask,foot,'wall',{'shape':'polyline','points':base,'width':5})
    for index,(x,y) in enumerate(COLUMNS):
        mask=np.zeros((SIZE,SIZE),bool);mask[max(0,y-23):min(SIZE,y+2),x-4:x+5]=True;masonry|=mask
        add(f'column-{index:02d}',mask,[x,y],'column',{'shape':'ellipse','centre':[x,y],'radii':[3,2]})
    # Low grey rocks have small foot blockers; paving and small pebbles remain floor.
    rocks=(np.abs(red-green)<15)&(blue>red*.72)&(red>53)&(red<155)&(green<164)&~canopy
    for x0,y0,x1,y1 in COURTS:rocks[y0:y1,x0:x1]=False
    rocks=ndimage.binary_closing(rocks,iterations=1)
    rl,rn=ndimage.label(rocks);rock_index=0
    for component,sl in enumerate(ndimage.find_objects(rl),1):
        if sl is None:continue
        part=rl[sl]==component;h,w=part.shape
        if part.sum()<22 or w<6 or h<5 or w>70 or h>65:continue
        mask=np.zeros((SIZE,SIZE),bool);mask[sl]=ndimage.binary_fill_holes(part)
        x=(sl[1].start+sl[1].stop)/2;y=sl[0].stop-2
        add(f'rock-{rock_index:04d}',mask,[x,y],'rock',{'shape':'ellipse','centre':[x,y],'radii':[max(1.5,w*.26),max(1,h*.10)]});rock_index+=1
    water=((blue>red*1.10)&(green>red*1.25))
    region=np.zeros_like(water);region[335:430,237:390]=True;region[590:708,895:1017]=True
    water=ndimage.binary_fill_holes(ndimage.binary_closing(water&region,iterations=2))
    wl,wn=ndimage.label(water);areas=np.bincount(wl.ravel());ids=np.argsort(areas[1:])[-2:]+1;water=np.isin(wl,ids)
    assert water.sum()>8000 and len(ids)==2
    blocked=Image.fromarray(water.astype('uint8')*255);bd=ImageDraw.Draw(blocked)
    bd.rectangle((0,0,SIZE-1,66),fill=255);bd.rectangle((0,SIZE-68,SIZE-1,SIZE-1),fill=255)
    bd.rectangle((0,0,68,SIZE-1),fill=255);bd.rectangle((SIZE-68,0,SIZE-1,SIZE-1),fill=255)
    for f in footprints:
        if f['shape']=='ellipse':
            x,y=f['centre'];rx,ry=f['radii'];bd.ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
        else:bd.line([tuple(p) for p in f['points']],fill=255,width=f['width'],joint='curve')
    raw=~(np.asarray(blocked)>0).reshape(N,2,N,2).any(axis=(1,3))
    half=math.ceil((RADIUS+CW/2)/CW);yy,xx=np.mgrid[-half:half+1,-half:half+1]
    structure=(np.maximum(0,np.abs(xx)*CW-CW/2)**2+np.maximum(0,np.abs(yy)*CW-CW/2)**2)<RADIUS**2-1e-9
    safe=ndimage.binary_erosion(raw,structure=structure,border_value=0)
    lab,total=ndimage.label(safe,structure=np.ones((3,3),bool));areas=np.bincount(lab.ravel());areas[0]=0;main=int(areas.argmax());reachable=lab==main
    # Point gaps that no full body can reach are not advertised as playable space.
    clean=raw&ndimage.binary_dilation(reachable,structure=structure)
    assert np.array_equal(ndimage.binary_erosion(clean,structure=structure,border_value=0),reachable)
    Image.fromarray((~clean).astype('uint8')*255).save(ART/'collision-materials.png')
    Image.fromarray(water.astype('uint8')*255).save(ART/'water-mask.png')
    ys,xs=np.where(reachable)
    def nearest(x,y):
        delta=((xs+.5)*2-x)**2+((ys+.5)*2-y)**2;j=int(delta.argmin())
        return [float((xs[j]+.5)*2),float((ys[j]+.5)*2)],float(math.sqrt(delta[j]))
    landmarks=[]
    for name,x,y in LANDMARKS:
        pt,delta=nearest(x,y);landmarks.append({'name':name,'requested':[x,y],'source':pt,'world':{'x':pt[0]/PPU-WORLD/2,'y':WORLD/2-pt[1]/PPU},'displacementSourcePx':delta})
        assert delta<20,(name,delta)
    # At native pixels every cutout draws exactly the same approved RGB beneath it.
    composite=source.copy()
    for e in sorted(entries,key=lambda e:e['sourceFoot'][1]):
        composite.alpha_composite(Image.open(ART/e['file']).convert('RGBA'),tuple(e['rect'][:2]))
    assert np.array_equal(np.asarray(composite),np.asarray(source))
    composite.save(REPORT/'exact-reconstructed.png')
    debug=source.copy();tint=Image.new('RGBA',source.size,(230,30,30,0));tint.putalpha(Image.fromarray((~clean).astype('uint8')*100).resize(source.size,Image.Resampling.NEAREST));debug.alpha_composite(tint)
    dd=ImageDraw.Draw(debug)
    for e in entries:
        x,y=e['sourceFoot'];dd.ellipse((x-1,y-1,x+1,y+1),fill=(250,240,60,255))
    debug.save(REPORT/'navigation-overlay.png')
    plan={'revision':REV,'sourceSize':[SIZE,SIZE],'worldSize':[WORLD,WORLD],'pixelsPerWorld':PPU,
      'displayScale':(1280/26)/PPU,'trees':tree_index,'rocks':rock_index,'walls':len(WALLS),'columns':len(COLUMNS),
      'entries':entries,'footprints':footprints,'landmarks':landmarks,'safeRadius':RADIUS,'bodyReachableCells':len(xs),
      'bodyComponentsBeforeCleanup':int(total),'filledUnenterableCells':int((raw&~clean).sum()),'waterSourcePixels':int(water.sum()),
      'exactNativeReconstruction':True,'nativeReconstructionMaximumRGBAError':0,
      'compositionPolicy':'Static accepted ground/shadow plate plus pixel-identical independent alpha occluders; no generative repaint or new pixels.'}
    write(ART/'extraction.json',plan)
    print(json.dumps({k:plan[k] for k in ['trees','rocks','walls','columns','bodyReachableCells','waterSourcePixels','exactNativeReconstruction']}))

def install():
    assert not (ART/'registration.json').exists(),'Installation is one-shot; before is immutable.'
    for rel in ['assets/resources/data/maps/woma-temple.json','assets/resources/data/map-catalog.json']:
        assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent change: '+rel
    ex=read(ART/'extraction.json');RUN.mkdir(parents=True,exist_ok=True);metadata(RUN)
    source=Image.open(ART/'approved-design.png').convert('RGBA');chunks=[]
    for y in [0,627]:
        for x in [0,627]:
            p=RUN/f'ground-{x//627}-{y//627}.png';source.crop((x,y,x+627,y+627)).save(p,compress_level=7);metadata(p)
            chunks.append({'texture':f'maps/{REV}/{p.stem}','x':x,'y':y,'width':627,'height':627,'sha256':sha(p)})
    assets={};props=[]
    for e in ex['entries']:
        key=e['id'];p=RUN/(key+'.png');shutil.copyfile(ART/e['file'],p);metadata(p)
        assets[key]={'texture':f'maps/{REV}/{key}','width':e['width'],'height':e['height'],'sha256':sha(p)}
        x,y=e['sourceFoot'];props.append({'assetId':key,'x':x,'y':y,'scale':1,'pivot':[e['anchor'][0]/e['width'],e['anchor'][1]/e['height']],
          'rotation':0,'layer':'objects','depth':y,'role':e['kind']+'-exact-occluder'})
    m=read(ART/'before/assets/resources/data/maps/woma-temple.json');original=copy.deepcopy(m)
    raw=np.asarray(Image.open(ART/'collision-materials.png'))==0
    m.update(name='祖玛寺庙',revision=REV,width=WORLD,height=WORLD,
      collisionGrid={'columns':N,'rows':N,'cellWidth':CW,'cellHeight':CW,'originX':-WORLD/2,'originY':WORLD/2,
       'passable':[''.join('1' if v else '0' for v in row) for row in raw]},
      scene={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':ex['displayScale'],'background':[94,110,64],
       'floorChunks':chunks,'assets':assets,'props':props,'sourceMapId':REV,'registrySha256':sha(ART/'extraction.json'),
       'scaleBasis':{'sceneSourcePixelsPerWorldUnit':PPU,'revision':REV,'policy':'144 world calibrated from 96-world reference and the requested 1.5 extent; same actor/camera scale; no 224/336 assertion.'}})
    # Keep existing spawn coordinates (and thus economy cooldown keys) when safe.
    def safe(p,r=.65):
        for row in range(math.floor((WORLD/2-p['y']-r)/CW),math.floor((WORLD/2-p['y']+r)/CW)+1):
            for col in range(math.floor((p['x']+WORLD/2-r)/CW),math.floor((p['x']+WORLD/2+r)/CW)+1):
                if 0<=row<N and 0<=col<N and raw[row,col]:continue
                minx=-WORLD/2+col*CW;maxy=WORLD/2-row*CW
                nx=max(minx,min(p['x'],minx+CW));ny=max(maxy-CW,min(p['y'],maxy))
                if (p['x']-nx)**2+(p['y']-ny)**2<r*r-1e-9:return False
        return True
    relocated=[]
    for key,values in m.items():
        if key.endswith('Spawns'):
            for p in values:
                if safe(p):continue
                assert key!='womaLeaderSpawns','Existing economic boss origin must remain unchanged'
                before=dict(p);rows,cols=np.where(raw)
                order=np.argsort((cols*CW+CW/2-WORLD/2-p['x'])**2+(WORLD/2-rows*CW-CW/2-p['y'])**2)
                for index in order[:2000]:
                    candidate={'x':float((cols[index]+.5)*CW-WORLD/2),'y':float(WORLD/2-(rows[index]+.5)*CW)}
                    if safe(candidate):p.update(candidate);break
                assert safe(p),(key,p)
                relocated.append({'spawnKey':key,'before':before,'after':dict(p),'reason':'old point intersects a visible wall base in the new layout'})
    assert safe(m['heroSpawn']),('hero spawn blocked',m['heroSpawn'])
    write(MAP,m);cat=read(CAT)
    for e in cat['maps']:
        if e['id']=='womaTemple':e.update(name='祖玛寺庙',description='苔藓林地环绕三处寺庙遗迹，两处水池与宽阔土路连接外圈探索区域。',background=[94,110,64])
    write(CAT,cat)
    reg={**{k:v for k,v in ex.items() if k not in ['entries']},'runtimeMap':MAP.relative_to(ROOT).as_posix(),'runtimeMapId':'womaTemple','name':'祖玛寺庙',
      'art_source':'existing','originArtSource':'host_image','approvedImageSHA256':sha(ART/'approved-design.png'),
      'originalConcept':'art-source/maps/woma-temple-expanded-150pct-20261113/registration.json',
      'newImageGenerationCalls':0,'apiCalls':0,'cliCalls':0,'groundChunks':len(chunks),'occluders':len(props),
      'spawnsUnchanged':{k:m[k]==v for k,v in original.items() if k.endswith('Spawns')},'heroSpawnUnchanged':m['heroSpawn']==original['heroSpawn'],
      'runtimeTextures':{p.relative_to(ROOT).as_posix():sha(p) for p in RUN.glob('*.png')},
      'relocatedSpawns':relocated,'economicBossOriginPreserved':m['womaLeaderSpawns']==original['womaLeaderSpawns'],
      'sourceImageBytesPreserved':True,'economyRulesAndMonsterKindsUnchanged':True,'runtimeTsChanges':0,'status':'installed; verification pending'}
    write(ART/'registration.json',reg)
    for rel in ['art-source/maps/zuma-temple-active.json','art-source/maps/woma-temple-active.json']:
        active=read(ROOT/rel);active.update(previousSource=active['source'],revision=REV,source=f'art-source/maps/{REV}/registration.json',
          layoutRevision=REV,displayName='祖玛寺庙',runtimeMapId='womaTemple',tool='tools/zuma-expanded-replica.py',worldSize=[WORLD,WORLD])
        write(ROOT/rel,active)
    active=read(ROOT/'art-source/maps/map-catalog-active.json');active['mapLayoutSource']=f'art-source/maps/{REV}/registration.json';write(ROOT/'art-source/maps/map-catalog-active.json',active)
    bundle={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'祖玛寺庙','world':{'width':SIZE,'height':SIZE,'unit':'px'},'tile_size':2,
      'layers':[{'name':'ground','kind':'image','image':'approved-design.png','sha256':sha(ART/'approved-design.png')},{'name':'props','kind':'objects'}],
      'props':{e['id']:{'image':e['file'],'sha256':e['sha256'],'anchor_px':e['anchor'],'solid':False,'occupant_policy':'y_sort'} for e in ex['entries']},
      'objects':[{'id':e['id'],'prop':e['id'],'x':e['sourceFoot'][0],'y':e['sourceFoot'][1],'scale':1,'anchor_px':e['anchor'],'sortY':e['sourceFoot'][1],
        'layer':'props','solid':False,'occlusion':'tall' if e['kind'] in ['tree','column'] else 'low','occupant_policy':'y_sort'} for e in ex['entries']],
      'collision':{'actorRadius':.54*PPU,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(ART/'collision-materials.png'),
        'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
      'spawns':[{'id':'hero','x':(m['heroSpawn']['x']+WORLD/2)*PPU,'y':(WORLD/2-m['heroSpawn']['y'])*PPU}],
      'anchors':{z['name']:{'point':z['source'],'slots':[z['source']]} for z in ex['landmarks']},'portals':[],'interactions':[],'art_source':'existing'}
    write(ART/'map-bundle.json',bundle)
    print(json.dumps({'installed':REV,'occluders':len(props),'world':[WORLD,WORLD],'bossOriginPreserved':True,'relocatedSpawns':relocated}))

def verify():
    reg=read(ART/'registration.json');m=read(MAP);old=read(ART/'before/assets/resources/data/maps/woma-temple.json')
    assert m['revision']==REV and m['name']=='祖玛寺庙' and m['width']==m['height']==WORLD
    assert sha(ART/'approved-design.png')==reg['approvedImageSHA256']
    for rel,h in reg['runtimeTextures'].items():assert sha(ROOT/rel)==h,rel
    for k,v in old.items():
        if k not in ['scene','collisionGrid','width','height','revision','name'] and not k.endswith('Spawns'):assert m[k]==v,k
        if k.endswith('Spawns'):assert len(m[k])==len(v),k
    assert m['womaLeaderSpawns']==old['womaLeaderSpawns']
    oldcat=read(ART/'before/assets/resources/data/map-catalog.json');cat=read(CAT)
    assert [e for e in oldcat['maps'] if e['id']!='womaTemple']==[e for e in cat['maps'] if e['id']!='womaTemple']
    assert cat['defaultId']==oldcat['defaultId']
    write(REPORT/'verification.json',{'passed':True,'world':[WORLD,WORLD],'nativeReconstructionMaximumRGBAError':0,'textures':len(reg['runtimeTextures']),
      'sourceBytesPreserved':True,'otherMapsAndGameplayFieldsPreserved':True,'economicBossOriginPreserved':True,'relocatedPreviewSpawns':reg['relocatedSpawns']})
    print('PASS source bytes, full map/layout, depth masks, textures, other maps, economic boss key and gameplay fields')

def compiled():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=build/'assets/resources';native={p.name:p for p in (base/'native').rglob('*.png')}
    for rel,h in reg['runtimeTextures'].items():
        meta=read(str(ROOT/rel)+'.meta');uids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in uids),rel
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];assert read(next((base/'import').rglob(uid+'.json')))[5][0][2]==read(p)
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')]
    for name in ['SharedMapScene.ts','DemoGame.ts','Battle.ts','MapCatalog.ts']:
        content=(ROOT/'assets/scripts'/name).read_text('utf8').replace('\r\n','\n')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==content for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
    write(REPORT/'compiled.json',{'passed':True,'build':str(build),'textures':len(reg['runtimeTextures']),'mapAndCatalogMatch':True,'completeSourceMaps':['SharedMapScene.ts','DemoGame.ts','Battle.ts','MapCatalog.ts']})
    print('PASS compiled textures/map/catalog',len(reg['runtimeTextures']))

def http_verify():
    reg=read(ART/'registration.json');build=Path(os.environ.get('ZUMA_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('ZUMA_QA_URL','http://127.0.0.1:9400/');native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')};checks=[]
    for rel,h in reg['runtimeTextures'].items():
        meta=read(str(ROOT/rel)+'.meta');uids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()]
        p=next(native[u+'.png'] for u in uids if u+'.png' in native);checks.append((p.relative_to(build).as_posix(),h))
    for p in [MAP,CAT]:
        uid=read(str(p)+'.meta')['uuid'];f=build/'assets/resources/import'/uid[:2]/(uid+'.json');checks.append((f.relative_to(build).as_posix(),sha(f)))
    def check(item):
        rel,h=item
        with urlopen(base+rel,timeout=30) as response:assert hashlib.sha256(response.read()).hexdigest()==h,rel
    with ThreadPoolExecutor(max_workers=12) as pool:list(pool.map(check,checks))
    write(REPORT/('http-primary.json' if ':9400' in base else 'http-frozen.json'),{'passed':True,'base':base,'pngs':len(reg['runtimeTextures']),'json':2})
    print('PASS HTTP SHA',base,len(checks))

def scope():
    before=read(REPORT/'Project-assets-before.json');now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));own={'assets/resources/data/maps/woma-temple.json','assets/resources/data/map-catalog.json'};prefix=f'assets/resources/maps/{REV}'
    own_added=[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/')]
    q={'changed':changed,'added':added,'deleted':deleted,'ownChanged':sorted(set(changed)&own),'ownAdded':own_added,
      'concurrentChangedPreserved':[p for p in changed if p not in own],'concurrentAddedPreserved':[p for p in added if p not in own_added],
      'unchangedExistingPNGs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items())}
    assert set(q['ownChanged'])==own and not deleted
    write(REPORT/'scope.json',q);print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in q.items()}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('action',choices=['extract','install','verify','compiled','http_verify','scope']);action=parser.parse_args().action
    current=read(ROOT/'art-source/maps/woma-temple-active.json')
    if current.get('revision')=='zuma-open-sanctuary-installed-20261113':
        if action not in ['verify','compiled','http_verify','scope']:raise SystemExit('Current user-approved open sanctuary supersedes this layout; obsolete install/extract refused.')
        import subprocess,sys
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/zuma-open-sanctuary.py'),action]))
    globals()[action]()

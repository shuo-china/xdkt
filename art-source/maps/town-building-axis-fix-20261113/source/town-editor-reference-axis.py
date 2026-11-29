"""Build a reference scene for the existing editor; never writes game assets."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,math,random,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageOps
from scipy.ndimage import distance_transform_edt

ROOT=Path(__file__).resolve().parents[1];REV='town-editor-reference-axis-20261113'
ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
EDITOR=ROOT/'tools/town-map-editor';STAGE=OUT/'editor';PUB=STAGE/'public'
SIZE=6144;TOP=np.array([3072.,1520.]);U=np.array([2700.,2700*565/924]);V=np.array([-2700.,U[1]])
REF_TOP=np.array([724.,100.]);REF_U=np.array([687.,475.]);REF_V=np.array([-687.,475.])
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def point(x,y):
    dx=(x-REF_TOP[0])/REF_U[0];dy=(y-REF_TOP[1])/REF_U[1]
    return TOP+U*((dy+dx)/2)+V*((dy-dx)/2)

def uv(x,y):
    dx=(x-TOP[0])/U[0];dy=(y-TOP[1])/U[1];return (dx+dy)/2,(dy-dx)/2

def resize(im,w=None,h=None):
    if h is None:h=round(im.height*w/im.width)
    if w is None:w=round(im.width*h/im.height)
    return im.convert('RGBa').resize((round(w),round(h)),Image.Resampling.LANCZOS).convert('RGBA')

def clean(im):
    a=np.array(im.convert('RGBA'));a[a[:,:,3]<=3]=0;im=Image.fromarray(a);box=im.getchannel('A').getbbox();assert box
    return im.crop(box),list(box)

def artwork(key,fallback):
    new=ART/'creation'/(key+'.png')
    source=new if new.exists() else ROOT/'art-source/maps/town-reference-interior-20261112/generated/assets'/(fallback+'.png')
    im,crop=clean(Image.open(source));out=PUB/'assets'/REV/(key+'.png');out.parent.mkdir(parents=True,exist_ok=True)
    im.save(out,optimize=True)
    return {'source':str(source),'sourceSha256':sha(source),'art_source':'host_image' if new.exists() else 'existing','reorientedMaster':new.exists(),'crop':crop,'src':'assets/'+REV+'/'+key+'.png','width':im.width,'height':im.height,'sha256':sha(out)}

def ground():
    """Original grass/soil PNG pixels, straight masks, native wall outside fixed."""
    dst=PUB/'assets'/REV;dst.mkdir(parents=True,exist_ok=True)
    old=Image.open(ART/'before/public/assets/ground.png').convert('RGB')
    terrain=ROOT/'art-source/maps/town-native-terrain-edges-20261112/generated'
    grass=Image.open(terrain/'layers/grass.png').convert('RGB')
    tiles=[Image.open(terrain/'sources'/f'road-{i}.png').convert('RGBA') for i in range(12,18)]
    patches=[im.crop((64,42,136,78)).convert('RGB') for im in tiles]
    soil=Image.new('RGB',(SIZE,SIZE));tile=patches[0].resize((216,108),Image.Resampling.BICUBIC)
    for y in range(0,SIZE,108):
        for x in range(0,SIZE,216):soil.paste(tile,(x,y))
    rng=random.Random(202611121);matte=Image.new('L',(230,140));ImageDraw.Draw(matte).rectangle((25,25,205,115),fill=255);matte=matte.filter(ImageFilter.GaussianBlur(15))
    for y in range(-140,SIZE,95):
        for x in range(-200,SIZE,150):
            im=rng.choice(patches)
            if rng.random()<.5:im=ImageOps.mirror(im)
            if rng.random()<.5:im=ImageOps.flip(im)
            soil.paste(im.resize((230,140),Image.Resampling.BICUBIC),(x+rng.randrange(-15,16),y+rng.randrange(-10,11)),matte)
    xx=np.arange(SIZE,dtype='float32')[None,:];road=np.zeros((SIZE,SIZE),dtype='uint8');inside=road.copy()
    for y in range(0,SIZE,192):
        yy=np.arange(y,min(SIZE,y+192),dtype='float32')[:,None];u,v=uv(xx,yy)
        interior=(u>.03)&(u<.97)&(v>.03)&(v<.97)
        a=np.abs(u-.5)-.0425;b=np.abs(v-.5)-.0425;r=.012
        mask=(a<0)|(b<0)|((a<r)&(b<r)&((r-a)**2+(r-b)**2>=r*r))
        road[y:y+len(yy)]=np.where(mask&(u>=0)&(u<=1)&(v>=0)&(v<=1),255,0)
        inside[y:y+len(yy)]=interior*255
    # Two straight arms with small rounded inner corners, without a broad plaza.
    road_im=Image.fromarray(road).filter(ImageFilter.GaussianBlur(1.0))
    floor=Image.composite(soil,grass,road_im)
    # A narrow internal blend leaves every outside pixel byte-identical.
    inner=Image.fromarray(inside);feather=inner.filter(ImageFilter.GaussianBlur(18));aa=np.minimum(np.array(feather),inside)
    floor=Image.composite(floor,old,Image.fromarray(aa)).convert('RGBA')
    pond_source=ART/'creation/pond.png'
    if not pond_source.exists():pond_source=ROOT/'art-source/maps/town-reference-interior-20261112/creation/pond.png'
    pond,_=clean(Image.open(pond_source));pond=resize(pond,w=470)
    px,py=point(1092,711);left=round(px-pond.width/2);top=round(py-pond.height/2)
    floor.alpha_composite(pond,(left,top))
    water=Image.new('L',(SIZE,SIZE));a=np.array(pond);wet=(a[:,:,3]>100)&(a[:,:,2]>a[:,:,0].astype('int16')+30)&(a[:,:,2]>a[:,:,1].astype('int16')+5)
    water.paste(Image.fromarray((wet*255).astype('uint8')),(left,top))
    floor.save(dst/'ground.png',optimize=True);water.save(OUT/'water-mask.png');road_im.save(OUT/'road-mask.png')
    save(OUT/'terrain-receipt.json',{'roadMaterial':'Existing native Tile_Road_12..17, same soil patch recipe/seed as approved game terrain','mainRoadAxesUV':[.5,.5],'roadWidthUV':.085,'minorPaths':0,'nativeOuterPixelsPreserved':True,'pondSource':str(pond_source),'sources':{str(terrain/'sources'/f'road-{i}.png'):sha(terrain/'sources'/f'road-{i}.png') for i in range(12,18)}})
    return 'assets/'+REV+'/ground.png',water

def build(reuse_ground=False):
    STAGE.mkdir(exist_ok=True);PUB.mkdir(exist_ok=True)
    # Keep the complete prior editor available at /legacy/ with its own saves.
    if not (PUB/'legacy').exists():shutil.copytree(ART/'before/public',PUB/'legacy')
    for name in ['grid.js','app.js','index.html','style.css']:
        if not (PUB/name).exists():shutil.copyfile(ART/'before/public'/name,PUB/name)
    old=read(ART/'before/public/scene.json')
    background,water=('assets/'+REV+'/ground.png',Image.open(OUT/'water-mask.png')) if reuse_ground else ground()
    scene=deepcopy(old)
    scene.update(title='城镇整格编辑器',sourceRevision=REV,sourceLayout='User reference 2026-11-13; initial placements are editable',artSource='Original game dirt roads and walls; separate generated axis-facing sprites',background=background,layoutNamespace=REV)
    scene['grid']['id']='top-heroes-ground-0425-reference-axis-v1';scene['slots']=[]
    scene['roads']={'kind':'single-straight-cross','widthUV':.085,'material':'original-game-dirt-road','minorPaths':False}
    scene['directionPolicy']={'id':'orthogonal-ground-axes-v1','buildingAndNpcSameRule':True,'baseFacing':'u+','mirroredFacing':'v+','screenAxisSlope':565/924,'freeRotation':False}
    assets={};entities=[];fixed=[];trunks=[];blocked={}
    def add(id,label,kind,group,key,fallback,x,y,height,flip=False,footprint=1,function=None):
        if key not in assets:assets[key]=artwork(key,fallback)
        a=assets[key];h=height;w=round(a['width']*h/a['height']);im=resize(Image.open(PUB/a['src']),w=w,h=h)
        alpha=im.getchannel('A');box=alpha.point(lambda v:255 if v>=128 else 0).getbbox();l,t,r,b=box
        band=max(2,round((b-t)*(.07 if kind=='npc' else .012)));arr=np.array(alpha);ys,xs=np.nonzero((arr>=128)&(np.indices(arr.shape)[0]>=b-band));contact=float(np.median(xs))+.5
        anchor=[contact-w/2,b-h-.5]
        p=point(x,y);person=kind=='npc'
        e={'id':id,'label':label,'kind':kind,'group':group,'x':float(p[0]),'y':float(p[1]),'scale':1,'flip':flip,'hidden':False,
         'sprites':[{'src':a['src'],'width':w,'height':h,'dx':0,'dy':0,'anchor':[.5,1],'flip':False,'opacity':1,'shadow':False}],
         'placement':{'mode':'cell-center' if person else 'front-corner','width':1 if person else footprint,'depth':1 if person else footprint,'groundAnchor':anchor},
         'facing':{'base':'u+','flipped':'v+','rotation':0}}
        if function:e['functionId']=function
        entities.append(e)
    # Buildings and people are distinct editor entities with distinct PNGs.
    for args in [
     ('tavern','酒馆','building','tavern','tavern-u','tavern',724,335,360,False,2),
     ('cottage-west','西侧小屋','building','cottages','cottage-u','cottage',560,346,200,False,2),
     ('cottage-east','东侧小屋','building','cottages','cottage-u','cottage',888,346,200,True,2),
     ('tailor-building','服装店','building','tailor','tailor-u','tailor',418,554,300,False,2),
     ('smith-building','铁匠铺','building','smith','forge-u','subject-smith-building',1033,554,323,True,2),
     ('gemshop-building','宝石店','building','gemshop','gemshop-u','gemshop',376,715,280,False,2),
     ('merchant-building','商人小屋','building','merchant','merchant-u','subject-merchant-building',1124,642,235,True,2),
     ('portal','传送水晶','landmark','portal','portal','mengzhong-center-teleport-stone',724,607,300,False,2),
     ('bloodstone-building','血石祭台','landmark','bloodstone','bloodstone','subject-bloodstone-building',724,728,235,False,2),
    ]:add(*args)
    people=[
     ('smith-npc','铁匠','smith','blacksmith-u','subject-smith-npc',925,602,False,'strengthen'),
     ('vip-npc','VIP使者','vip','wizard-u','subject-vip-npc',789,468,False,'membership'),
     ('bloodstone-npc','血石升级师','bloodstone','cleric-u','subject-bloodstone-npc',779,744,True,'bloodstone'),
     ('recycle-npc','回收商人','recycle','merchant-npc-u','subject-recycle-npc',864,803,True,'recycle'),
     ('gemshop-npc','宝石商人','gemshop','jewel-npc-u','villager-woman',459,732,False,None),
     ('tailor-visitor','服装店访客','tailor','explorer-u','villager-explorer',505,584,True,None),
     ('tavern-woman','酒馆访客','tavern','woman-u','villager-woman',548,401,False,None),
     ('north-guard','北侧巡逻者','guard','guard-u','villager-explorer',896,403,True,None),
     ('adventurer','冒险者示意','visitor','adventurer-u','subject-recycle-npc',684,492,False,None),
     ('market-visitor','市集访客','market','explorer-u','villager-explorer',897,798,True,None),
     ('south-woman','南侧居民','resident','woman-u','villager-woman',864,874,True,None),
     ('west-woman','西侧居民','resident','woman-u','villager-woman',468,764,False,None),
     ('south-explorer','南侧访客','visitor','explorer-u','villager-explorer',607,900,False,None),
     ('pond-visitor','水边访客','visitor','guard-u','villager-explorer',862,663,True,None),
    ]
    for id,label,group,key,fallback,x,y,flip,function in people:add(id,label,'npc',group,key,fallback,x,y,110,flip,1,function)
    props=[
     ('table-west','酒馆桌椅一','tavern','picnic-table',680,392,95),('table-east','酒馆桌椅二','tavern','picnic-table',781,394,95),
     ('clothing-rack','独立衣架','tailor','clothing-rack',492,542,105),('weapon-rack','独立武器架','smith','weapon-rack',978,560,100),
     ('forge-workbench','独立锻造台','smith','smith-workbench',1017,615,65),('forge-anvil','独立铁砧','smith','anvil',967,616,55),
     ('market-table','独立回收柜台','market','low-market-table',814,825,70),('cargo-wagon','货车','market','wagon',966,830,100),
     ('bench-west','水边长椅一','water','bench',1030,697,55),('bench-east','水边长椅二','water','bench',1140,742,55),
    ]
    for id,label,group,key,x,y,h in props:add(id,label,'prop',group,key,key,x,y,h,False,1)
    # Foreground walls and fixed natural details stay separate from movable art.
    native=read(ROOT/'art-source/maps/town-reference-interior-20261112/before/assets/resources/data/maps/mengzhong.json')
    for p in native['scene']['props']:
        if p['role']!='city-wall':continue
        a=native['scene']['assets'][p['assetId']];src=ROOT/'assets/resources'/(a['texture']+'.png');rel='assets/'+REV+'/'+p['assetId']+'.png';shutil.copyfile(src,PUB/rel)
        fixed.append({**p,'src':rel,'width':a['width'],'height':a['height']})
    library=ROOT/'art-source/maps/town-reference-interior-20261112/generated/assets'
    def scenery(key,x,y,w,role,layer='objects'):
        source=library/(key+'.png');rel='assets/'+REV+'/'+key+'.png'
        if not (PUB/rel).exists():shutil.copyfile(source,PUB/rel)
        im=Image.open(source);p=point(x,y);scale=w/im.width
        fixed.append({'assetId':key,'src':rel,'width':im.width,'height':im.height,'x':float(p[0]),'y':float(p[1]),'scale':scale,'pivot':[.5,1],'rotation':0,'depth':float(p[1]),'role':role,'layer':layer})
        if role in ['tree','boulder']:trunks.append((float(p[0]),float(p[1]),role))
    for i,(x,y) in enumerate([(626,245),(680,210),(743,198),(790,224),(834,243),(477,334),(967,348),(258,478),(145,565),(204,607),(242,667),(297,617),(1218,472),(1248,581),(1213,665),(644,795),(581,824),(682,898),(730,914),(761,939)]):scenery('tree-tall' if i%4==0 else 'tree-round',x,y,180+(i%3)*18,'tree')
    for x,y in [(194,549),(244,578),(786,213)]:scenery('tree-pine',x,y,170,'tree')
    for i,(x,y) in enumerate([(298,403),(347,455),(368,591),(338,716),(350,783),(551,744),(646,715),(828,728),(1046,766),(1170,716),(1168,640),(1172,490),(1119,520),(845,337),(851,402),(669,427),(491,404),(498,323),(877,273),(800,879),(699,963),(579,906),(558,825),(619,775),(610,886)]):scenery(['flowers-pink','flowers-yellow','flowers-white'][i%3],x,y,110+(i%3)*10,'flowers','rear')
    for x,y in [(651,842),(699,950),(942,708),(1181,740),(129,545),(821,315)]:scenery('rocks',x,y,115,'boulder')
    for x,y in [(410,356),(1030,354),(507,678),(941,698),(1042,800),(402,801),(590,525),(855,530)]:scenery('lamp',x,y,75,'lamp')
    for x,y in [(373,348),(1067,348),(810,811)]:scenery('bunting',x,y,245,'bunting')
    grid=scene['grid'];det=grid['u'][0]*grid['v'][1]-grid['v'][0]*grid['u'][1]
    def cell(x,y):
        dx=x-grid['origin'][0];dy=y-grid['origin'][1];return ((dx*grid['v'][1]-dy*grid['v'][0])/det,(dy*grid['u'][0]-dx*grid['u'][1])/det)
    for x,y,role in trunks:
        c,r=cell(x,y);blocked[(math.floor(c),math.floor(r))]='树干' if role=='tree' else '岩石'
    wa=np.array(water)
    for r in range(grid['min'],grid['max']):
        for c in range(grid['min'],grid['max']):
            for a in [.2,.5,.8]:
                for b in [.2,.5,.8]:
                    x=round(grid['origin'][0]+grid['u'][0]*(c+a)+grid['v'][0]*(r+b));y=round(grid['origin'][1]+grid['u'][1]*(c+a)+grid['v'][1]*(r+b))
                    if wa[y,x]>127:blocked[(c,r)]='水面'
    grid['blockedCells']=[{'col':c,'row':r,'reason':s} for (c,r),s in sorted(blocked.items())]
    scene['entities']=entities;scene['fixedProps']=fixed
    save(PUB/'scene.json',scene);save(ART/'asset-receipts.json',assets)
    save(OUT/'scene-summary.json',{'revision':REV,'movableEntities':len(entities),'buildings':sum(e['kind']=='building' for e in entities),'people':sum(e['kind']=='npc' for e in entities),'separateFurniture':sum(e['kind']=='prop' for e in entities),'generatedMasters':sum(a['reorientedMaster'] for a in assets.values()),'existingArtFallbacks':[key for key,a in assets.items() if not a['reorientedMaster']],'wallSlices':sum(p['role']=='city-wall' for p in fixed),'nativeRoadMaterial':True,'minorPaths':0})
    print(json.dumps(read(OUT/'scene-summary.json'),ensure_ascii=False))

def refresh():build(True)

def verify(target=STAGE):
    pub=target/'public';scene=read(pub/'scene.json');old=read(ART/'before/public/scene.json')
    assert scene['roads']['minorPaths'] is False and scene['roads']['material']=='original-game-dirt-road'
    assert scene['directionPolicy']['buildingAndNpcSameRule'] and not scene['directionPolicy']['freeRotation']
    assert len(scene['entities'])==33 and sum(e['kind']=='npc' for e in scene['entities'])==14
    assert all(a['reorientedMaster'] for key,a in read(ART/'asset-receipts.json').items() if key.endswith('-u'))
    oldwalls=[p for p in old['fixedProps'] if p['role']=='city-wall'];newwalls=[p for p in scene['fixedProps'] if p['role']=='city-wall']
    assert len(oldwalls)==len(newwalls)==20
    fields=['assetId','x','y','scale','pivot','rotation','depth','layer','width','height']
    for before,after in zip(oldwalls,newwalls):
        assert all(before[k]==after[k] for k in fields),(before,after)
        assert sha(ART/'before/public'/before['src'])==sha(pub/after['src'])
    outside_count=changed=0
    a=Image.open(ART/'before/public/assets/ground.png').convert('RGB');b=Image.open(pub/scene['background']).convert('RGB')
    xx=np.arange(SIZE,dtype='float32')[None,:]
    for y in range(0,SIZE,128):
        end=min(y+128,SIZE);yy=np.arange(y,end,dtype='float32')[:,None];u,v=uv(xx,yy);outside=(u<=.03)|(u>=.97)|(v<=.03)|(v>=.97)
        diff=np.any(np.array(a.crop((0,y,SIZE,end)))!=np.array(b.crop((0,y,SIZE,end))),axis=2)
        changed+=int(np.sum(diff&outside));outside_count+=int(np.sum(outside))
    assert changed==0,changed
    legacy_mismatches=[]
    for source in (ART/'before/public').rglob('*'):
        if source.is_file() and sha(source)!=sha(pub/'legacy'/source.relative_to(ART/'before/public')):legacy_mismatches.append(str(source))
    assert not legacy_mismatches
    receipt=read(ART/'input-receipt.json');assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==receipt['mapBeforeSha256']
    for key,asset in read(ART/'asset-receipts.json').items():
        assert sha(pub/asset['src'])==asset['sha256']
        im=Image.open(pub/asset['src']);lo,hi=im.getchannel('A').getextrema();assert im.mode=='RGBA' and lo==0 and hi>=128
    result={'status':'pass','target':str(target),'wallPngHashesAndPlacementsUnchanged':20,'outsidePixelsCompared':outside_count,'outsidePixelsChanged':changed,'gameMapUnchanged':True,'all15AxisMastersGenerated':True,'legacyEditorFilesByteIdentical':True,'nativeRoadMaterial':True,'minorPaths':0}
    save(REPORT/('asset-verification.json' if target==STAGE else 'installed-verification.json'),result);print(json.dumps(result))

def install():
    assert read(REPORT/'verification.json')['status']=='pass'
    verify()
    destination=EDITOR/'versions'/REV
    assert not (destination/'registration.json').exists(),'Version already installed; refuse to overwrite'
    # Root remains the prior editor so its running services and caches stay valid.
    # Accept our already installed files during the initial port migration only.
    for rel in ['public/app.js','public/grid.js','public/index.html','public/style.css','public/scene.json','server.py']:
        assert sha(EDITOR/rel) in [sha(ART/'before'/rel),sha(STAGE/rel)],'Editor changed concurrently: '+rel
    previous=read(ART/'before/registration.json')
    shutil.copytree(PUB,destination/'public',dirs_exist_ok=True);shutil.copyfile(STAGE/'server.py',destination/'server.py')
    shutil.copytree(ART/'before/public',EDITOR/'public',dirs_exist_ok=True);shutil.copyfile(ART/'before/server.py',EDITOR/'server.py')
    launcher=(ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig').replace('18765','18768').replace("'scene.json'","'api/health'").replace("$TownEditorScene.grid.id -eq 'top-heroes-ground-0425-v1'","$TownEditorScene.gridId -eq 'top-heroes-ground-0425-reference-axis-v1'")
    launcher=launcher.replace("Join-Path $PSScriptRoot 'server.py'","Join-Path $PSScriptRoot 'versions/town-editor-reference-axis-20261113/server.py'")
    launcher=launcher.replace("'--port', '18768')","'--port', '18768', '--data-dir', ('\"' + (Join-Path $PSScriptRoot 'layouts') + '\"'))")
    (EDITOR/'start-editor.ps1').write_text(launcher,encoding='utf-8-sig')
    registration={'version':REV,'tool':str(EDITOR),'versionedScene':str(destination),'url':'http://127.0.0.1:18768/','legacyUrl':'http://127.0.0.1:18765/','legacySameServerUrl':'http://127.0.0.1:18768/legacy/','previousSource':previous,'gameMapUnchanged':True,'scope':'editor-only; user controls final placements','sceneSha256':sha(destination/'public/scene.json'),'source':str(ART),'reports':str(REPORT),'verification':'Project/tools/town-editor-reference-axis-test.cjs','sourceFiles':{rel:sha(destination/rel) for rel in ['public/app.js','public/grid.js','public/index.html','public/style.css','public/scene.json','server.py']},'launcherSha256':sha(EDITOR/'start-editor.ps1'),'portChangeReason':'Automatic review rejected stopping the old service; preserve it and serve the new version independently'}
    save(destination/'registration.json',registration);save(EDITOR/'registration.json',registration);save(ART/'registration.json',registration)
    verify(destination)

def installed():
    target=EDITOR/'versions'/REV
    if read(target/'public/scene.json').get('sourceRevision') in ['town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        import importlib.util
        spec=importlib.util.spec_from_file_location('town_plot',ROOT/'tools/town-plot-building-style.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    if read(target/'public/scene.json').get('sourceRevision')=='town-service-districts-20261113':
        import importlib.util
        spec=importlib.util.spec_from_file_location('town_service',ROOT/'tools/town-service-districts.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    if read(target/'public/scene.json').get('sourceRevision') in ['town-editor-footprint-centered-20261113','town-editor-harmonious-layout-20261113']:
        import importlib.util
        spec=importlib.util.spec_from_file_location('current_town_editor',ROOT/'tools/town-editor-footprint-centered.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    verify(target)

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'build']()

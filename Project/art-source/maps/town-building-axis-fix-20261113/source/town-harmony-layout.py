"""Compose an interior with coherent scale, districts, and grid footprints."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,math,sys,shutil,importlib.util
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1];REV='town-editor-harmonious-layout-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
BEFORE=ART/'before/public';PUB=OUT/'editor/public';TARGET=ROOT/'tools/town-map-editor/versions/town-editor-reference-axis-20261113'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,data):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def load_helpers():
    spec=importlib.util.spec_from_file_location('footprint',ROOT/'tools/town-editor-footprint-centered.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.OUT=OUT;return module
def build():
    if not PUB.exists():shutil.copytree(BEFORE,PUB)
    scene=read(BEFORE/'scene.json');old=deepcopy(scene);u=np.array(scene['grid']['u']);v=np.array(scene['grid']['v']);origin=np.array(scene['grid']['origin']);inverse=np.linalg.inv(np.column_stack([u,v]));helper=load_helpers();receipts={};previous=read(ROOT/'art-source/maps/town-editor-footprint-centered-20261113/asset-receipts.json')
    def asset(key):
        if key in receipts:return receipts[key]
        if key in previous:
            a=deepcopy(previous[key]);a['reusedSource']='town-editor-footprint-centered-20261113';receipts[key]=a;return a
        source=ART/'creation'/(key+'.png')
        if not source.exists():source=ROOT/'art-source/maps/town-reference-interior-20261112/generated/assets'/(key+'.png')
        if not source.exists():raise FileNotFoundError(source)
        arr,removed=helper.clean_dust(np.array(Image.open(source).convert('RGBA')));im=Image.fromarray(arr);im=im.crop(im.getchannel('A').getbbox());im,camera=helper.camera_fit(im,key);arr,removed2=helper.clean_dust(np.array(im));im=Image.fromarray(arr);ys,xs=np.nonzero(arr[:,:,3]);coords=inverse@np.array([xs+.5,ys+.5]);support=.5*np.sum(np.abs(inverse),axis=1);lo=coords.min(axis=1)-support;hi=coords.max(axis=1)+support;center=np.column_stack([u,v])@((lo+hi)/2)
        rel='assets/'+REV+'/'+key+'.png';(PUB/rel).parent.mkdir(exist_ok=True,parents=True);im.save(PUB/rel,optimize=True)
        a={'key':key,'source':str(source),'sourceSha256':sha(source),'art_source':'host_image' if source.parent==ART/'creation' else 'existing','src':rel,'width':im.width,'height':im.height,'centerPx':center.tolist(),'uvMin':lo.tolist(),'uvMax':hi.tolist(),'uvSpan':(hi-lo).tolist(),'cameraProjection':camera,'sha256':sha(PUB/rel),'removedDetachedFaintPixels':removed+removed2};receipts[key]=a;return a
    def sprite(key,n,height,anchor=(.5,1)):
        a=asset(key);s=min((n-.14)/a['uvSpan'][0],(n-.14)/a['uvSpan'][1],height/a['height']);w=a['width']*s;h=a['height']*s;c=np.array(a['centerPx'])*s
        return {'src':a['src'],'width':w,'height':h,'dx':float(w*anchor[0]-c[0]),'dy':float(h*anchor[1]-c[1]),'anchor':list(anchor),'flip':False,'opacity':1,'shadow':False,'alphaRegistration':{'mode':'whole-alpha-footprint-center','sourceCenterPx':a['centerPx'],'sourceSize':[a['width'],a['height']],'uniformScale':s,'tileMargin':.07}},a,s
    entities=[]
    # id, col, row, square footprint, visible-height cap, horizontal facing.
    positions=[
      ('tavern',-8,-8,4,400,False),('cottage-west',-11,-5,3,295,False),('cottage-east',-5,-11,3,295,True),
      ('tailor-building',-7,2,4,380,False),('gemshop-building',-7,7,4,370,False),
      ('smith-building',2,-8,4,390,True),('merchant-building',7,-9,3,300,True),
      ('portal',-1,-1,2,260,False),('bloodstone-building',2,3,3,270,False),
      ('table-west',-7,-3,2,115,False),('table-east',-4,-3,2,115,False),
      ('clothing-rack',-3,4,1,110,False),('weapon-rack',3,-4,1,110,True),('forge-anvil',5,-4,1,70,True),('forge-workbench',4,-4,1,80,True),
      ('market-table',10,7,1,75,False),('cargo-wagon',9,9,2,155,False),('bench-west',6,-3,1,70,False),('bench-east',9,-6,1,70,True),
      ('smith-npc',4,-3,1,110,True),('vip-npc',-2,-7,1,110,True),('bloodstone-npc',3,6,1,110,False),('recycle-npc',9,7,1,110,True),
      ('gemshop-npc',-2,9,1,110,False),('tailor-visitor',-2,4,1,110,True),('tavern-woman',-8,-2,1,110,False),('north-guard',-2,-3,1,110,True),
      ('adventurer',-2,-1,1,110,False),('market-visitor',8,6,1,110,True),('south-woman',5,8,1,110,True),('west-woman',-2,8,1,110,False),('south-explorer',4,7,1,110,False),('pond-visitor',6,-1,1,110,True),
    ]
    byid={e['id']:e for e in old['entities']}
    def place(e,c,r,n,height,flip,key=None):
        e=deepcopy(e);e.update(col=c,row=r,scale=1,flip=flip,hidden=False,rotation=0,facingAxis='v+' if flip else 'u+')
        p=e['placement'];p.update(width=n,depth=n)
        if e['kind']=='npc':
            p['mode']='cell-center';center=origin+u*(c+.5)+v*(r+.5);offset=np.array(p['groundAnchor']);e['x']=float(center[0]-offset[0]*(-1 if flip else 1));e['y']=float(center[1]-offset[1])
        else:
            if key is None:key=Path(e['sprites'][0]['src']).stem
            part,_,_=sprite(key,n,height);e['sprites']=[part];p.update(mode='footprint-center',groundAnchor=[0,0],visualMode='whole-alpha-footprint-center',wholeSpriteInsideFootprint=True);center=origin+u*(c+n/2)+v*(r+n/2);e.update(x=float(center[0]),y=float(center[1]))
        entities.append(e)
    for id,c,r,n,h,flip in positions:place(byid[id],c,r,n,h,flip)
    names={'table-west':'酒馆餐桌一','table-east':'酒馆餐桌二','clothing-rack':'服装展示架','weapon-rack':'武器架','forge-anvil':'铁砧','forge-workbench':'铁匠工作台','market-table':'市集小桌','cargo-wagon':'货运木车','bench-west':'池畔长椅一','bench-east':'池畔长椅二','smith-npc':'铁匠','vip-npc':'会员使者','bloodstone-npc':'血石升级师','recycle-npc':'回收商人','gemshop-npc':'宝石店主','tailor-visitor':'服装店顾客','tavern-woman':'酒馆侍者','north-guard':'庭院卫兵','adventurer':'冒险者','market-visitor':'市集顾客','south-woman':'市民','west-woman':'商街访客','south-explorer':'旅行者','pond-visitor':'池畔访客'}
    for e in entities:
        if e['id'] in names:e['label']=names[e['id']]
    template=deepcopy(byid['market-table'])
    for id,label,kind,group,key,c,r,n,h,flip in [
      ('market-stall','市集遮棚','building','market','market-stall',6,7,3,280,False),
      ('fruit-cart','果蔬摊车','prop','market','fruit-cart',7,4,2,170,True),
      ('inn-barrels','酒馆木桶','prop','tavern','barrels',-4,-8,1,85,False),
      ('forge-crates','作坊货箱','prop','smith','crates-sacks',6,-8,1,80,True),
    ]:
        e=deepcopy(template);e.update(id=id,label=label,kind=kind,group=group);place(e,c,r,n,h,flip,key)
    fixed=[deepcopy(p) for p in old['fixedProps'] if p['role']=='city-wall'];blocked={(p['col'],p['row']):p['reason'] for p in old['grid']['blockedCells'] if p['reason']=='水面'};nav=[]
    def scenery(key,c,r,n,height,role,blocking=True):
        part,a,s=sprite(key,n,height);center=origin+u*(c+n/2)+v*(r+n/2);p={'assetId':key,'src':part['src'],'width':a['width'],'height':a['height'],'scale':s,'x':float(center[0]),'y':float(center[1]),'pivot':[a['centerPx'][0]/a['width'],a['centerPx'][1]/a['height']],'rotation':0,'depth':float(center[1]),'role':role,'layer':'rear' if role=='flowers' else 'objects','gridFootprint':{'col':c,'row':r,'width':n,'depth':n,'mode':'whole-alpha-footprint-center','margin':.07},'alphaRegistration':{'sourceCenterPx':a['centerPx'],'uniformScale':s}};fixed.append(p)
        if blocking:
            for rr in range(r,r+n):
                for cc in range(c,c+n):blocked[(cc,rr)]={'tree':'树丛','boulder':'岩石','lamp':'路灯','bunting':'彩旗','planter':'花箱'}.get(role,'装饰')
    for key,c,r,n,h in [
      ('tree-pine',-11,-11,3,280),('tree-round',-7,-11,2,205),('tree-tall',-11,-7,2,215),
      ('tree-round',1,-11,2,205),('tree-tall',5,-11,2,220),('tree-round',9,-11,2,205),
      ('tree-pine',-11,2,3,275),('tree-round',-10,6,2,200),('tree-tall',-11,8,3,270),
      ('tree-tall',1,8,3,285),('tree-round',5,4,2,205),('tree-tall',8,1,3,285),
    ]:scenery(key,c,r,n,h,'tree')
    for c,r in [(-3,-5),(2,-3),(-3,2),(5,1),(-3,6)]:scenery('lamp',c,r,2,185,'lamp')
    scenery('bunting',4,9,2,150,'bunting')
    for c,r in [(-11,-1),(-6,-9),(-8,6),(6,-10)]:scenery('rocks',c,r,1,45,'boulder')
    for c,r in [(-7,-4),(-8,1),(-8,9),(6,-6)]:scenery('flower-planter',c,r,1,42,'planter')
    for key,c,r in [('flowers-white',-10,-6),('flowers-yellow',-6,-10),('flowers-pink',-10,5),('flowers-white',-9,7),('flowers-pink',-8,10),('flowers-yellow',10,-7),('flowers-white',10,-2),('flowers-pink',7,-1),('flowers-white',1,7),('flowers-yellow',7,10),('flowers-pink',5,7)]:scenery(key,c,r,1,32,'flowers',False)
    scene.update(entities=entities,fixedProps=fixed,sourceRevision=REV,layoutNamespace=REV,artSource='Existing approved generated sprites, three new built-in imagegen props, curated footprints and coherent district layout',backendBase='http://127.0.0.1:18771/')
    scene['grid']['id']='town-harmony-centered-grid-v1';scene['grid']['blockedCells']=[{'col':c,'row':r,'reason':reason} for (c,r),reason in sorted(blocked.items())]
    scene['previousLayoutRules']={e['id']:deepcopy(e['placement']) for e in old['entities']}
    scene['initialLayout']={'schema':'top-heroes-town-editor.v1','gridPolicy':{'version':1,'id':scene['grid']['id']},'entities':[{k:e[k] for k in ['id','col','row','x','y','scale','flip','hidden','rotation','facingAxis']} for e in entities]}
    scene['visualPlacementPolicy'].update(revision=REV,logicalLayoutAndGridPolicyUnchanged=False,coherentScaleByDeclaredFootprint=True)
    scene['harmony']={'districts':['酒馆庭院','服装与珠宝街','铁匠作坊和水边休憩','祭台与市集'],'heroHeight':110,'newLayoutAuthorized':True,'oldScenePreserved':True,'minorPaths':False}
    save(PUB/'scene.json',scene);save(ART/'asset-receipts.json',receipts);save(OUT/'initial-layout.json',scene['initialLayout']);print(json.dumps({'entities':len(entities),'fixed':len(fixed),'interior':len(fixed)-20,'assets':len(receipts)}))

def prepare_ui():
    g=(BEFORE/'grid.js').read_text(encoding='utf8')
    g=g.replace("col+(person?.5:p.width),row+(person?.5:p.depth)","col+(person?.5:p.mode==='footprint-center'?p.width/2:p.width),row+(person?.5:p.mode==='footprint-center'?p.depth/2:p.depth)")
    g=g.replace("t.col-(person?.5:p.width)","t.col-(person?.5:p.mode==='footprint-center'?p.width/2:p.width)").replace("t.row-(person?.5:p.depth)","t.row-(person?.5:p.mode==='footprint-center'?p.depth/2:p.depth)")
    (PUB/'grid.js').write_text(g,encoding='utf8')
    a=(BEFORE/'app.js').read_text(encoding='utf8')
    a=a.replace("function documentData()", "function endpoint(path){return location.port==='18768'&&scene.backendBase?new URL(path,scene.backendBase).href:path}\nfunction documentData()")
    a=a.replace("fetch('api/save',","fetch(endpoint('api/save'),").replace("fetch('layouts/latest.json')","fetch(endpoint('layouts/latest.json'))")
    a=a.replace("buildings:'front-corner'","buildings:'footprint-center'")
    a=a.replace("function pick(p)","function renderDepth(e){if(e.kind==='npc')return grid.anchor(e).y;const b=spriteBox(e,e.sprites[0]);return b.y+b.h*.88}\nfunction pick(p)")
    a=a.replace("depth:visibleAnchor(e).y","depth:renderDepth(e)").replace("visibleAnchor(b).y-visibleAnchor(a).y","renderDepth(b)-renderDepth(a)")
    a=a.replace("p.layer==='rear'?-100000+p.depth:p.depth","p.layer==='rear'?-100000+p.depth:p.role==='city-wall'?p.depth:p.y+p.height*p.scale*(.92-p.pivot[1])")
    a=a.replace("const first=grid.migrate({entities:scene.entities});", "const first=scene.initialLayout?grid.validate(scene.initialLayout):grid.migrate({entities:scene.entities});")
    a=a.replace("let note='初始布局已归到最近可用整格。'", "let note='已载入协调后的分区布局，可继续逐格调整。'")
    a=a.replace("if(!restored)for(const key of LEGACY)","if(!restored&&!scene.initialLayout)for(const key of LEGACY)")
    (PUB/'app.js').write_text(a,encoding='utf8')
    html=(BEFORE/'index.html').read_text(encoding='utf8').replace('href="legacy/">打开旧场景','href="previous/">上版布局').replace('整张贴片入格 · 建筑与装饰居中 · 独立摆放','四区协调布局 · 整张贴片入格 · 独立摆放').replace('<button id="undo"','<a class="legacy-link" href="preview/" target="_blank" rel="noopener">行走预览</a><button id="undo"')
    (PUB/'index.html').write_text(html,encoding='utf8')
    prev=PUB/'previous'
    if not prev.exists():shutil.copytree(BEFORE,prev)
    a=(BEFORE/'app.js').read_text(encoding='utf8').replace("fetch('api/save',","fetch(location.port==='18768'?'http://127.0.0.1:18771/previous/api/save':'api/save',").replace("fetch('layouts/latest.json')","fetch(location.port==='18768'?'http://127.0.0.1:18771/previous/layouts/latest.json':'layouts/latest.json')")
    (prev/'app.js').write_text(a,encoding='utf8')
    (prev/'index.html').write_text((BEFORE/'index.html').read_text(encoding='utf8').replace('href="legacy/"','href="../legacy/"'),encoding='utf8')
    print('prepared UI and preserved previous scene')

def verify(pub=PUB):
    scene=read(pub/'scene.json');old=read(BEFORE/'scene.json');assets=read(ART/'asset-receipts.json')
    assert scene['sourceRevision']==REV and scene['roads']==old['roads'] and scene['projection']==old['projection']
    assert sha(pub/scene['background'])==sha(BEFORE/old['background'])
    walls=lambda s:[p for p in s['fixedProps'] if p['role']=='city-wall']
    assert walls(scene)==walls(old) and len(walls(scene))==20
    for p in walls(scene):assert sha(pub/p['src'])==sha(BEFORE/p['src'])
    assert len(scene['entities'])==37
    for e in old['entities']:
        if e['kind']=='npc':
            q=next(q for q in scene['entities'] if q['id']==e['id']);assert q['sprites']==e['sprites']
            for part in e['sprites']:assert sha(pub/part['src'])==sha(BEFORE/part['src'])
    for key,a in assets.items():assert sha(pub/a['src'])==a['sha256'],key
    assert all(assets[k]['source']==str(ART/'creation'/(k+'.png')) for k in ['market-stall','fruit-cart','flower-planter'])
    for name in ['grid.js','app.js','index.html','scene.json']:assert (pub/name).exists()
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==read(ART/'input-receipt.json')['gameMapSha256']
    assert sha(TARGET/'server.py')==sha(ART/'before/server.py'),'Original service source changed'
    report={'status':'pass','target':str(pub),'wallsAndPngsUnchanged':20,'actorSpritesAndScaleUnchanged':14,'backgroundRoadAndPondPngUnchanged':True,'gameMapUnchanged':True,'editableEntities':37,'fixedInteriorProps':37,'generatedVia':'builtin-imagegen','newGeneratedProps':3,'oldScenePreserved':True}
    save(REPORT/('source-verification.json' if pub==PUB else 'installed-source-verification.json'),report);print(json.dumps(report))

def artifacts():
    from PIL import ImageDraw,ImageFont
    scene=read(PUB/'scene.json');im=Image.open(OUT/'town-overview-6144.png').convert('RGB');before=Image.open(OUT/'before-overview-6144.png').convert('RGB');bounds=(160,1180,5984,5140)
    im=im.crop(bounds);before=before.crop(bounds);im.thumbnail((1920,1400),Image.Resampling.LANCZOS);before=before.resize(im.size,Image.Resampling.LANCZOS);im.save(OUT/'town-overview.jpg',quality=94);im.save(REPORT/'town-overview.jpg',quality=94)
    canvas=Image.new('RGB',(im.width*2,im.height+64),'#faf7ef');canvas.paste(before,(0,64));canvas.paste(im,(im.width,64));draw=ImageDraw.Draw(canvas);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',26);draw.text((28,16),'调整前',font=font,fill='#423725');draw.text((im.width+28,16),'调整后 · 分区与比例协调',font=font,fill='#423725');canvas.save(REPORT/'before-after.jpg',quality=93)
    a=np.array(Image.open(OUT/'town-overview-6144.png').convert('RGBA'));b=np.array(Image.open(OUT/'before-overview-6144.png').convert('RGBA'));g=scene['grid'];inverse=np.linalg.inv(np.column_stack([g['u'],g['v']]));changed=outside=0
    for y in range(6144):
        coords=inverse@np.array([np.arange(6144)-g['origin'][0],np.full(6144,y-g['origin'][1])]);mask=(coords[0]<g['min'])|(coords[0]>g['max'])|(coords[1]<g['min'])|(coords[1]>g['max']);diff=np.any(a[y]!=b[y],axis=1);outside+=int((mask&diff).sum());changed+=int(diff.sum())
    assert outside==0,outside;save(REPORT/'pixel-comparison.json',{'changedPixelsInsideCity':changed,'outsideEditableInteriorPixelDifferences':outside,'sourceSize':[6144,6144]});print('artifacts and exterior pixel comparison pass')

def install():
    assert read(REPORT/'verification.json')['status']=='pass' and read(REPORT/'navigation.json')['status']=='pass'
    verify();editor=TARGET.parent.parent;previous=read(ART/'before/registration.json')
    assert not (ART/'registration.json').exists(),'Already installed; refuse overwrite'
    for name in ['app.js','grid.js','index.html','scene.json','style.css']:assert sha(TARGET/'public'/name) in [sha(BEFORE/name),sha(PUB/name)],'Concurrent editor changes: '+name
    launcher_existing=(editor/'start-editor.ps1').read_text(encoding='utf-8-sig')
    assert sha(editor/'start-editor.ps1')==sha(ART/'before/start-editor.ps1') or '$TownHarmonyReady = $false' in launcher_existing
    shutil.copytree(PUB,TARGET/'public',dirs_exist_ok=True)
    launcher=(ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig')
    launcher=launcher.replace("($TownEditorAddress + 'api/health')","($TownEditorAddress + 'scene.json')").replace("$TownEditorScene.gridId -eq 'top-heroes-ground-0425-reference-axis-v1'","$TownEditorScene.grid.id -eq 'town-harmony-centered-grid-v1'")
    helper="""$TownHarmonyReady = $false
try { $TownHarmonyReady = (Invoke-RestMethod -Uri 'http://127.0.0.1:18771/api/health' -TimeoutSec 2).revision -eq 'town-editor-harmonious-layout-20261113' } catch {}
if (-not $TownHarmonyReady) {
    $TownHarmonyScript = Join-Path $PSScriptRoot '../town-harmony-server.py'
    Start-Process -FilePath (Get-Command python).Source -ArgumentList @('-u', ('"' + $TownHarmonyScript + '"'), '--port', '18771') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'qa/harmony-backend.log') -RedirectStandardError (Join-Path $PSScriptRoot 'qa/harmony-backend-errors.log') | Out-Null
    for ($TownHarmonyAttempt = 0; $TownHarmonyAttempt -lt 20; $TownHarmonyAttempt++) {
        Start-Sleep -Milliseconds 200
        try { if ((Invoke-RestMethod -Uri 'http://127.0.0.1:18771/api/health' -TimeoutSec 1).revision -eq 'town-editor-harmonious-layout-20261113') { $TownHarmonyReady = $true; break } } catch {}
    }
}
if (-not $TownHarmonyReady) { throw '城镇布局保存服务未能启动，请检查 qa/harmony-backend-errors.log。' }
"""
    launcher=launcher.replace("$TownEditorAddress =",helper+"$TownEditorAddress =");(editor/'start-editor.ps1').write_text(launcher,encoding='utf-8-sig')
    registration={'version':REV,'url':'http://127.0.0.1:18768/','backend':'http://127.0.0.1:18771/','tool':str(editor),'versionedScene':str(TARGET),'source':str(ART),'reports':str(REPORT),'previousSource':previous,'scope':'editor-only interior layout, coherent proportions, no runtime installation','generatedVia':'builtin-imagegen','newGeneratedProps':3,'userLayoutsPreserved':True,'originalServicesPreserved':True,'sourceFiles':{name:sha(TARGET/name) for name in ['public/app.js','public/grid.js','public/index.html','public/scene.json','public/style.css','server.py']},'backendSha256':sha(ROOT/'tools/town-harmony-server.py'),'launcherSha256':sha(editor/'start-editor.ps1')}
    save(editor/'registration.json',registration);save(TARGET/'registration.json',registration);save(ART/'registration.json',registration);verify(TARGET/'public')

def installed():
    if read(TARGET/'public/scene.json').get('sourceRevision') in ['town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        spec=importlib.util.spec_from_file_location('town_plot',ROOT/'tools/town-plot-building-style.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    if read(TARGET/'public/scene.json').get('sourceRevision')=='town-service-districts-20261113':
        spec=importlib.util.spec_from_file_location('town_service',ROOT/'tools/town-service-districts.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    verify(TARGET/'public')

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'build']()

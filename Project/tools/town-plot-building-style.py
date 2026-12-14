"""Native-style houses on full grid parcels; preserves the user's latest layout."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,importlib.util,math
import numpy as np
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parents[1];REV='town-plot-building-style-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;EDITOR=ROOT/'tools/town-map-editor';TARGET=EDITOR/'versions/town-editor-reference-axis-20261113/public';PUB=OUT/'editor/public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def module(name,file):s=importlib.util.spec_from_file_location(name,file);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def build():
    if not PUB.exists():shutil.copytree(ART/'before/public',PUB)
    old=read(ART/'before/public/scene.json');s=deepcopy(old);user=read(ART/'references/latest-user-layout-17.json');module('backend',ROOT/'tools/town-harmony-server.py').validate(user,old);g=s['grid'];M=np.column_stack([g['u'],g['v']]);inv=np.linalg.inv(M);origin=np.array(g['origin']);helper=module('footprint',ROOT/'tools/town-editor-footprint-centered.py');helper.OUT=OUT;receipts={}
    def asset(key):
        source=ART/'creation'/(key+'.png');assert source.exists(),source
        arr,removed=helper.clean_dust(np.array(Image.open(source).convert('RGBA')));im=Image.fromarray(arr);crop=im.getchannel('A').getbbox();assert crop;im=im.crop(crop)
        try:im,camera=helper.camera_fit(im,key)
        except AssertionError as error:
            failed_key,dy,shear=error.args[0];assert failed_key==key and 1.6<=dy<1.7 and abs(shear)<.3
            axes=module('axes',ROOT/'tools/town-editor-footprint-axes.py').inspect(OUT/'axis-analysis'/(key+'.png'));corners=np.array([[0,0],[im.width,0],[0,im.height],[im.width,im.height]],dtype=float);yy=corners[:,0]*shear+corners[:,1]*dy;low=math.floor(yy.min())-3;high=math.ceil(yy.max())+3
            im=im.convert('RGBa').transform((im.width,high-low),Image.Transform.AFFINE,(1,0,0,-shear/dy,1/dy,low/dy),Image.Resampling.BICUBIC).convert('RGBA');clean,_=helper.clean_dust(np.array(im));im=Image.fromarray(clean);im=im.crop(im.getchannel('A').getbbox());camera={'mode':'orthographic-grid-camera','matrix':[1,shear,0,dy],'sourceAnglesDeg':axes['anglesDeg'],'targetAxisSlope':g['u'][1]/g['u'][0],'verticalEdgesRemainVertical':True,'extendedCalibrationLimit':1.7}
        im=ImageOps.expand(im,3,fill=(0,0,0,0));arr=np.array(im);ys,xs=np.nonzero(arr[:,:,3]);uv=inv@np.array([xs+.5,ys+.5]);support=.5*np.sum(abs(inv),axis=1);lo=uv.min(axis=1)-support;hi=uv.max(axis=1)+support;center=M@((lo+hi)/2)
        rel='assets/'+REV+'/'+key+'.png';(PUB/rel).parent.mkdir(parents=True,exist_ok=True);im.save(PUB/rel,optimize=True)
        opaque=arr[:,:,3]>128;oy,ox=np.nonzero(opaque);foot_y=int(oy.max());foot_x=float(np.median(ox[oy>=foot_y-max(2,im.height*.025)]))
        a={'key':key,'source':str(source),'sourceSha256':sha(source),'src':rel,'sha256':sha(PUB/rel),'art_source':'host_image','route':'builtin-imagegen','width':im.width,'height':im.height,'centerPx':center.tolist(),'uvMin':lo.tolist(),'uvMax':hi.tolist(),'uvSpan':(hi-lo).tolist(),'footPx':[foot_x,foot_y],'crop':list(crop),'cameraProjection':camera,'transparentPadding':3,'removedDetachedFaintPixels':removed};receipts[key]=a;return a
    base=asset('ground-parcel');bindings={'smith-building':('forge-house-u',3),'tailor-building':('tailor-house-u',3),'gemshop-building':('jeweller-house-u',3),'cottage-west':('membership-house-u',2),'merchant-building':('recycle-house-u',2),'cottage-east':('bloodstone-house-u',2)};byuser={e['id']:e for e in user['entities']}
    for e in s['entities']:
        q=byuser[e['id']]
        for k in ['col','row','x','y','flip','hidden','rotation','facingAxis']:e[k]=q[k]
        if e['id'] not in bindings:continue
        key,n=bindings[e['id']];a=asset(key);oldp=deepcopy(e['placement']);assert oldp['width']==n+1
        bs=min((n-.025)/base['uvSpan'][0],(n-.025)/base['uvSpan'][1]);bw=base['width']*bs;bh=base['height']*bs
        ground={'src':base['src'],'width':bw,'height':bh,'dx':float((base['width']/2-base['centerPx'][0])*bs),'dy':float((base['height']-base['centerPx'][1])*bs),'anchor':[.5,1],'flip':False,'opacity':1,'shadow':False,'layer':'ground','groundCoverageTiles':[(x*bs) for x in base['uvSpan']]}
        max_h=390 if n==3 else 290;max_w=n*2*g['u'][0]*.78;scale=min(max_h/a['height'],max_w/a['width']);dy=110 if n==3 else 75
        body={'src':a['src'],'width':a['width']*scale,'height':a['height']*scale,'dx':float((a['width']/2-a['footPx'][0])*scale),'dy':float((a['height']-a['footPx'][1])*scale+dy),'anchor':[.5,1],'flip':False,'opacity':1,'shadow':False,'layer':'building','uniformScale':scale}
        e['sprites']=[ground,body];e.update(groundBuilding=True,buildingGroundDy=dy,groundCollision={'width':2.18 if n==3 else 1.4,'depth':2.18 if n==3 else 1.4,'offset':[-.4,-.4] if n==3 else [-.2,-.2]})
        e['placement'].update(width=n,depth=n,mode='footprint-center',groundAnchor=[0,0],visualMode='ground-parcel-footprint',wholeSpriteInsideFootprint=False)
        e['col']+=1;e['row']+=1;pos=origin+M@np.array([e['col']+n/2,e['row']+n/2]);e.update(x=float(pos[0]),y=float(pos[1]))
        receipts[key].update(displaySize=[body['width'],body['height']],uniformDisplayScale=scale,declaredGroundTiles=n,groundParcelCoverage=ground['groundCoverageTiles'],groundRootDy=dy)
    s.update(sourceRevision=REV,buildingStyleRevision=REV,layoutNamespace=REV,previousLayoutNamespace=old['layoutNamespace'],previousStyleModel={'grid':old['grid'],'entities':old['entities'],'directionPolicy':old['directionPolicy']},artSource='Built-in imagegen: six broad native-inspired houses and a hand-painted grid-edge ground parcel; original NPCs and nature retained')
    s['visualPlacementPolicy'].update(revision=REV,mode='ground-aligned-buildings-whole-alpha-other-props',allVisiblePixelsContained=False,buildingFootprint='ground-parcel',roofHeightProjectsNaturally=True,otherPropsWholeAlphaInside=True)
    s['initialLayout']={'schema':'top-heroes-town-editor.v1','gridPolicy':{'version':1,'id':g['id'],'allowOccupiedPlacement':True},'map':{'buildingStyleRevision':REV,'presentationRevision':s['presentationRevision']},'entities':[{k:e[k] for k in ['id','col','row','x','y','scale','flip','hidden','rotation','facingAxis']} for e in s['entities']]}
    save(PUB/'scene.json',s);save(ART/'asset-receipts.json',receipts);save(OUT/'town-layout.json',s['initialLayout']);print(json.dumps({'houses':6,'newAssets':7,'largeGroundTiles':3,'smallGroundTiles':2,'latestSavedLayout':user.get('savedAt')}))
def ui():
    a=(ART/'before/public/app.js').read_text(encoding='utf8')
    a=a.replace('presentationRevision:scene.presentationRevision,','presentationRevision:scene.presentationRevision,buildingStyleRevision:scene.buildingStyleRevision,')
    a=a.replace("p.mode==='cell-center'?'占地 1 × 1 格 · 脚下位于格子中心':","p.visualMode==='ground-parcel-footprint'?'占地 '+p.width+' × '+p.depth+' 格 · 台基贴格边，屋顶保留自然高度':p.mode==='cell-center'?'占地 1 × 1 格 · 脚下位于格子中心':")
    a=a.replace('e.sprites.find(p=>!p.shadow)','e.sprites.find(p=>!p.shadow&&p.layer!==\'ground\')').replace('if(part.shadow)continue;','if(part.shadow||part.layer===\'ground\')continue;')
    a=a.replace("function renderDepth(e){","function renderDepth(e){if(e.groundBuilding)return e.y+e.buildingGroundDy;")
    a=a.replace("depth:e.depthPerSprite?e.y+p.groundDepthDy:renderDepth(e)","layer:p.layer||'object',depth:p.layer==='ground'?-1000000000+e.y:e.depthPerSprite?e.y+p.groundDepthDy:renderDepth(e)")
    a=a.replace('center:visibleAnchor(e),sprites:',"center:visibleAnchor(e),groundFootprint:e.groundBuilding?{col:e.col,row:e.row,width:e.placement.width,depth:e.placement.depth}:null,sprites:")
    live=" const live=state.entities.filter(e=>!e.hidden).map(e=>entity(e.id));\n";assert a.count(live)==1;a=a.replace(live,'');a=a.replace(" if(overlays&&$('show-grid').checked)drawGrid(context);",live+" for(const e of live)for(const p of e.sprites.filter(p=>p.layer==='ground'))sprite(context,e,p);\n if(overlays&&$('show-grid').checked)drawGrid(context);")
    a=a.replace('obj.part?[obj.part]:obj.entity.sprites','obj.part?[obj.part]:obj.entity.sprites.filter(p=>p.layer!==\'ground\')')
    start=a.index('function pick(p)');end=a.index('\n',start);pick=a[start:end];assert pick.endswith('return null}');a=a[:start]+pick[:-len('return null}')]+"return pickGround(p)}"+a[end:]
    helper="""function pickGround(p){for(const e of state.entities.filter(e=>!e.hidden).map(e=>entity(e.id)).sort((a,b)=>b.y-a.y)){for(const part of e.sprites.filter(p=>p.layer==='ground')){const b=spriteBox(e,part);if(p.x<b.x||p.x>b.x+b.w||p.y<b.y||p.y>b.y+b.h)continue;const a=alpha.get(part.src),u=(p.x-b.x)/b.w,v=(p.y-b.y)/b.h,x=Math.min(a.w-1,Math.max(0,Math.floor((b.flip?1-u:u)*a.w))),y=Math.min(a.h-1,Math.max(0,Math.floor(v*a.h)));if(a.data[(y*a.w+x)*4+3]>16)return e.id}}return null}
"""
    a=a.replace('function pick(p)',helper+'function pick(p)')
    begin=a.index('function loadLayout(data)');end=a.index("\n$('export-json')",begin)
    a=a[:begin]+"""function loadLayout(data){
 if(data.gridPolicy?.id!==scene.grid.id)throw Error('不是本地图的整格布局');
 if(data.entities?.length===scene.entities.length){
  try{return {...grid.validate(data),migration:[]}}catch(error){if(data.map?.buildingStyleRevision===scene.buildingStyleRevision)throw error}
 }
 let prior;
 if(data.entities?.length===scene.previousStyleModel?.entities.length)prior=TownGrid.model(scene.previousStyleModel).validate(data);
 else if(data.entities?.length===scene.previousGridScene?.entities.length)prior=TownGrid.model(scene.previousGridScene).validate(data);
 else throw Error('物件数量或编号不匹配');
 const previous=new Map(prior.entities.map(e=>[e.id,e]));
 const entities=scene.entities.map(e=>{const q=previous.get(e.id);if(!q)return grid.located(e,e.col,e.row);return grid.located(q,q.col+(e.groundBuilding?1:0),q.row+(e.groundBuilding?1:0))});
 return {...grid.validate({...data,entities}),migration:[{kind:'native-ground-parcel-upgrade'}]};
}"""+a[end:]
    a=a.replace('let restoredPresentation=null;','let restoredPresentation=null,restoredAny=false;')
    a=a.replace('state=grid.validate(doc);','state={entities:loadLayout(doc).entities};restoredAny=true;')
    marker=' // Apply this requested facing correction once'
    restore=""" // Keep the previous editor namespace intact; migrate its latest positions.
 if(!restoredAny&&scene.previousLayoutNamespace){
  let prior=localStorage.getItem('top-heroes-town-layout-'+scene.previousLayoutNamespace);
  if(!prior){try{const r=await fetch(endpoint('previous/layouts/latest.json'));if(r.status===200)prior=await r.text()}catch{}}
  if(prior){try{const doc=JSON.parse(prior),next=loadLayout(doc);state={entities:next.entities};restoredPresentation=doc.map?.presentationRevision;localStorage.setItem(KEY+'-source-layout-backup',prior);note='已沿用你上次摆放的位置，并按新台基归格；原布局保留。'}catch{}}
 }
"""
    assert marker in a;a=a.replace(marker,restore+marker);a=a.replace('已导入上版的服务物件；移除的布景留在原文件，新NPC与院落保留默认位置。','已按新建筑基座归格；人物和篱笆位置保留，原文件不变。')
    (PUB/'app.js').write_text(a,encoding='utf8')
    html=(ART/'before/public/index.html').read_text(encoding='utf8').replace('服务城镇 · 双商店小院 · 独立摆放','石边台基贴格 · 原位换新建筑 · 独立摆放').replace('工作人物与道具整组、建筑和篱笆按占地居中。','工作人物与道具整组；建筑基座贴格边，屋顶保留自然高度。')
    (PUB/'index.html').write_text(html,encoding='utf8')
    prev=PUB/'previous';shutil.copytree(ART/'before/public',prev,dirs_exist_ok=True,ignore=shutil.ignore_patterns('previous','legacy'));ps=read(ART/'before/public/scene.json');ps['backendBase']='http://127.0.0.1:18774/previous/';ps['initialLayout']=read(ART/'references/latest-user-layout-17.json');save(prev/'scene.json',ps)
    (prev/'index.html').write_text((ART/'before/public/index.html').read_text(encoding='utf8').replace('href="previous/">上版布局','href="../legacy/">早期旧场景'),encoding='utf8')
    p=(ART/'before/public/preview/index.html').read_text(encoding='utf8');p=p.replace('function depth(e){','function depth(e){if(e.groundBuilding)return e.y+e.buildingGroundDy;');p=p.replace(" const hero=scene.previewActor", " for(const e of scene.entities.filter(e=>!e.hidden))for(const p of e.sprites.filter(p=>p.layer==='ground'))part(p,e.x,e.y,e.flip);\n const hero=scene.previewActor");p=p.replace('o.sprite?[o.sprite]:o.e.sprites','o.sprite?[o.sprite]:o.e.sprites.filter(p=>p.layer!==\'ground\')');(PUB/'preview/index.html').write_text(p,encoding='utf8')
    print('prepared ground-first rendering and old-layout migration')
def nav():
    base=(ROOT/'art-source/maps/town-service-districts-20261113/before/town-harmony-nav.py').read_text(encoding='utf8')
    marker="    p=e['placement'];n=p['width'];part=e['sprites'][0]"
    replacement="""    if e.get('groundCollision'):
        p=e['placement'];q=e['groundCollision'];c=e['col']+p['width']/2+q['offset'][0]-q['width']/2;r=e['row']+p['depth']/2+q['offset'][1]-q['depth']/2
        obstacles.append((c,r,q['width'],q['depth'],e['id']));colliders.append({'id':e['id'],'kind':'grid-rect','col':c,'row':r,'width':q['width'],'depth':q['depth']});continue
    p=e['placement'];n=p['width'];part=e['sprites'][0]"""
    assert marker in base;base=base.replace(marker,replacement);fake=OUT/'nav-input';(fake/'before').mkdir(parents=True,exist_ok=True);(fake/'before/town-harmony-nav.py').write_text(base,encoding='utf8')
    m=module('service',ROOT/'tools/town-service-districts.py');m.REV=REV;m.ART=fake;m.OUT=OUT;m.REPORT=REPORT;m.PUB=PUB;m.nav()
def verify(pub=PUB):
    s=read(pub/'scene.json');old=read(ART/'before/public/scene.json');latest=read(ART/'references/latest-user-layout-17.json');by={e['id']:e for e in latest['entities']};assets=read(ART/'asset-receipts.json');assert s['sourceRevision']==REV and len(s['entities'])==17 and len(assets)==7
    assert s['fixedProps']==old['fixedProps'] and s['roads']==old['roads'] and s['grid']==old['grid'] and s['grid']['allowOccupiedPlacement'];assert not any(p['role']=='lamp' for p in s['fixedProps'])
    for e in s['entities']:
        q=by[e['id']]
        assert e['flip']==q['flip'] and e['hidden']==q['hidden']
        if e.get('groundBuilding'):
            p=e['placement'];oldp=next(t for t in old['entities'] if t['id']==e['id'])['placement'];assert e['col']+p['width']==q['col']+oldp['width'] and e['row']+p['depth']==q['row']+oldp['depth'];ground=e['sprites'][0];assert ground['layer']=='ground' and min(ground['groundCoverageTiles'])/p['width']>.97 and max(ground['groundCoverageTiles'])<=p['width'];assert e['sprites'][1]['layer']=='building'
        else:
            for k in ['col','row','x','y']:assert e[k]==q[k],(e['id'],k)
    refs={old['background'],*[p['src'] for e in old['entities'] for p in e['sprites']],*[p['src'] for p in old['fixedProps']]}
    for ref in refs:assert sha(pub/ref)==sha(ART/'before/public'/ref)
    for key,a in assets.items():assert sha(pub/a['src'])==a['sha256'] and sha(a['source'])==a['sourceSha256']
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==read(ART/'input.json')['runtimeMapSha256']
    result={'status':'pass','newAssets':7,'newHouses':6,'groundParcelAxisCoverageMin':min(min(e['sprites'][0]['groundCoverageTiles'])/e['placement']['width'] for e in s['entities'] if e.get('groundBuilding')),'npcAndYardPositionsUnchanged':True,'buildingFrontGridCornerPreserved':True,'nativeWallsGroundAndOldPngsUnchanged':True,'lamps':0,'runtimeMapUnchanged':True,'newGroundRuleSupersedesWholeAlphaBuildingRule':True};save(REPORT/('source-verification.json' if pub==PUB else 'installed-source-verification.json'),result);print(json.dumps(result))
def artifacts():
    from PIL import ImageDraw,ImageFont
    im=Image.open(OUT/'town-overview-6144.png').convert('RGB').crop((160,1180,5984,5140));im.thumbnail((1920,1400),Image.Resampling.LANCZOS);im.save(OUT/'town-overview.jpg',quality=94);im.save(REPORT/'town-overview.jpg',quality=94)
    before=Image.open(OUT/'before-overview-6144.png').convert('RGB').crop((160,1180,5984,5140)).resize(im.size,Image.Resampling.LANCZOS);pair=Image.new('RGB',(im.width*2,im.height+64),'#faf7ef');pair.paste(before,(0,64));pair.paste(im,(im.width,64));d=ImageDraw.Draw(pair);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',26);d.text((24,14),'你最新保存的布局 · 改造前',font=font,fill='#493a27');d.text((im.width+24,14),'原位更换建筑 · 石边台基贴格',font=font,fill='#493a27');pair.save(REPORT/'before-after.jpg',quality=93)
def install():
    for name in ['verification.json','walking-verification.json','navigation.json']:assert read(REPORT/name)['status']=='pass'
    verify();assert not (ART/'registration.json').exists()
    for name in ['scene.json','app.js','index.html','grid.js']:assert sha(TARGET/name)==sha(ART/'before/public'/name),'Concurrent editor change: '+name
    assert sha(EDITOR/'start-editor.ps1')==sha(ART/'before/start-editor.ps1')
    shutil.copytree(PUB,TARGET,dirs_exist_ok=True);launcher=(ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig').replace("'town-service-districts-20261113'","'"+REV+"'");(EDITOR/'start-editor.ps1').write_text(launcher,encoding='utf-8-sig')
    previous=read(ART/'before/registration.json');r={'version':REV,'url':'http://127.0.0.1:18768/','backend':'http://127.0.0.1:18774/','tool':str(EDITOR),'versionedScene':str(TARGET.parent),'source':str(ART),'reports':str(REPORT),'previousSource':previous,'scope':'editor-only native-style building parcels; latest user layout retained by grid-front-corner migration','newAssets':7,'newHouses':6,'builtInImagegenOnly':True,'runtimeMapUnchanged':True,'oldCacheAndSavedLayoutPreserved':True,'sourceFiles':{p:sha(TARGET.parent/p) for p in ['public/scene.json','public/app.js','public/grid.js','public/index.html','public/style.css','server.py']},'launcherSha256':sha(EDITOR/'start-editor.ps1'),'backendSha256':sha(ROOT/'tools/town-harmony-server.py')}
    for p in [ART/'registration.json',EDITOR/'registration.json',TARGET.parent/'registration.json']:save(p,r)
    verify(TARGET)
def installed():
    if read(TARGET/'scene.json').get('sourceRevision')=='town-building-axis-fix-20261113':
        module('town_axis_fix',ROOT/'tools/town-building-axis-fix.py').installed();return
    verify(TARGET);r=read(ART/'registration.json')
    for name,digest in r['sourceFiles'].items():assert sha(TARGET.parent/name)==digest,name
    assert sha(EDITOR/'start-editor.ps1')==r['launcherSha256'] and sha(ROOT/'tools/town-harmony-server.py')==r['backendSha256']

def finalize():
    installed()
    reports=['verification.json','walking-verification.json','navigation.json','installed-browser-verification.json','syntax-verification.json']
    for name in reports:assert read(REPORT/name)['status']=='pass',name
    before_sha={str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()}
    if (ART/'before-file-sha256.json').exists():assert read(ART/'before-file-sha256.json')==before_sha
    else:save(ART/'before-file-sha256.json',before_sha)
    s=read(TARGET/'scene.json');g=s['grid'];a=np.array(Image.open(OUT/'before-overview-6144.png').convert('RGBA'));b=np.array(Image.open(OUT/'town-overview-6144.png').convert('RGBA'));assert a.shape==b.shape
    inv=np.linalg.inv(np.column_stack([g['u'],g['v']]));xx=np.arange(a.shape[1])[None,:]+.5-g['origin'][0];changed=outside=protected=0
    for y in range(0,a.shape[0],256):
        yy=np.arange(y,min(y+256,a.shape[0]))[:,None]+.5-g['origin'][1];u=inv[0,0]*xx+inv[0,1]*yy;v=inv[1,0]*xx+inv[1,1]*yy;mask=(u<g['min'])|(u>g['max'])|(v<g['min'])|(v>g['max']);diff=np.any(a[y:y+256]!=b[y:y+256],axis=2);changed+=int(diff.sum());outside+=int((diff&mask).sum());protected+=int(mask.sum())
    assert outside==0,outside
    walls=[p for p in s['fixedProps'] if p['role']=='city-wall'];assert len(walls)==20
    pixel={'status':'pass','compared':'exported 6144 RGBA before/after, no grid or selection overlays','changedPixels':changed,'protectedOutsideGridPixels':protected,'outsideGridRgbaDifferences':outside,'nativeWallSpritesAndPlacementCount':20,'wallPngSha256':{p['src']:sha(TARGET/p['src']) for p in walls},'runtimeMapSha256':sha(ROOT/'assets/resources/data/maps/mengzhong.json')};save(REPORT/'protected-pixels.json',pixel)
    generated_home=Path('D:/Codex/Home/generated_images/01a1d036-1dc7-7730-904e-1d4e39af70d1')
    raw_names={'forge-house-u':'exec-cfb5ca80-0154-4d0d-808d-8b352fc09f1d.png','tailor-house-u':'exec-5695da2c-2372-4434-85ad-201c3997d4c1.png','ground-parcel':'exec-6b2c2dee-fab6-49b6-9962-cf2286b671e0.png','jeweller-house-u':'exec-e25712fe-1756-4723-9188-270c07466f9b.png','membership-house-u':'exec-acc2d6eb-5c99-4a03-95b0-f947dcc2c795.png','recycle-house-u':'exec-3d59af80-c58c-47e4-be57-0f27371b9892.png','bloodstone-house-u':'exec-41d2fb0f-8943-4dd6-9b57-f4af41396d24.png'}
    prompt_by={p['key']:p for p in read(ART/'creation/refined-prompts.json')['jobs']};refs_by={p['key']:p.get('refs',[]) for p in read(ART/'creation/prompts.json')['jobs']};receipts=read(ART/'asset-receipts.json');sources=[];(OUT/'sprites').mkdir(exist_ok=True)
    for key,a in receipts.items():
        raw=generated_home/raw_names[key];assert sha(raw)==a['sourceSha256'];shutil.copyfile(TARGET/a['src'],OUT/'sprites'/(key+'.png'))
        sources.append({'key':key,'accepted':True,'route':'builtin-imagegen','transparentBackground':True,'originalHostOutput':str(raw),'archivedOriginal':a['source'],'sourceSha256':a['sourceSha256'],'finalPng':str(TARGET/a['src']),'finalSha256':a['sha256'],'finalPrompt':prompt_by[key]['prompt'],'declaredReferencePaths':refs_by[key]})
    unused={'forge':'exec-808b8aec-555b-414f-856d-cc7eaa3baf2b.png','tailor':'exec-e3474c3b-4c0b-4b45-bacf-185af64d45ea.png','jeweller':'exec-9f52af2d-aec6-4148-b766-af74449c211c.png'}
    for key,name in unused.items():
        path=ART/'creation'/('unused-alpha-edit-'+key+'.png');assert sha(path)==sha(generated_home/name);sources.append({'key':key+'-alpha-edit','accepted':False,'route':'builtin-imagegen','originalHostOutput':str(generated_home/name),'archivedOriginal':str(path),'sha256':sha(path),'promptRecord':'creation/alpha-edit-prompts.json','reason':'Originals already had transparent exterior; retained original architecture after green-composite verification'})
    save(ART/'generation-receipts.json',{'revision':REV,'route':'builtin-imagegen','apiOrCliFallbackUsed':False,'modelAndPriceReturnedByHost':False,'acceptedAssets':7,'unusedEditOutputs':3,'jobs':sources})
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'before/registration.json'),'scope':'editor-only','generationReceipts':'generation-receipts.json','processingReceipts':'asset-receipts.json','referenceSources':'references/native-sources.json','uploaded37Layout':'references/uploaded-layout-37.json','latest17Layout':'references/latest-user-layout-17.json','latest17LayoutSha256':sha(ART/'references/latest-user-layout-17.json'),'groundBuildingRule':'Base parcel nearly fills declared ground diamond; roof may project up. Supersedes whole-alpha constraint for six houses only. Other props unchanged.','positionMigration':'Six houses 4->3 or 3->2 and col,row+1; front ground corner invariant. Eleven non-house anchors and placement values identical.','previousCacheAndSavesPreserved':True,'protectedPixelsReport':str(REPORT/'protected-pixels.json'),'formalGameMapSha256':pixel['runtimeMapSha256'],'runtimeEconomyOrUserBrowserOperated':False})
    save(REPORT/'qa-history.json',{'resolved':['Cross-language coordinate expectation differed only at ~1e-12; compare canonical JS grid positions','Native preview showed invisible RGB haze; green alpha compositing confirmed clean exterior; original three masters retained, three unused edit outputs archived','Recycle source camera needed vertical coefficient 1.6013; local calibration guard extended to 1.7, original shared helper unchanged','Installed export adds label/kind/group metadata; corrected test to compare editor state, and correct NPC IDs','Old37 import succeeded but test waited for non-migration status text; corrected assertion to match migration message; 14 supported objects transferred, three new entities retained'],'previewConservativeExcludedBoundarySamples':124,'isolatedAreasAtActualRadius':0,'userBrowserOperated':False,'formalLayoutsWritten':False,'creatorBuildRun':False,'reasonNoCreatorBuild':'No runtime game assets or TS were changed; editor JS/Python/backend and independent browser checks cover this change'})
    (ART/'source').mkdir(exist_ok=True)
    for name in ['town-plot-building-style.py','town-plot-building-style-test.cjs','town-plot-walk-test.cjs','town-plot-installed-test.cjs','town-harmony-server.py','town-no-lamps-rightdown.py','town-service-districts.py','town-editor-reference-axis.py','town-editor-footprint-centered.py','town-harmony-layout.py','town-editor-overlap.py']:shutil.copyfile(ROOT/'tools'/name,ART/'source'/name)
    shutil.copyfile(OUT/'navigation-source.py',ART/'source/navigation-source.py')
    detail=Image.open(REPORT/'smith-building-grid.png').convert('RGB').crop((520,285,1180,740));detail.save(REPORT/'building-grid-detail.jpg',quality=95)
    text=f'''# 城镇建筑与石边占地

`{REV}` 已装入原编辑器 http://127.0.0.1:18768/ ，后台仍为18774，无需重启服务；请自行刷新页面加载新图。仅编辑器草稿，正式mengzhong地图和游戏运行资源没有接入本次建筑。

参照本地Top Heroes铁匠铺、牧场与酒馆的石边草地台基、宽实屋身和红瓦木梁，内置imagegen重新生成6屋与1块独立草地石边台基。新屋包括武器强化、服装、饰品、会员、回收、血石小屋。武器/服装/饰品采用3×3，三座小屋2×2。台基与建筑整组移动、翻面、隐藏，台基层先于人物绘制；NPC、工作道具组合、两座左侧篱笆院保持独立。没有灯，武器铺与两名NPC仍朝右下U+。

本次建筑改为“占地看台基，屋顶保留自然高度”，覆盖旧版把整张屋顶也压进菱形的规则；其他人物和装饰的整图规则不变。台基两主轴实际Canvas覆盖至少97.77%，中心误差小于0.000702格，完整透明边留在占地内。生成原图经过透明边清理、预乘插值等比包装和正交相机校准，没有用程序绘制房屋或台基图案。

附件早期37物件JSON留作参考；主场景沿用你03:22 UTC（本地11:22）最新保存的17物件布局。六座房屋占地减一格且逻辑col/row各加一，以保留原前沿地面格角；其他11主体坐标、朝向与隐藏状态逐值保持。旧17缓存/保存自动迁移，新命名空间独立保存，旧缓存和文件保留；37物件JSON仍可导入保留兼容主体，不恢复被你删掉的杂物。整格、允许重叠、禁止自由旋转继续保留。导出包含可见贴片坐标、台基地层与建筑深度。

独立Chrome1440/390/320完成整组实拖、6建筑翻面、NPC/篱笆独立、保存两次重载无重复偏移、导出导入与旧布局隔离；正式地址另以1280/390/320检查加载、只读后端校验和7PNG HTTP SHA。7NPC实际可见像素检查全部完整。实际半径0.54世界单位的24914个可站采样全部连通，11路线每尺寸3081步身体检查通过，包括30条实体篱笆碰撞线。预览额外9像素余量单独排除124个边缘采样，不混称实际半径孤岛。20墙PNG/摆放及原土路和池塘底图保持，6144前后对比城内完整格范围外{protected}像素RGBA差0。

未操作用户正式浏览器、写用户原布局目录或修改正式地图/经济存档；未测实体手机。编辑器改动不运行Creator构建，Python/JavaScript/PowerShell语法与前后端、真实Canvas和行走验证覆盖本次改动。保留不可覆盖before与全部来源链。

## 文件

- 总览：E:/game/outputs/{REV}/town-overview.jpg
- 6144 PNG及布局：E:/game/outputs/{REV}/town-overview-6144.png 与 town-layout.json
- 7个最终透明PNG：E:/game/outputs/{REV}/sprites/
- 原稿和完整提示词：E:/game/Project/art-source/maps/{REV}/creation/
- 每次调用与处理收据：同目录 generation-receipts.json 和 asset-receipts.json
- 前后对照、带格近景和测试：E:/game/Project/reports/{REV}/
- 复核：python tools/town-plot-building-style.py installed；3个同名JS测试分别使用独立18778测试环境或只读18768入口。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(text,encoding='utf8');(OUT/'README.md').write_text(text,encoding='utf8')
    note=f'Project 城镇编辑器当前建筑样式为 `{REV}`：按用户最新布局模仿Top Heroes宽实屋身与石边草地占地，内置imagegen新6屋+1台基，原稿/提示词/10次输出含3未采用透明编辑与处理收据保留，无API/CLI。建筑改为地面台基占满3×3或2×2、屋顶自然向上，覆盖此前整张建筑强压菱形；其他人物装饰整图规则不变。沿用最新17物件保存，六屋减一格且col,row各+1保留原前沿格角，其他11主体逐值不变；台基/屋身一组但分地面与遮挡层，7NPC与两左院篱笆独立。0灯、武器铺与两NPC右下U+、整格与允许重叠保留；20墙PNG/摆放、土路/池塘/正式地图SHA保持，城内完整格外{protected}像素RGBA差0。18768/18774服务沿用无需重启，独立新缓存保存并自动迁移旧17/37布局，旧键/文件与before不可覆盖；未写正式地图或用户布局、操作正式浏览器/存档。独立Chrome1440/390/320实拖翻面/保存重载/导出导入，正式入口1280/390/320/7PNG HTTP SHA与后端只读校验通过error0；6台基Canvas轴覆盖≥97.77%、最小边距.013434格、中心误差≤.000702格；实际半径.54的24914采样全连通、11路线每尺寸3081步/30实体栏通过。额外9px预览排除124边缘点单列，不冒称原生碰撞已安装。Python/JS/PowerShell语法通过，未运行Creator或测实体手机。源/docs/reports/outputs同名，tools/town-plot-building-style.py installed及旧installed转当前；不要用旧整图压缩屋身或旧布局覆盖。\n\n'
    p=ROOT.parent/'AGENTS.md';old=p.read_text(encoding='utf-8-sig')
    if f'Project 城镇编辑器当前建筑样式为 `{REV}`' not in old:p.write_text(note+old,encoding='utf-8-sig')
    save(REPORT/'delivery.json',{'status':'pass','version':REV,'url':'http://127.0.0.1:18768/','reports':reports+['protected-pixels.json'],'builtInImagegenOnly':True,'newAssets':7,'runtimeMapUnchanged':True,'userBrowserOperated':False,'output':str(OUT),'source':str(ART)})
    print(json.dumps({'status':'pass','outsideGridRgbaDifferences':outside,'protectedPixels':protected,'artifacts':str(OUT)}))
if __name__=='__main__':globals()[sys.argv[1]]()

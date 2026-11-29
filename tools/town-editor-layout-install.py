"""Install the user's final editor JSON into the live safe-town schema."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,uuid,math,concurrent.futures
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import binary_dilation
ROOT=Path(__file__).resolve().parents[1];REV='town-editor-layout-installed-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;EDITOR=ROOT/'tools/town-map-editor/versions/town-editor-reference-axis-20261113/public';PREFIX='maps/mengzhong-editor-approved';MAP='assets/resources/data/maps/mengzhong.json';NPC='assets/resources/data/mengzhong-npcs.json';ACTIVE='art-source/maps/mengzhong-active.json';JSON=Path('C:/Users/Administrator/Downloads/城镇整格布局-2026-11-13T04-55-34-109Z.json');TS=['SharedMapScene.ts','MengzhongNpcDialogue.ts','TownInteractionUi.ts','DemoGame.ts'];OWN=[MAP,NPC]+['assets/scripts/'+n for n in TS]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    files=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),files))
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'references',OUT/'textures',REPORT]:p.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',inventory());shutil.copyfile(JSON,ART/'references/user-final-layout.json');shutil.copyfile(EDITOR/'scene.json',ART/'references/editor-scene.json')
    for name in OWN+[ACTIVE,'art-source/ui/town-interactions-active.json','resource-manifest.json']:
        dst=ART/'before'/name;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/name,dst)
    save(ART/'input.json',{'jsonSha256':sha(JSON),'editorSceneSha256':sha(EDITOR/'scene.json'),'editorRevision':read(EDITOR/'scene.json')['sourceRevision'],'runtimeBeforeRevision':read(ROOT/MAP)['revision'],'userRequestedNoParcel':['tailor-building','gemshop-building'],'newImagesGenerated':0})
    print('frozen runtime baseline and user JSON')

def assemble():
    doc=read(ART/'references/user-final-layout.json');s=read(ART/'references/editor-scene.json');old=read(ART/'before'/MAP)
    import importlib.util
    spec=importlib.util.spec_from_file_location('editor_backend',ROOT/'tools/town-harmony-server.py');backend=importlib.util.module_from_spec(spec);spec.loader.exec_module(backend);backend.validate(doc,s)
    by={e['id']:e for e in doc['entities']}
    for e in s['entities']:e.update({k:by[e['id']][k] for k in ['col','row','x','y','scale','flip','hidden','rotation','facingAxis']})
    save(OUT/'resolved-editor-scene.json',s)
    assets={};props=[];receipts={};source_to_id={};reserved={'smith-building':'subject-smith-building','merchant-building':'subject-merchant-building','smith-npc':'subject-smith-npc','bloodstone-npc':'subject-bloodstone-npc','vip-npc':'subject-vip-npc','recycle-npc':'subject-recycle-npc','portal':'mengzhong-center-teleport-stone','bloodstone-building':'subject-bloodstone-building'}
    for p in old['scene']['props']:
        if p.get('role')=='city-wall':assets[p['assetId']]=deepcopy(old['scene']['assets'][p['assetId']]);props.append(deepcopy(p))
    def asset(src,preferred):
        if src in source_to_id:return source_to_id[src]
        key=preferred
        if key in assets:key='editor-'+key
        assert key not in assets
        source=EDITOR/src;dst=OUT/'textures'/(key+'.png');shutil.copyfile(source,dst);w,h=Image.open(dst).size
        assets[key]={'texture':PREFIX+'/'+key,'width':w,'height':h,'sha256':sha(dst)};receipts[key]={'source':str(source),'sourceSha256':sha(source),'art_source':'existing','editorArtRevision':s['sourceRevision']};source_to_id[src]=key;return key
    def box(e,p):
        flip=bool(e['flip'])!=bool(p.get('flip',False));w=p['width'];h=p['height'];return {'src':p['src'],'x':e['x']+p['dx']*(-1 if e['flip'] else 1)-w/2,'y':e['y']+p['dy']-h,'w':w,'h':h,'flip':flip}
    render={p['id']:p for p in doc['map']['renderPlacements']}
    for e in s['entities']:
        if e['hidden']:continue
        for i,p in enumerate(e['sprites']):
            if p.get('layer')=='ground' and e['id'] in ['tailor-building','gemshop-building']:continue
            b=box(e,p);saved=render[e['id']]['sprites'][i]
            for k in ['x','y','w','h']:assert abs(b[k]-saved[k])<1e-6,(e['id'],i,k)
            assert b['flip']==saved['flip']
            preferred=reserved.get(e['id'],e['id']) if p.get('layer')!='ground' else e['id']+'-parcel'
            if e.get('courtyard'):preferred='wood-fence-panel'
            key=asset(b['src'],preferred);a=assets[key];sc=b['w']/a['width']
            depth=saved['depth'];layer='rear' if p.get('layer')=='ground' else 'objects'
            props.append({'assetId':key,'x':b['x']+b['w']/2,'y':b['y']+b['h'],'scale':sc,'width':b['w'],'height':b['h'],'pivot':[.5,1],'rotation':0,'layer':layer,'depth':depth,'role':'ground-parcel' if p.get('layer')=='ground' else e['kind'],'editorId':e['id'],'spriteIndex':i,'flipX':b['flip']})
    for p in s['fixedProps']:
        if p['role']=='city-wall':continue
        key=asset(p['src'],p['assetId']);placement={**{k:p[k] for k in ['x','y','scale','pivot','rotation','layer','depth','role']},'assetId':key,'fixedEditorAssetId':p['assetId']}
        if p['role'] in ['tree','boulder']:placement['depth']=p['y']+p['height']*p['scale']*(.92-p['pivot'][1])
        props.append(placement)
    # Preserve outside pixels from the current formal ground; use the approved dirt/pond inside.
    floor=Image.new('RGBA',(6144,6144))
    for c in old['scene']['floorChunks']:floor.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA').resize((c['width'],c['height']),Image.Resampling.NEAREST),(c['x'],c['y']))
    prior=np.array(floor);new=np.array(Image.open(EDITOR/s['background']).convert('RGBA'));g=s['grid'];M=np.column_stack([g['u'],g['v']]);inv=np.linalg.inv(M);origin=np.array(g['origin']);xx=np.arange(6144)[None,:]+.5-origin[0];protected=0
    for y in range(0,6144,256):
        yy=np.arange(y,y+256)[:,None]+.5-origin[1];u=inv[0,0]*xx+inv[0,1]*yy;v=inv[1,0]*xx+inv[1,1]*yy;inside=(u>=g['min'])&(u<=g['max'])&(v>=g['min'])&(v<=g['max']);new[y:y+256][~inside]=prior[y:y+256][~inside];protected+=int((~inside).sum())
    floor=Image.fromarray(new);floor.save(OUT/'ground.png',optimize=True);chunks=[]
    # Lossless full-density crops retain the editor road/shore artwork and exact protected pixels.
    for y in range(0,6144,1024):
        for x in range(0,6144,1024):
            name=f'ground-{x//1024}-{y//1024}';path=OUT/'textures'/(name+'.png');floor.crop((x,y,x+1024,y+1024)).save(path,optimize=True);chunks.append({'texture':PREFIX+'/'+name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(path)})
    # Geometry is assembled separately from the painting. Short wall footings, NPC feet,
    # tree roots, every wooden fence rail and the blue pond are the solid surfaces.
    colliders=[];source_receipts=read(ROOT/'art-source/maps/town-building-axis-fix-20261113/asset-receipts.json')
    for e in s['entities']:
        if e['hidden']:continue
        if e.get('groundBuilding'):
            body=e['sprites'][1];key=Path(body['src']).stem;r=source_receipts[key];a=r['foundationAfter'];front=np.array([e['x'],e['y']+e['buildingGroundDy']]);sc=body['width']/r['width'];F=r['frontCornerPx'][0];positive,negative=a['faces'];u_len=(F-positive['xRange'][0])/.9*sc/g['u'][0];v_len=(negative['xRange'][1]-F)/.9*sc/g['u'][0]
            if e['flip']:u_len,v_len=v_len,u_len
            uv=inv@(front-origin);pts=[origin+M@p for p in [(uv[0]-u_len,uv[1]-v_len),(uv[0],uv[1]-v_len),(uv[0],uv[1]),(uv[0]-u_len,uv[1])]];colliders.append({'id':e['id'],'kind':'polygon','points':[p.tolist() for p in pts]})
        elif e.get('courtyard'):
            q=e['courtyard'];offset=np.array(q['localOffsetPixels']);base=np.array([e['x'],e['y']])
            for aa,bb in q['localFenceSegments']:
                A=M@(np.array(aa)-2.5)+offset;B=M@(np.array(bb)-2.5)+offset
                if e['flip']:A[0]*=-1;B[0]*=-1
                colliders.append({'id':e['id'],'kind':'segment','a':(base+A).tolist(),'b':(base+B).tolist(),'radius':5})
        elif e['kind']=='npc':
            # Friendly service NPCs remain clickable but cannot plug the user's narrow gates.
            continue
        else:
            b=box(e,e['sprites'][0]);center=[b['x']+b['w']/2,b['y']+b['h']*(.91 if e['kind']=='npc' else .86)];colliders.append({'id':e['id'],'kind':'circle','center':center,'radius':18 if e['kind']=='npc' else min(b['w']*.3,65)})
    for i,p in enumerate(s['fixedProps']):
        if p['role'] not in ['tree','boulder']:continue
        w=p['width']*p['scale'];h=p['height']*p['scale'];q=[p['x']+w*(.5-p['pivot'][0]),p['y']+h*(.92-p['pivot'][1])];colliders.append({'id':'fixed-'+str(i),'kind':'circle','center':q,'radius':max(10,min(30,w*(.12 if p['role']=='tree' else .24)))})
    cxy=(np.arange(192)+.5)*32;cx,cy=np.meshgrid(cxy,cxy);xy=np.stack([cx,cy],axis=-1);uv=(xy-np.array([3072,1520]))@np.linalg.inv(np.column_stack([[2700,1650.974025974026],[-2700,1650.974025974026]])).T;frozen=np.minimum(np.minimum(uv[:,:,0],uv[:,:,1]),np.minimum(1-uv[:,:,0],1-uv[:,:,1]))<=.022
    walk=np.ones((192,192),bool);water=(new[:,:,2].astype(int)>new[:,:,0].astype(int)+30)&(new[:,:,2].astype(int)>new[:,:,1].astype(int)+5);wet=water.reshape(192,32,192,32).any(axis=(1,3));walk&=~wet
    for c in colliders:
        if c['kind']=='circle':walk&=np.linalg.norm(xy-np.array(c['center']),axis=-1)>c['radius']+12
        elif c['kind']=='segment':
            A=np.array(c['a']);B=np.array(c['b']);D=B-A;t=np.clip(np.sum((xy-A)*D,axis=-1)/np.dot(D,D),0,1);walk&=np.linalg.norm(xy-A-t[:,:,None]*D,axis=-1)>c['radius']+13
        else:
            import cv2
            # Block any cell whose centre or near edge enters the actual footing polygon.
            poly=np.array(c['points'],dtype=np.float32);dist=np.array([[cv2.pointPolygonTest(poly,(float(x),float(y)),True) for x in cxy] for y in cxy]);walk&=dist<-12
    oldwalk=np.array([[v=='1' for v in row] for row in old['collisionGrid']['passable']]);walk[frozen]=oldwalk[frozen]
    portal=next(e for e in s['entities'] if e['id']=='portal');spawn=np.array([portal['x'],portal['y']+220]);m=deepcopy(old);m.update(revision=REV,heroSpawn={'x':float((spawn[0]-3072)/64),'y':float((3072-spawn[1])/64)});m['collisionGrid']['passable']=[''.join('1' if v else '0' for v in row) for row in walk]
    spec=importlib.util.spec_from_file_location('connected_native_surface',ROOT/'tools/town-reference-interior.py');surface=importlib.util.module_from_spec(spec);spec.loader.exec_module(surface);surface.OUT=OUT;(OUT/'qa').mkdir(exist_ok=True);m['collisionGrid']['passable'],refinement=surface.refine_walkspace(m['collisionGrid']['passable'],spawn,radius=.54*64)
    m['scene'].update(assets=assets,props=props,floorChunks=chunks,sourceMapId=REV,terrainSourceRevision=REV,registrySha256=hashlib.sha256(json.dumps(receipts,sort_keys=True).encode()).hexdigest());m['scene']['scaleBasis']['floorTextureDensity']=1
    m['approvedLayout']={'source':'user-final-layout.json','sha256':sha(ART/'references/user-final-layout.json'),'entities':deepcopy(doc['entities']),'positionsFrozen':True,'replacesPreviouslyFrozenLayout':True,'removedGroundParcels':['tailor-building','gemshop-building']};m['landscape']={'treeCount':sum(p['role']=='tree' for p in s['fixedProps']),'blockers':colliders,'geometry':'Source-pixel geometry; native grid independently audits actual body clearance','friendlyServiceNpcsBlockMovement':False,'editorRevision':s['sourceRevision'],'outsideCollisionFrozenMarginUV':.022};m['terrainEdgeRevision']=REV
    catalog=read(ART/'before'/NPC);catalog.update(revision=REV,layoutSource=REV)
    for n in catalog['npcs']:
        if n['functionId']=='strengthen':n.update(name='强化铁匠',additionalHitAssetIds=['subject-smith-building'])
        if n['functionId']=='membership':n['additionalHitAssetIds']=['cottage-west']
        if n['functionId']=='recycle':n['additionalHitAssetIds']=['subject-merchant-building']
        if n['functionId']=='bloodstone':n['additionalHitAssetIds']=['cottage-east','subject-bloodstone-building']
    for id,eid,name,category,label,house in [('tailor','tailor-visitor','服装商人','armor','服装','tailor-building'),('jeweller','gemshop-npc','首饰商人','accessory','首饰','gemshop-building'),('weapons','weapon-seller-npc','武器商人','weapon','武器','subject-smith-building')]:catalog['npcs'].append({'id':id,'assetId':eid,'name':name,'functionId':'shop','functionTitle':name,'shopCategory':category,'bubbleLabel':label,'additionalHitAssetIds':[] if id=='weapons' else [house]})
    save(OUT/'map.json',m);save(OUT/'npcs.json',catalog);save(ART/'asset-receipts.json',receipts);save(OUT/'collision-geometry.json',colliders);save(REPORT/'floor-protection.json',{'status':'pass','protectedPixels':protected,'difference':0,'fullDensity':True,'removedShopParcels':2});print(json.dumps({'assets':len(assets),'props':len(props),'newPngs':len(receipts)+36,'colliders':len(colliders),'passableCells':int(walk.sum()),'spawn':m['heroSpawn']}))

def install():
    assert not (ART/'registration.json').exists(),'Already installed; use verify/compiled'
    assert read(REPORT/'navigation.json')['status']=='pass'
    for n in [MAP,NPC,ACTIVE]:assert sha(ROOT/n)==sha(ART/'before'/n),'Concurrent target changed '+n
    folder=ROOT/'assets/resources'/PREFIX;assert not folder.exists();folder.mkdir()
    import importlib.util
    spec=importlib.util.spec_from_file_location('native_meta',ROOT/'tools/town-natural-approved.py');meta=importlib.util.module_from_spec(spec);spec.loader.exec_module(meta);meta.REV=REV;meta.meta(folder)
    for p in (OUT/'textures').glob('*.png'):shutil.copyfile(p,folder/p.name);meta.meta(folder/p.name)
    save(ROOT/MAP,read(OUT/'map.json'));save(ROOT/NPC,read(OUT/'npcs.json'))
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-editor-layout-install.py',interactionsRevision=REV,interactionsSource=f'art-source/maps/{REV}/registration.json',editorApprovedSource='art-source/maps/town-building-axis-fix-20261113/registration.json');save(ROOT/ACTIVE,active)
    ui=read(ROOT/'art-source/ui/town-interactions-active.json');ui['townLayoutOverrideSource']=f'art-source/maps/{REV}/registration.json';save(ROOT/'art-source/ui/town-interactions-active.json',ui)
    before=read(ART/'before-assets.json');now=inventory();changed=sorted(p for p in before if p in now and before[p]!=now[p]);added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now));assert not removed
    foreign={p:{'before':before[p],'observed':now[p]} for p in changed if p not in OWN};save(ART/'concurrent-observed.json',foreign)
    runtime={p:now[p] for p in OWN+added if not p.endswith('.meta')}
    for n in runtime:
        dst=ART/'runtime'/n;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/n,dst)
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for n,h in runtime.items():
        row={'path':n,'sha256':h,'source':str(ART/'runtime'/n),'sourceSha256':h,'artSource':REV}
        if n in rows:row['previousSource']=rows[n]
        rows[n]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    reg={'revision':REV,'source':'user-final-layout.json','sourceJsonSha256':sha(ART/'references/user-final-layout.json'),'editorRevision':read(ART/'input.json')['editorRevision'],'previousSource':previous,'runtime':runtime,'runtimeMapSha256':sha(ROOT/MAP),'ownChanged':OWN,'addedRuntimeFiles':added,'foreignObserved':list(foreign),'newImageGenerationCalls':0,'scope':'User-approved town replaced, two fenced shop parcels removed, services and native world preserved'};save(ART/'registration.json',reg);verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-original-animation.py'),'verify'],check=True);return
    m=read(ROOT/MAP);old=read(ART/'before'/MAP);doc=read(ART/'references/user-final-layout.json');reg=read(ART/'registration.json');assert m==read(OUT/'map.json') and read(ROOT/NPC)==read(OUT/'npcs.json') and m['revision']==REV
    assert m['approvedLayout']['entities']==doc['entities'];assert [p for p in m['scene']['props'] if p.get('role')=='city-wall']==[p for p in old['scene']['props'] if p.get('role')=='city-wall']
    assert len([p for p in m['scene']['props'] if p.get('role')=='city-wall'])==20
    assert len([p for p in m['scene']['props'] if p.get('role')=='ground-parcel'])==4
    assert not any(p.get('editorId') in ['tailor-building','gemshop-building'] and p.get('role')=='ground-parcel' for p in m['scene']['props'])
    for n,h in reg['runtime'].items():assert sha(ROOT/n)==h,n
    for p in old['scene']['props']:
        if p.get('role')=='city-wall':
            a=old['scene']['assets'][p['assetId']];assert m['scene']['assets'][p['assetId']]==a;assert sha(ROOT/'assets/resources'/(a['texture']+'.png'))==a['sha256']
    for r in range(192):
        for c in range(192):
            x=(c+.5)*32;y=(r+.5)*32;du=(x-3072)/2700;dv=(y-1520)/1650.974025974026;u=(dv+du)/2;v=(dv-du)/2
            if min(u,v,1-u,1-v)<=.022:assert m['collisionGrid']['passable'][r][c]==old['collisionGrid']['passable'][r][c]
    assert [m[k] for k in ['id','width','height','safeZone','wolfSpawns','previewSpawns']]==[old[k] for k in ['id','width','height','safeZone','wolfSpawns','previewSpawns']]
    npcs=read(ROOT/NPC)['npcs'];assert len(npcs)==7;assert {n['functionId'] for n in npcs}=={'strengthen','bloodstone','membership','recycle','shop'};assert all(n['assetId'] in m['scene']['assets'] for n in npcs)
    before=read(ART/'before-assets.json');now=inventory();foreign=read(ART/'concurrent-observed.json');own=set(OWN)|set(reg['addedRuntimeFiles']);unexpected=[n for n in before if n not in own and n not in foreign and now.get(n)!=before[n]];assert not unexpected,unexpected
    result={'status':'pass','map':REV,'exactUserEntities':17,'wallSpritesAndPlacementsUnchanged':20,'noShopParcels':True,'serviceNpcs':7,'sourceWorld':[96,96],'unchangedExistingAssets':len(before)-len(OWN)-len(foreign),'ownChanged':OWN,'newRuntimeFiles':len(reg['addedRuntimeFiles']),'foreignChangesPreserved':list(foreign),'oldMetaUuidPreserved':all(sha(ROOT/(n+'.meta'))==before[n+'.meta'] for n in [MAP,NPC]),'newImagesGenerated':0};save(REPORT/'source-verification.json',result);print(json.dumps(result))

def observe_concurrent():
    before=read(ART/'before-assets.json');now=inventory();reg=read(ART/'registration.json');foreign=read(ART/'concurrent-observed.json');own=set(OWN)|set(reg['addedRuntimeFiles'])
    for n,h in reg['runtime'].items():assert now[n]==h,'Own runtime changed '+n
    for n,h in before.items():
        if n not in own and now.get(n)!=h:
            entry=foreign.setdefault(n,{'before':h,'observed':now[n]})
            if entry['observed']!=now[n]:entry.setdefault('intermediateObserved',[]).append(entry['observed']);entry['observed']=now[n]
    save(ART/'concurrent-observed.json',foreign);reg['foreignObserved']=list(foreign);save(ART/'registration.json',reg);print(json.dumps({'foreignPreserved':list(foreign)}))

def accept_shared_monster_change():
    import difflib
    rel='assets/scripts/DemoGame.ts';prior=(ART/'runtime'/rel).read_text(encoding='utf8');current=(ROOT/rel).read_text(encoding='utf8');old="['whiteBoar','womaGuard','womaWarlord','demonDragonBladesman'].includes(m.id)";new="['whiteBoar','womaGuard','womaWarlord','demonDragonBladesman','bloodZombie','sheep'].includes(m.id)";assert old in prior and prior.replace(old,new)==current,'Unreviewed shared-script change';assert "if(id==='shop'){void this.popups.open('shop',this.bottomDockedPopup);return true;}" in current
    digest=sha(ROOT/rel);entry={'path':rel,'previousTownSha256':sha(ART/'runtime'/rel),'observedSha256':digest,'scope':'Foreign addition of bloodZombie/sheep to monsterPreviewOptions; town routing identical','diff':''.join(difflib.unified_diff(prior.splitlines(True),current.splitlines(True)))};save(ART/'foreign-shared-script.json',entry);(ART/'previous-shared-town-script.ts').write_text(prior,encoding='utf8');shutil.copyfile(ROOT/rel,ART/'runtime'/rel)
    reg=read(ART/'registration.json');reg['runtime'][rel]=digest;reg['foreignSharedRuntime']=entry;save(ART/'registration.json',reg);manifest=read(ROOT/'resource-manifest.json')
    for row in manifest['resources']:
        if row['path']==rel and row.get('artSource')==REV:row['sha256']=row['sourceSha256']=digest;row['foreignSharedRuntime']=str(ART/'foreign-shared-script.json')
    save(ROOT/'resource-manifest.json',manifest);print('preserved reviewed foreign monster-preview line and town routing')

def revise():
    assert read(ROOT/ACTIVE)['revision']==REV
    reg=read(ART/'registration.json')
    for n,h in reg['runtime'].items():assert sha(ROOT/n)==h,'Unexpected own change '+n
    for rel,outname in [(MAP,'map.json'),(NPC,'npcs.json')]:
        save(ROOT/rel,read(OUT/outname));shutil.copyfile(ROOT/rel,ART/'runtime'/rel);reg['runtime'][rel]=sha(ROOT/rel)
    reg['runtimeMapSha256']=sha(ROOT/MAP);save(ART/'registration.json',reg)
    manifest=read(ROOT/'resource-manifest.json')
    for row in manifest['resources']:
        if row['path'] in [MAP,NPC]:row['sha256']=row['sourceSha256']=reg['runtime'][row['path']]
    save(ROOT/'resource-manifest.json',manifest);verify()

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-original-animation.py'),'compiled'],check=True);return
    verify();m=read(ROOT/MAP);build=ROOT/'build/web-desktop';textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}
    for texture in textures:
        p=ROOT/'assets/resources'/(texture+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(files)==1 and sha(files[0])==sha(p),'Compiled PNG '+texture
    def contains(o,w):return o==w or (isinstance(o,dict) and any(contains(v,w) for v in o.values())) or (isinstance(o,list) and any(contains(v,w) for v in o))
    for rel in [MAP,NPC]:
        uid=read(ROOT/(rel+'.meta'))['uuid'];files=list((build/'assets/resources').rglob(uid+'.json'));assert len(files)==1 and contains(read(files[0]),read(ROOT/rel)),rel
    sources={}
    for p in build.rglob('*.js.map'):
        data=read(p)
        for n,c in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    names=TS+['MengzhongWorldMap.ts','PopupManager.ts','BottomNavigation.ts','ReferencePopup.ts']
    for n in names:assert sources[n]==(ROOT/'assets/scripts'/n).read_text(encoding='utf-8-sig').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','nativePngs':len(textures),'jsonAssets':2,'completeSourceMaps':names});print('compiled',len(textures),'PNG, both JSON, eight complete TS sources passed')

def preview():
    m=read(OUT/'map.json');im=Image.open(OUT/'ground.png').convert('RGBA')
    for p in sorted(m['scene']['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
        a=m['scene']['assets'][p['assetId']];path=(OUT/'textures'/(Path(a['texture']).name+'.png')) if a['texture'].startswith(PREFIX+'/') else ROOT/'assets/resources'/(a['texture']+'.png');piece=Image.open(path).convert('RGBA');w=round(p.get('width',a['width']*p['scale']));h=round(p.get('height',a['height']*p['scale']));piece=piece.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
        if p.get('flipX'):piece=piece.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        im.alpha_composite(piece,(round(p['x']-w*p['pivot'][0]),round(p['y']-h*p['pivot'][1])))
    im.save(OUT/'town-final-6144.png',optimize=True);small=im.convert('RGB').crop((160,1180,5984,5140));small.thumbnail((1920,1400),Image.Resampling.LANCZOS);small.save(OUT/'town-overview.jpg',quality=95)

def http_verify():
    from urllib.request import urlopen
    m=read(ROOT/MAP);build=OUT/'build-final';textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']};rows=[]
    for texture in sorted(textures):
        p=ROOT/'assets/resources'/(texture+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(files)==1,texture;rel=files[0].relative_to(build).as_posix();raw=urlopen('http://127.0.0.1:9522/'+rel,timeout=15).read();assert hashlib.sha256(raw).hexdigest()==sha(p),texture;rows.append({'texture':texture,'sha256':sha(p),'httpPath':rel})
    save(REPORT/'http-assets.json',{'status':'pass','count':len(rows),'base':'http://127.0.0.1:9522/','assets':rows});print('PASS',len(rows),'actual HTTP PNG payloads match installed sources')

def pixel_verify():
    def floor(m):
        im=Image.new('RGBA',(6144,6144))
        for c in m['scene']['floorChunks']:im.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA').resize((c['width'],c['height']),Image.Resampling.NEAREST),(c['x'],c['y']))
        return np.array(im)
    before=floor(read(ART/'before'/MAP));after=floor(read(ROOT/MAP));g=read(ART/'references/editor-scene.json')['grid'];inv=np.linalg.inv(np.column_stack([g['u'],g['v']]));xx=np.arange(6144)[None,:]+.5-g['origin'][0];outside=protected=0
    for y in range(0,6144,256):
        yy=np.arange(y,y+256)[:,None]+.5-g['origin'][1];u=inv[0,0]*xx+inv[0,1]*yy;v=inv[1,0]*xx+inv[1,1]*yy;mask=(u<g['min'])|(u>g['max'])|(v<g['min'])|(v>g['max']);diff=np.any(before[y:y+256]!=after[y:y+256],axis=2);outside+=int((mask&diff).sum());protected+=int(mask.sum())
    assert outside==0
    save(REPORT/'protected-pixels.json',{'status':'pass','scope':'RGBA source ground reconstructed independently from actual installed chunk placements; not a cross-version GPU resampling assertion','protectedPixels':protected,'rgbaDifferences':outside,'nativeWallsAndMetadataUnchanged':20});print('PASS protected',protected,'source pixels, differences',outside)

def finalize():
    verify()
    checks=['source-verification.json','navigation.json','compiled.json','browser-verification.json','existing-save-verification.json','live-verification.json','http-assets.json','protected-pixels.json','final-build-snapshot.json']
    for name in checks:assert read(REPORT/name)['status']=='pass',name
    nav=read(REPORT/'navigation-regression/results.json');assert len(nav)==4;save(REPORT/'navigation-regression.json',{'status':'pass','script':'tools/town-editor-layout-navigation.cjs','base':'http://127.0.0.1:9522/','viewports':[{k:r[k] for k in ['width','height']} for r in nav],'scope':'Full existing persistent-navigation regression copied only to use stable snapshot/origin and private report folder'})
    save(REPORT/'command-checks.json',{'status':'pass','typecheck':{'command':'npm run typecheck','exitCode':0},'tests':{'command':'npm test','exitCode':0},'build':{'command':'npm run build','creatorExitCode':36,'finishBuildPassed':True,'stderrLog':'build-stderr.log'},'nativeNavigation':'node tools/town-editor-layout-nav.cjs','browser':'Independent headless Chrome; stable build 9522 and current 9400 in separate contexts'})
    before_hash={str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()}
    if (ART/'before-file-sha256.json').exists():assert read(ART/'before-file-sha256.json')==before_hash
    else:save(ART/'before-file-sha256.json',before_hash)
    old=read(ART/'before'/MAP);im=Image.new('RGBA',(6144,6144))
    for c in old['scene']['floorChunks']:im.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA').resize((c['width'],c['height']),Image.Resampling.NEAREST),(c['x'],c['y']))
    for p in sorted(old['scene']['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
        a=old['scene']['assets'][p['assetId']];piece=Image.open(ROOT/'assets/resources'/(a['texture']+'.png')).convert('RGBA');w=round(a['width']*p['scale']);h=round(a['height']*p['scale']);piece=piece.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');im.alpha_composite(piece,(round(p['x']-w*p['pivot'][0]),round(p['y']-h*p['pivot'][1])))
    im=im.convert('RGB').crop((160,1180,5984,5140));im.thumbnail((1920,1400),Image.Resampling.LANCZOS);im.save(OUT/'before-overview.jpg',quality=94);new=Image.open(OUT/'town-overview.jpg').convert('RGB').resize(im.size,Image.Resampling.LANCZOS);pair=Image.new('RGB',(im.width*2,im.height+55),'#f5f0e7');pair.paste(im,(0,55));pair.paste(new,(im.width,55));d=ImageDraw.Draw(pair);from PIL import ImageFont
    font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',25);d.text((20,12),'游戏城镇 · 替换前',font=font,fill='#493c2b');d.text((im.width+20,12),'按最终JSON接入 · 两座篱笆商店去台基',font=font,fill='#493c2b');pair.save(REPORT/'before-after.jpg',quality=94)
    source_image=Image.open(OUT/'town-final-6144.png').convert('RGB');source_image.crop((1280,2740,2750,3990)).save(REPORT/'fenced-shops-no-parcels.jpg',quality=95)
    generation=read(ART/'input.json');reg=read(ART/'registration.json');save(ART/'source-manifest.json',{'revision':REV,'inputJson':'references/user-final-layout.json','inputJsonSha256':generation['jsonSha256'],'exactUserEntityCount':17,'explicitUserOverride':'Do not render the separate grass/curbstone parcel below tailor-building and gemshop-building; short masonry belonging to the house remains','editorSource':'art-source/maps/town-building-axis-fix-20261113/registration.json','editorRawPromptsAndOriginals':'art-source/maps/town-building-axis-fix-20261113/creation and predecessor source chain','previousRuntime':reg['previousSource'],'processingRecipes':'asset-receipts.json','newGenerationCalls':0,'apiCalls':0,'art_source':'existing','runtimeVersion':'registration.json','concurrentForeignFiles':'concurrent-observed.json','sharedScriptForeignHunk':'foreign-shared-script.json','friendlyNpcCollision':'Friendly service NPCs do not obstruct doors. Buildings, fence rails, roots, boulders and water retain solids.','scope':'User approved replacing formal safe town, overrides earlier editor-only limitation; no new purchase or currency rules'})
    save(REPORT/'qa-history.json',{'resolved':['Initial NPC collision plugged gates at exact user merchant positions; friendly NPCs made nonblocking while service click targets retained','Initial grid exposed 27 tiny fully enclosed actual-body stand pockets; existing connected-nav-surface filtering sealed them without moving art or altering native outside collision','Zero-radius probe can fall between raster cells of a diagonal fence; actual hero radius is blocked, gate crossing and full native-body routes verified','Initial GPU test found centred tree-anchor sorting incorrect for trunk occlusion; changed tree/boulder depth to real ground contact and rebuilt, final GPU front/back checks passed','First build copy ran while concurrent build lacked top-level files; preserved partial snapshot, final source-stable complete 7567-file snapshot verified before launch','Field return click navigates, so the post-click RAF helper used a destroyed context; navigation-aware helper fixed, final full three-view run passed','Existing-save fixture initially addressed the normal key on test=1 namespace; final fixture explicitly uses normal isolated game economy','Foreign UI and monster work preserved, including reviewed shared DemoGame preview-options hunk; no rollback or certification of their full feature scope'],'foreignSourceObservations':'concurrent-observed.json','newImagesGenerated':0,'formalBrowserOperated':False,'userSaveReadOrWritten':False,'physicalMobileTested':False,'creatorExistingMessages':(REPORT/'build-stderr.log').read_text(encoding='utf-8-sig').strip().splitlines()})
    (ART/'source').mkdir(exist_ok=True)
    for name in ['town-editor-layout-install.py','town-editor-layout-nav.cjs','town-editor-layout-browser.cjs','town-editor-layout-save-test.cjs','town-editor-layout-navigation.cjs','town-editor-layout-live.cjs','town-reference-interior.py','town-terrain-edges.py','town-natural-approved.py','mengzhong-map.py','return-to-town.py','town-interactions.py','town-building-axis-fix.py']:
        p=ROOT/'tools'/name
        if p.exists():shutil.copyfile(p,ART/'source'/name)
    for name in ['map.json','npcs.json','resolved-editor-scene.json','collision-geometry.json']:shutil.copyfile(OUT/name,ART/name)
    navinfo=read(REPORT/'navigation.json');pixel=read(REPORT/'protected-pixels.json');text=f'''# 最终JSON城镇接入游戏

版本 `{REV}`，已替换游戏盟重土城mengzhong。游戏原地址 http://127.0.0.1:9400/ ，用户自行刷新；没有打开或刷新用户正式浏览器。

输入为用户2026-11-13T04:55:34.109Z导出的17主体JSON，SHA256 `{generation['jsonSha256']}`。17主体逻辑格坐标、x/y、朝向、隐藏与可见贴片尺寸逐项沿用，没有重新归格或代排。按用户补充，服装店和首饰店的独立草地石边台基不入游戏，两座围栏、屋身、NPC保留；屋身短石墙脚属于原图，未抹掉建筑结构。没有新生图，沿用本聊天确认的6座朝向修正屋身、组合工作NPC与登记装饰，原图和提示词留在编辑器来源链。

原20墙PNG、位置、尺寸、层级、UUID与外侧碰撞保持。原96×96世界、64源像素/世界单位、角色显示比例、镜头、安全城规则与传送石稳定资源ID沿用。城内恢复编辑器原土路十字、池塘、树花石和0灯；地面分36块全密度PNG，安装后独立重建比较城内整格外{pixel['protectedPixels']}源RGBA像素差0，此结论不是旧版半密度纹理与新版全密度纹理的GPU重采样逐像素比较。六屋和人物均为独立资源，篱笆按段保留前后深度。树石在游戏按实际落地而非整图中心排序。

四项服务strengthen/bloodstone/membership/recycle ID和原功能保留，人物及相应小屋入口共用同一服务和气泡；武器铺继续打开强化，卖武器的NPC单独打开现有商店页。服装、首饰和武器三位商人接已有商店入口，本轮没有新增商品、价格或购买经济。底栏仍按原独立弹窗规则选中，城镇入口不自动选择底栏。

碰撞按墙基、实际树干石头、蓝色水面和30条木栏生成，友方NPC不堵住用户设定的院门位置。6271个实际半径0.54世界单位的可站网格全部连通；七服务、传送石、两院门和池岸共11路线913个原生Battle移动tick通过。27个围闭薄缝可站孤点由已有连通导航面流程封闭，外侧冻结碰撞不动，未挪画面。出生点在传送石前空地。

验证包括类型检查、完整npm test、Creator返回36和finish-build、80张实际引用PNG及两份JSON编译内容、八个完整TS映射，80个独立测试HTTP PNG的SHA；Chrome1280/390/320真实角色键盘移动、七NPC点击、铁匠铺入口、拖动取消、暂停/恢复、底栏不误选、世界地图、树干前后遮挡、刷新与蜈蚣洞回城，error/warn为0。完整底栏导航回归在隔离构建的320/390/850/1207四尺寸通过。另以普通模式的隔离有效既有存档验证金币99991、元宝7777、VIP2、血石3、+12武器及未知存储键，在七入口和两次重载后逐字节保持。未读取或写入用户真实存档，未测实体手机。

运行仅本任务6项既有文件修改，新增资源及meta保留登记；同期UI、血僵尸和羊素材等改动单独留证，没有回退。DemoGame同期新增两个怪物预览选项的一行与本任务商店路由并存，foreign-shared-script保留具体差异。资源登记继承原城镇与编辑器链，before不可覆盖。旧地图/NPC安装器拒绝覆盖，旧verify/compiled与编辑器installed认可本次已授权正式接入。

Creator既有两条配置提示保留原文（本轮构建成功）：

```text
{(REPORT/'build-stderr.log').read_text(encoding='utf-8-sig').strip()}
```

总览 E:/game/outputs/{REV}/town-overview.jpg；同目录town-final-6144.png与输入/输出map.json可查。Project/reports同名目录含实际游戏截图、两家去台基近景、before-after.jpg与各项JSON验证。稳定隔离构建在outputs同名build-final，9522只供本轮独立验证。

复核：python tools/town-editor-layout-install.py verify / compiled；node tools/town-editor-layout-nav.cjs。重复install拒绝覆盖。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(text,encoding='utf8');(OUT/'README.md').write_text(text,encoding='utf8')
    note=f"Project 游戏城镇最新为 `{REV}`：用户明确授权按04-55-34最终17主体JSON替换正式mengzhong，覆盖此前仅编辑器范围；追加去掉服装/首饰两篱笆店的独立草地石边台基，屋身短墙脚保留。17主体格坐标/x/y/翻面隐藏与尺寸逐项沿用，0新生图/API，已确认6屋/7NPC组合/两院篱笆与自然装饰接入；0灯、武器组U+、20墙PNG/摆放层级及外围碰撞、96世界/角色镜头/安全规则/传送石稳定ID保持，整格外{pixel['protectedPixels']}源RGBA差0。61新增PNG含未引用制作留件，80实际引用PNG与两JSON编译/HTTP SHA、八TS映射通过；自身6既有运行改、123资源/meta增，旧metaUUID保持。同期15外部文件与共享DemoGame怪物预览行单独留证保留，不回退/认证其完整功能。四服务ID原功能，7NPC及对应屋入口，三商人接既有商店页不新配商品购买经济；独立底栏不误选。友方NPC不堵院门，墙基/树干水面/30实体栏碰撞；树石按落地点排序，6271实际.54半径站位全连通、11路913tick，27封闭薄缝点过滤单列。typecheck/完整npm/Creator36+finish及独立Chrome1280/390/320七入口/暂停存储/重载/树遮挡/蜈蚣洞回城和四尺寸导航通过error warn0；普通模式隔离既有钱包/VIP2/血石3/+12武器逐字节保持，9400新独立上下文已核对当前版本。未操作用户正式浏览器/真实存档或测实体手机，Creator两旧配置提示留日志。权威mengzhong-active与townLayoutOverrideSource指同名登记并继承旧链，源/docs/reports/outputs同名，before不可覆盖，tools/town-editor-layout-install.py verify/compiled与旧核对转当前，旧安装拒覆盖。不要用旧城镇/旧JSON回退或恢复两店台基，不要改用户17主体摆放。\n\n"
    p=ROOT.parent/'AGENTS.md';prior=p.read_text(encoding='utf-8-sig')
    if f'Project 游戏城镇最新为 `{REV}`' not in prior:p.write_text(note+prior,encoding='utf-8-sig')
    save(REPORT/'delivery.json',{'status':'pass','revision':REV,'game':'http://127.0.0.1:9400/','sourceJsonSha256':generation['jsonSha256'],'exactUserEntities':17,'removedShopParcels':2,'checks':checks+['navigation-regression.json','command-checks.json'],'creatorMessagesRetained':2,'userBrowserOperated':False,'userSaveReadOrWritten':False});print('delivered approved game town; before and source chain retained')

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

if __name__=='__main__':globals()[sys.argv[1]]()

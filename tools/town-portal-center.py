"""Place the portal's ground footprint, not its whole-image centre, at the crossroads."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures
from PIL import Image
import numpy as np
ROOT=Path(__file__).resolve().parents[1];REV='town-portal-crossroads-center-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json';PORTAL='mengzhong-center-teleport-stone'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'before',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',inventory())
    for rel in [MAP,ACTIVE,'resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    shutil.copyfile(ROOT.parent/'outputs/town-editor-layout-installed-20261113/resolved-editor-scene.json',OUT/'resolved-editor-scene.json');print('frozen current map, UI/catalog identities and original approved layout')

def assemble():
    import cv2
    old=read(ART/'before'/MAP);m=deepcopy(old);p=next(p for p in m['scene']['props'] if p['assetId']==PORTAL);a=m['scene']['assets'][PORTAL];src=ROOT/'assets/resources'/(a['texture']+'.png');alpha=np.array(Image.open(src).convert('RGBA'))[:,:,3]>128;ys,xs=np.nonzero(alpha);xmin=int(xs.min());xmax=int(xs.max());w=a['width'];h=a['height'];low=np.array([np.flatnonzero(alpha[:,x]).max() if alpha[:,x].any() else np.nan for x in range(w)]);fits=[]
    for lo,hi in [(.12,.38),(.62,.88)]:
        xx=np.arange(round(w*lo),round(w*hi));yy=low[xx];s,b=np.polyfit(xx,yy,1);err=float(np.sqrt(np.mean((yy-s*xx-b)**2)));assert err<1;fits.append({'slope':float(s),'intercept':float(b),'rmsPx':err,'range':[int(xx[0]),int(xx[-1])]})
    source_center=np.array([(xmin+xmax)/2,((fits[0]['slope']*xmin+fits[0]['intercept'])+(fits[1]['slope']*xmax+fits[1]['intercept']))/2]);editor=read(OUT/'resolved-editor-scene.json');center=np.array(editor['grid']['origin'],dtype=float);assert np.allclose(center,[3072,1520+2700*565/924])
    sx=p['width']/w;sy=p['height']/h;assert abs(sx-sy)<.001
    before_prop=deepcopy(p);p['x']=float(center[0]-(source_center[0]-p['pivot'][0]*w)*sx);p['y']=float(center[1]-(source_center[1]-p['pivot'][1]*h)*sy);p['depth']=float(center[1]);delta=[p['x']-before_prop['x'],p['y']-before_prop['y']]
    collider=next(c for c in m['landscape']['blockers'] if c['id']=='portal');old_collider=deepcopy(collider);collider['center']=center.tolist()
    grid=m['collisionGrid'];oldwalk=np.array([[v=='1' for v in row] for row in grid['passable']]);cell=32.;cxy=(np.arange(192)+.5)*cell;xx,yy=np.meshgrid(cxy,cxy);xy=np.stack([xx,yy],axis=-1);mask=(np.linalg.norm(xy-np.array(old_collider['center']),axis=-1)<=old_collider['radius']+12)|(np.linalg.norm(xy-center,axis=-1)<=collider['radius']+12);walk=oldwalk.copy();polys={c['id']:np.array(c['points'],np.float32) for c in m['landscape']['blockers'] if c['kind']=='polygon'};chunks={}
    def is_water(row,col):
        x=col*32;y=row*32;c=next(c for c in m['scene']['floorChunks'] if c['x']<=x<c['x']+c['width'] and c['y']<=y<c['y']+c['height']);name=c['texture']
        if name not in chunks:chunks[name]=Image.open(ROOT/'assets/resources'/(name+'.png')).convert('RGB')
        pix=np.array(chunks[name].crop((x-c['x'],y-c['y'],x-c['x']+32,y-c['y']+32))).astype('int16');return bool(((pix[:,:,2]>pix[:,:,0]+30)&(pix[:,:,2]>pix[:,:,1]+5)).any())
    for row,col in zip(*np.nonzero(mask)):
        q=xy[row,col];ok=not is_water(row,col)
        for c in m['landscape']['blockers']:
            if c['kind']=='circle':ok=ok and np.linalg.norm(q-np.array(c['center']))>c['radius']+12
            elif c['kind']=='segment':
                A=np.array(c['a']);D=np.array(c['b'])-A;t=np.clip(np.dot(q-A,D)/np.dot(D,D),0,1);ok=ok and np.linalg.norm(q-A-t*D)>c['radius']+13
            else:ok=ok and cv2.pointPolygonTest(polys[c['id']],(float(q[0]),float(q[1])),True)<-12
        walk[row,col]=ok
    grid['passable']=[''.join('1' if v else '0' for v in row) for row in walk];assert np.array_equal(walk[~mask],oldwalk[~mask])
    m.update(revision=REV,portalPlacementRevision=REV);m['portalPlacementOverride']={'revision':REV,'source':'User requested the portal at the exact crossroads centre','roadCenterSource':center.tolist(),'groundCenterInSprite':source_center.tolist(),'sourceAlphaThreshold':128,'originalApprovedLayoutKept':True};save(OUT/'map.json',m)
    save(ART/'placement-receipt.json',{'roadCentre':center.tolist(),'spriteSource':str(src),'spriteSha256':sha(src),'sourceSize':[w,h],'footingFits':fits,'groundCentrePx':source_center.tolist(),'beforeProp':before_prop,'afterProp':p,'visualTranslationSource':delta,'beforeCollider':old_collider,'afterCollider':collider,'changedCollisionCells':np.argwhere(walk!=oldwalk).tolist(),'permittedCollisionCells':np.argwhere(mask).tolist(),'collisionOutsidePortalUnchanged':True,'other92PropsUnchanged':True,'spawnUnchanged':True});print('portal translated',delta,'ground footprint now at',center.tolist(),'; local collision cells changed',int((walk!=oldwalk).sum()))

def install():
    assert not (ART/'registration.json').exists(),'Already installed';assert read(REPORT/'navigation.json')['status']=='pass'
    for rel in [MAP,ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent town change '+rel
    save(ROOT/MAP,read(OUT/'map.json'));previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-portal-center.py');save(ROOT/ACTIVE,active);runtime=ART/'runtime'/MAP;runtime.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/MAP,runtime)
    manifest=read(ROOT/'resource-manifest.json');row=next(r for r in manifest['resources'] if r['path']==MAP);prevrow=deepcopy(row);row.clear();row.update(path=MAP,sha256=sha(ROOT/MAP),source=str(runtime),sourceSha256=sha(runtime),artSource=REV,previousSource=prevrow);save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{MAP:sha(ROOT/MAP)},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'scope':'Portal ground footprint at exact straight-road crossing; portal collider/depth follow, only local collision cells change; other props, source user layout, spawn, icons and <=6-frame NPCs unchanged','newGenerationCalls':0});verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-ground-calm.py'),'verify'],check=True);return
    m=read(ROOT/MAP);old=read(ART/'before'/MAP);assert m==read(OUT/'map.json');assert sha(ROOT/MAP)==read(ART/'registration.json')['runtimeMapSha256'];r=read(ART/'placement-receipt.json');p=next(p for p in m['scene']['props'] if p['assetId']==PORTAL);a=m['scene']['assets'][PORTAL];q=np.array([p['x']+(r['groundCentrePx'][0]-p['pivot'][0]*a['width'])*p['width']/a['width'],p['y']+(r['groundCentrePx'][1]-p['pivot'][1]*a['height'])*p['height']/a['height']]);assert np.max(np.abs(q-np.array(r['roadCentre'])))<1e-8
    assert [p for p in m['scene']['props'] if p['assetId']!=PORTAL]==[p for p in old['scene']['props'] if p['assetId']!=PORTAL]
    for k in ['assets','floorChunks','displayScale']:assert m['scene'][k]==old['scene'][k],k
    for k in ['heroSpawn','approvedLayout','width','height','safeZone','npcAnimationRevision']:assert m[k]==old[k],k
    assert [c for c in m['landscape']['blockers'] if c['id']!='portal']==[c for c in old['landscape']['blockers'] if c['id']!='portal'];assert m['collisionGrid']=={**old['collisionGrid'],'passable':m['collisionGrid']['passable']}
    allowed={tuple(q) for q in r['permittedCollisionCells']};changed=[]
    for row,(aa,bb) in enumerate(zip(old['collisionGrid']['passable'],m['collisionGrid']['passable'])):
        for col,(a,b) in enumerate(zip(aa,bb)):
            if a!=b:assert(row,col)in allowed;changed.append([row,col])
    assert changed==r['changedCollisionCells'];assert m['scene']['props'][old['scene']['props'].index(r['beforeProp'])]==r['afterProp'];assert p['depth']==r['roadCentre'][1]
    before=read(ART/'before-assets.json');now=inventory();foreign={k:{'before':v,'after':now[k]} for k,v in before.items() if k in now and now[k]!=v and k!=MAP};removed=sorted(set(before)-set(now));assert all(k.startswith('assets/resources/spine/steel-fang-spider') for k in removed),'Unexpected non-monster deletion'
    assert sha(ROOT/'assets/resources/data/mengzhong-npcs.json')==sha(ART/'before/assets/resources/data/mengzhong-npcs.json');assert sha(ROOT/'art-source/ui/town-interactions-active.json')==sha(ART/'before/art-source/ui/town-interactions-active.json')
    assert all(now[k]==v for k,v in before.items() if k.endswith('.png') and ('/mengzhong-' in k or '/town-bubble-icons-' in k));assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if 'animation' in a)
    save(REPORT/'verification.json',{'status':'pass','roadCentre':r['roadCentre'],'computedPortalGroundCentre':q.tolist(),'placementErrorSourcePx':float(np.max(np.abs(q-np.array(r['roadCentre'])))),'changedCollisionCells':len(changed),'other92PropsAndAllArtUnchanged':True,'spawnAndServicesAndIconOnlyBubblesAndSixFramesPreserved':True,'foreignChangesPreserved':foreign,'foreignMonsterRemovedPreserved':removed});print('PASS portal ground centre exact, other 92 props and portal-local collision verified')

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-ground-calm.py'),'compiled'],check=True);return
    verify();build=OUT/'build-final' if (OUT/'build-final').exists() else ROOT/'build/web-desktop';uid=read(ROOT/(MAP+'.meta'))['uuid'];ps=list((build/'assets/resources').rglob(uid+'.json'))
    def contains(o,w):return o==w or (isinstance(o,dict) and any(contains(v,w) for v in o.values())) or (isinstance(o,list) and any(contains(v,w) for v in o))
    assert len(ps)==1 and contains(read(ps[0]),read(ROOT/MAP))
    m=read(ROOT/MAP);textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if 'animation' in a}
    for t in textures:
        p=ROOT/'assets/resources'/(t+'.png');uid=read(str(p)+'.meta')['uuid'];found=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(found)==1 and sha(found[0])==sha(p),t
    sources={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    before=read(ART/'before-assets.json');foreign_source=[]
    for name in ['SharedMapScene.ts','MapSpriteAnimation.ts','MengzhongWorldMap.ts','TownInteractionUi.ts','MengzhongNpcDialogue.ts','DemoGame.ts']:
        current=(ROOT/'assets/scripts'/name).read_text(encoding='utf-8-sig').replace('\r\n','\n')
        if sources[name]!=current:
            assert name=='DemoGame.ts';variants=[sources[name],sources[name].replace('\n','\r\n'),'\ufeff'+sources[name],'\ufeff'+sources[name].replace('\n','\r\n')];assert any(hashlib.sha256(s.encode()).hexdigest()==before['assets/scripts/'+name] for s in variants),'Compiled shared script not frozen before version';foreign_source.append(name)
    save(REPORT/'compiled.json',{'status':'pass','map':str(ps[0].relative_to(build)),'pngs':len(textures),'completeTsSources':6,'frozenValidatedBuild':str(build),'concurrentMonsterSourceDifference':foreign_source});print('PASS compiled centered portal map, 87 PNGs and frozen complete TS')

def snapshot():
    src=ROOT/'build/web-desktop';dst=OUT/'build-final';assert not dst.exists()
    before={p.relative_to(src).as_posix():sha(p) for p in src.rglob('*') if p.is_file()};assert 'index.html' in before;shutil.copytree(src,dst);assert all(sha(src/p)==h and sha(dst/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'path':str(dst),'port':9526});print('stable complete build',len(before),'files')

def finalize():
    verify();compiled()
    for n in ['verification.json','navigation.json','compiled.json','browser.json','live.json']:assert read(REPORT/n)['status']=='pass',n
    before=read(ART/'before-assets.json');now=inventory();changed={p:{'before':before[p],'after':now[p]} for p in before if p in now and before[p]!=now[p]};added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now));assert all(p.startswith('assets/resources/spine/steel-fang-spider') for p in removed)
    save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in changed.items() if p==MAP},'foreignChanged':{p:v for p,v in changed.items() if p!=MAP},'foreignAdded':added,'ownRemoved':[],'foreignMonsterRemoved':removed,'unchangedExistingAssets':sum(before[p]==now[p] for p in before if p in now)})
    assert sha(ART/'before'/MAP)==before[MAP]
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'processing':'placement-receipt.json','originalApprovedLayout':'outputs/resolved-editor-scene.json and retained approvedLayout in map','newGenerationCalls':0,'runtime':'registration.json and runtime/','immutableBefore':'before/ and before-assets.json','scope':'Only portal visible ground alignment, its depth/collider and 24 local grid cells; original 17 logical anchors/other 92 props/road art/spawn/NPC UI and six-frame policy retained','userBrowserOrSaveOperated':False})
    save(REPORT/'qa-history.json',{'resolved':['Initial consecutive bubble-close-body-click test hit before world-map canvas resize restoration settled; unchanged game code, wait for restored layout before second physical tap; all three final sizes and both entry taps passed','Existing bubble-source verifier originally required an unchanged map/active pointer; extended to accept only this registered portal-position override while still validating original icons/catalog/code hashes'],'runtimeTsChanged':False,'originalFailuresRetained':'qa-history/before-worldmap-layout-settle.log','mobileHardwareTested':False})
    for name in ['town-portal-center.py','town-portal-center-test.cjs','town-portal-center-nav.cjs','town-portal-center-live.cjs']+[p.name for p in (ART/'before-tools').glob('*')]:
        dst=ART/'tools'/name;dst.parent.mkdir(exist_ok=True);shutil.copyfile(ROOT/'tools'/name,dst)
    for name in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/name,ART/name)
    print('portal before/after placement, local collision delta, source chain and validation archived')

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

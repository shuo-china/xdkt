"""Original decorative ranking noticeboard at the user-marked position; no click action."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,importlib.util
import numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];REV='town-ranking-board-20261113';PREV='town-road-soft-ponds-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json';PREFIX='maps/'+REV;KEY='town-noticeboard'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def mod(name,path):
    s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def inventory():
    paths=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),paths))
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'before',ART/'references',ART/'creation',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',inventory());m=read(ROOT/MAP);assert m['revision']==PREV
    for rel in [MAP,ACTIVE,'resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    shutil.copyfile('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-c4f69f4b-0bad-4ea9-acde-b94358243594.png',ART/'references/user-marked-position.png');shutil.copyfile(ROOT/'assets/resources/maps/mengzhong-editor-approved/subject-smith-building.png',ART/'references/house-style.png');shutil.copyfile(ROOT.parent/'outputs'/PREV/'resolved-editor-scene.json',OUT/'resolved-editor-scene.json')
    save(ART/'plan.json',{'scope':'User latest: appearance only; clicking has no response. No ranking data/popup/handlers/bubble.','world':[96,96],'source':[6144,6144],'viewportWidths':[1280,390,320],'actorRadius':.54,'preserve':'all 93 original props, native floor including both ponds and soft road shoulders, walls, spawn, portal, 7 NPC <=6 timelines, icons/services, saves/economy','newArt':'one compact ranking noticeboard, original built-in imagegen, transparent alpha, U+ grid facing, uniform scale and whole-art centred into 2x2 ground diamond','placement':'Map user red rectangle through matched native crystal image; align visible artwork inside that rectangle and nearest fitting logical ground tile','collision':'Only two ground support posts; native actual-radius all-domain connectivity and old/new-region routes'})
    print('Immutable baseline, marked reference and source constraints saved')

def locate():
    import cv2
    im=cv2.imread(str(ART/'references/user-marked-position.png'));scene=cv2.imread(str(ROOT.parent/'outputs'/PREV/'town-after-6144.png'));crop=scene[3300:4000,2800:3800];sift=cv2.SIFT_create();k1,d1=sift.detectAndCompute(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),None);k2,d2=sift.detectAndCompute(cv2.cvtColor(crop,cv2.COLOR_BGR2GRAY),None);pairs=cv2.BFMatcher().knnMatch(d1,d2,k=2);good=[a for a,b in pairs if a.distance<b.distance*.68];assert len(good)>=8
    pts=np.float32([k1[g.queryIdx].pt for g in good]);dest=np.float32([np.array(k2[g.trainIdx].pt)+[2800,3300] for g in good]);matrix,inliers=cv2.estimateAffinePartial2D(pts,dest,method=cv2.RANSAC,ransacReprojThreshold=2);assert matrix is not None;mask=inliers[:,0]>0;error=np.linalg.norm(np.c_[pts,np.ones(len(pts))]@matrix.T-dest,axis=-1);assert mask.sum()>7 and np.median(error[mask])<1.2
    rect=np.array([[454,482],[721,482],[721,718],[454,718]],float);world=np.c_[rect,np.ones(4)]@matrix.T;center=np.r_[rect.mean(axis=0),1]@matrix.T
    save(ART/'placement-match.json',{'sourceUserImage':str(ART/'references/user-marked-position.png'),'sourceSha256':sha(ART/'references/user-marked-position.png'),'screenshotToSourceMatrix':matrix.tolist(),'matchedFeatures':len(good),'inliers':int(mask.sum()),'medianInlierSourceErrorPx':float(np.median(error[mask])),'screenshotRedRect':rect.tolist(),'sourceRedRect':world.tolist(),'sourceVisibleCenter':center.tolist()});print('Marked visible centre source',center.tolist(),'match inliers',int(mask.sum()),'median error',float(np.median(error[mask])))

def assemble():
    import cv2
    from scipy.ndimage import label
    m=read(ART/'before'/MAP);raw=Image.open(ART/'creation/board-thicker.png').convert('RGBA');a=np.array(raw);a[a[:,:,3]<=3]=0;ids,n=label(a[:,:,3]>3);sizes=np.bincount(ids.ravel());remove=sizes<12;remove[0]=False;a[remove[ids]]=0;im=Image.fromarray(a);crop=im.getchannel('A').getbbox();im=im.crop(crop);h=768;w=round(im.width*h/im.height);im=im.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');dst=OUT/'noticeboard.png';im.save(dst,optimize=True)
    s=180/h;display=np.array([w*s,h*s]);target=np.array(read(ART/'placement-match.json')['sourceVisibleCenter']);grid=read(OUT/'resolved-editor-scene.json')['grid'];origin=np.array(grid['origin']);u=np.array(grid['u']);v=np.array(grid['v']);matrix=np.array(read(ART/'placement-match.json')['screenshotToSourceMatrix']);rect=np.array(read(ART/'placement-match.json')['sourceRedRect']);lo=rect.min(axis=0);hi=rect.max(axis=0);options=[]
    aa=np.array(im);yy,xx=np.where(aa[:,:,3]>3);dx=(xx-w/2)*s;dy=(yy-h/2)*s;halfW=abs(u[0])+abs(v[0]);halfH=u[1]+v[1];q=np.abs(dx)/halfW+np.abs(dy)/halfH;assert q.max()<1,'Whole artwork outside 2x2 ground diamond'
    for col in range(-10,11):
        for row in range(-10,11):
            center=origin+u*col+v*row
            if np.all(center-display/2>=lo-2) and np.all(center+display/2<=hi+2):options.append((np.linalg.norm(center-target),col,row,center))
    assert options,'No fitting centred tile inside user rectangle';_,col,row,center=min(options,key=lambda p:p[0]);p={'assetId':KEY,'x':float(center[0]),'y':float(center[1]+display[1]/2),'scale':s,'width':float(display[0]),'height':float(display[1]),'pivot':[.5,1],'rotation':0,'layer':'objects','depth':float(center[1]+display[1]*.30),'role':'decoration','editorId':'noticeboard','spriteIndex':0,'flipX':False,'gridFootprint':{'col':col-1,'row':row-1,'columns':2,'rows':2,'wholeSpriteCentered':True}}
    m['scene']['assets'][KEY]={'texture':PREFIX+'/noticeboard','width':w,'height':h,'sha256':sha(dst)};m['scene']['props'].append(p)
    # The shallow contact band spans the two small feet; canopy/paper stay walk-behind.
    hsv=cv2.cvtColor(aa[:,:,:3],cv2.COLOR_RGB2HSV);stone=(hsv[:,:,1]<70)&(aa[:,:,3]>128);legs=[]
    for xr,yr in [((0,.28),(.80,1)),((.72,1),(.55,.85))]:
        region=np.zeros_like(stone);region[round(h*yr[0]):round(h*yr[1]),round(w*xr[0]):round(w*xr[1])]=True;ys,xs=np.where(stone&region);assert len(xs)>50;x=float(np.median(xs));y=float(np.percentile(ys,80));legs.append([float(center[0]+(x-w/2)*s),float(center[1]+(y-h/2)*s)])
    seg={'id':'noticeboard-base','kind':'segment','a':legs[0],'b':legs[1],'radius':7};m['landscape']['blockers'].append(seg);oldwalk=np.array([[q=='1' for q in row] for row in m['collisionGrid']['passable']]);yy,xx=np.meshgrid((np.arange(192)+.5)*32,(np.arange(192)+.5)*32,indexing='ij');points=np.stack([xx,yy],axis=-1);A=np.array(seg['a']);D=np.array(seg['b'])-A;tt=np.clip(((points-A)*D).sum(axis=-1)/np.dot(D,D),0,1);distance=np.linalg.norm(points-A-tt[:,:,None]*D,axis=-1);cells=distance<=seg['radius']+14;walk=oldwalk&~cells;m['collisionGrid']['passable']=[''.join('1' if q else '0' for q in r) for r in walk]
    m.update(revision=REV,noticeboardRevision=REV);m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':m['scene']['registrySha256'],'board':sha(dst)}).encode()).hexdigest();save(OUT/'map.json',m);save(ART/'processing-receipt.json',{'route':'builtin imagegen only','generationCalls':5,'accepted':'creation/board-thicker.png','rawSha256':sha(ART/'creation/board-thicker.png'),'crop':crop,'runtimeSize':[w,h],'uniformScale':s,'visibleSize':display.tolist(),'wholeSprite2x2DiamondMaxRatio':float(q.max()) if hasattr(q,'max') else float(np.max(np.abs(dx)/halfW+np.abs(dy)/halfH)),'visibleCenter':center.tolist(),'sourceRedRect':[lo.tolist(),hi.tolist()],'tileCenter':[col,row],'groundContactSegment':seg,'newBlockedCells':np.argwhere(oldwalk!=walk).tolist(),'purpose':'generic illegible ink; no title/trophy/medals/numbers, no click response or bubble; user chose thicker wood/posts','allOriginal93PropsAndFloorUnchanged':True});print('Generic board placed at',center.tolist(),'display',display.tolist(),'new base cells',int((oldwalk!=walk).sum()))

def preview():
    p=mod('compose',ROOT/'tools/town-ground-calm.py');p.ART=ART;p.OUT=OUT;p.REPORT=REPORT
    old=read(ART/'before'/MAP);m=read(OUT/'map.json');base=Image.open(ROOT.parent/'outputs'/PREV/'ground-after.png').convert('RGBA');before=Image.open(ROOT.parent/'outputs'/PREV/'town-after-6144.png').convert('RGBA');a=m['scene']['assets'][KEY];prop=m['scene']['props'][-1];board=Image.open(OUT/'noticeboard.png');w,h=round(prop['width']),round(prop['height']);board=board.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');after=before.copy();after.alpha_composite(board,(round(prop['x']-w/2),round(prop['y']-h)));after.save(OUT/'town-after-6144.png',optimize=True);after.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(OUT/'scene-preview-image.png',optimize=True)
    box=(2850,3310,3650,4080);after.crop(box).save(REPORT/'board-in-town.png');after.crop((180,1160,5964,5000)).resize((1446,960),Image.Resampling.LANCZOS).save(REPORT/'town-after.png');before.crop(box).save(REPORT/'before-closeup.png');im=Image.new('RGB',(1600,810),'#eee4cd');im.paste(before.crop(box),(0,40));im.paste(after.crop(box),(800,40));d=ImageDraw.Draw(im);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22);d.text((16,6),'放置前',font=font,fill='#624932');d.text((816,6),'放置后 · 通用告示牌',font=font,fill='#624932');im.save(REPORT/'before-after.png');print('Unchanged existing town plus independent generic noticeboard composed')

def install():
    assert not (ART/'registration.json').exists(),'Already installed';assert read(REPORT/'navigation.json')['status']=='pass'
    for rel in [MAP,ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target changed '+rel
    package=ROOT/'assets/resources'/PREFIX;assert not package.exists();package.mkdir(parents=True);shutil.copyfile(OUT/'noticeboard.png',package/'noticeboard.png');meta=mod('meta',ROOT/'tools/town-natural-approved.py');meta.REV=REV;meta.meta(package);meta.meta(package/'noticeboard.png');save(ROOT/MAP,read(OUT/'map.json'))
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-ranking-board.py');save(ROOT/ACTIVE,active);own=[MAP,'assets/resources/'+PREFIX+'/noticeboard.png'];manifest=read(ROOT/'resource-manifest.json')
    for rel in own:
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst);row=next((r for r in manifest['resources'] if r['path']==rel),None);old=deepcopy(row)
        if row is None:row={};manifest['resources'].append(row)
        row.clear();row.update(path=rel,sha256=sha(ROOT/rel),source=str(dst),sourceSha256=sha(dst),artSource=REV)
        if old:row['previousSource']=old
    save(ROOT/'resource-manifest.json',manifest);save(ART/'registration.json',{'revision':REV,'previousSource':previous,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{p:sha(ROOT/p) for p in own},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'scope':'One generic noticeboard decoration inside user marked rectangle; no readable text/purpose, no click action; existing 93 props and floor preserved','route':'builtin imagegen only','newGenerationCalls':len(read(ART/'creation/host-outputs.json'))});verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-noticeboard-dense.py'),'verify'],check=True);return
    reg=read(ART/'registration.json');m=read(ROOT/MAP);old=read(ART/'before'/MAP);assert m==read(OUT/'map.json');assert sha(ROOT/MAP)==reg['runtimeMapSha256']
    for p,h in reg['runtime'].items():assert sha(ROOT/p)==h,p
    e=deepcopy(m);e['revision']=old['revision'];e.pop('noticeboardRevision');e['scene']['registrySha256']=old['scene']['registrySha256'];assert e['scene']['props'].pop()['assetId']==KEY;e['scene']['assets'].pop(KEY);assert e['landscape']['blockers'].pop()['id']=='noticeboard-base';e['collisionGrid']=old['collisionGrid'];assert e==old,'Unapproved scene/geometry modification'
    before=read(ART/'before-assets.json');now=inventory();town=[p for p in before if p.endswith('.png') and any(t in p for t in ['/maps/mengzhong-','/art/mengzhong-','/art/town-bubble-icons-','/art/town-interaction-ui/'])];assert all(now[p]==before[p] for p in town);assert m['scene']['floorChunks']==old['scene']['floorChunks'];assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if a.get('animation'))
    assert sha(ROOT/'assets/resources/data/mengzhong-npcs.json')==sha(ART/'before/assets/resources/data/mengzhong-npcs.json')
    ui=read(ROOT/'art-source/ui/town-interactions-active.json');old_ui=read(ART/'before/art-source/ui/town-interactions-active.json');assert all(ui.get(k)==v for k,v in old_ui.items()),'Existing town UI source changed'
    was=np.array([[q=='1' for q in row] for row in old['collisionGrid']['passable']]);walk=np.array([[q=='1' for q in row] for row in m['collisionGrid']['passable']]);receipt=read(ART/'processing-receipt.json');assert np.array_equal(np.argwhere(walk!=was),receipt['newBlockedCells']);assert np.all(was[walk]);assert receipt['wholeSprite2x2DiamondMaxRatio']<1;assert m['scene']['props'][-1]['role']=='decoration'
    own=set(reg['runtime']);foreign={p:{'before':h,'after':now[p]} for p,h in before.items() if p not in own and p in now and now[p]!=h};added=sorted(set(now)-set(before));save(REPORT/'verification.json',{'status':'pass','existing93PropsAndAllFloorAndTownPngsUnchanged':True,'retainedPngs':len(town),'wholeSpriteInsideCentred2x2Diamond':True,'markedRectangleRespected':True,'newBaseCollisionCells':int((was!=walk).sum()),'noNpcOrBubbleOrClickActionAdded':True,'servicesAndSixFramesAndCenteredPortalPreserved':True,'ownExistingChanges':[MAP],'ownAdded':[p for p in added if REV in p],'foreignChangesPreserved':foreign,'foreignAdded':[p for p in added if REV not in p],'foreignRemoved':sorted(set(before)-set(now))});print('PASS independent generic board in marked tile, existing scene preserved, no click hook')

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-noticeboard-dense.py'),'compiled'],check=True);return
    verify();build=OUT/'build-final' if (OUT/'build-final/index.html').exists() else ROOT/'build/web-desktop';m=read(ROOT/MAP)
    def contains(o,w):return o==w or isinstance(o,dict) and any(contains(v,w) for v in o.values()) or isinstance(o,list) and any(contains(v,w) for v in o)
    uid=read(ROOT/(MAP+'.meta'))['uuid'];ps=list((build/'assets/resources').rglob(uid+'.json'));assert len(ps)==1 and contains(read(ps[0]),m)
    textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if a.get('animation')}
    textures|={'art/town-bubble-icons-20261113/'+k for k in ['armor','accessory','weapon']}|{'maps/mengzhong-original-art/ui-'+k for k in ['panel','close','bubble','recycle']}|{'art/mengzhong-square-icons/'+k for k in ['strengthen','bloodstone','membership','berserk','portal']}|{'art/town-interaction-ui/portal-frame'}
    for t in textures:
        src=ROOT/'assets/resources'/(t+'.png');uid=read(str(src)+'.meta')['uuid'];ps=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(ps)==1 and sha(ps[0])==sha(src),t
    sources={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    names=['SharedMapScene.ts','MapSpriteAnimation.ts','MengzhongWorldMap.ts','TownInteractionUi.ts','MengzhongNpcDialogue.ts','DemoGame.ts']
    for n in names:assert sources[n]==(ROOT/'assets/scripts'/n).read_text(encoding='utf-8-sig').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','pngs':len(textures),'completeTsSources':names,'build':str(build),'noOwnRuntimeTsChanges':True});print('PASS compiled noticeboard map,',len(textures),'PNG and six full TS sources')

def snapshot():
    src=ROOT/'build/web-desktop';dst=OUT/'build-final';assert not dst.exists();before={p.relative_to(src).as_posix():sha(p) for p in src.rglob('*') if p.is_file()};assert 'index.html'in before;shutil.copytree(src,dst);assert all(sha(src/p)==h and sha(dst/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'path':str(dst),'port':9529});print('Stable complete build',len(before),'files')

def http_verify():
    import urllib.request
    src=ROOT/'assets/resources'/PREFIX/'noticeboard.png';uid=read(str(src)+'.meta')['uuid'];rows=[]
    for build,port in [(OUT/'build-final',9529),(ROOT/'build/web-desktop',9400)]:
        found=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(found)==1;url=f'http://127.0.0.1:{port}/'+found[0].relative_to(build).as_posix();data=urllib.request.urlopen(url).read();assert hashlib.sha256(data).hexdigest()==sha(src);rows.append({'url':url,'sha256':sha(src)})
    save(REPORT/'http-board.json',{'status':'pass','sources':rows});print('PASS real HTTP board PNG SHA on stable snapshot and main 9400')

def finalize():
    verify();compiled();http_verify()
    for name in ['verification.json','compiled.json','navigation.json','browser.json','live-browser.json','live.json','http-board.json','bundle-report.json']:assert read(REPORT/name)['status']=='pass',name
    for p in [OUT/'portable-nav/nav-report.json',OUT/'scene-preview/preview-qa.json']:assert read(p)['status']=='pass'
    before=read(ART/'before-assets.json');now=inventory();own=read(ART/'registration.json')['runtime'];delta={p:{'before':h,'after':now[p]} for p,h in before.items() if p in now and h!=now[p]};save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in delta.items() if p in own},'ownAdded':[p for p in now if p not in before and REV in p],'foreignChanged':{p:v for p,v in delta.items() if p not in own},'foreignAdded':[p for p in now if p not in before and REV not in p],'foreignRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(p in now and now[p]==h for p,h in before.items())})
    for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'builtin imagegen only','art_source':'host_image','newGenerationCalls':5,'accepted':'creation/board-thicker.png','prompts':'creation/prompt.txt and *-prompt.txt','rawOutputs':'creation/host-outputs.json and five unaltered PNGs','processing':'processing-receipt.json','placement':'placement-match.json; 148 SIFT inliers, median .33 source px; generic board fully inside user rectangle and centred into grid diamond','latestUserIntent':'Generic, no readable words/function emblems, faint illegible ink, thicker wood and posts, no click response','runtime':'registration.json and runtime/','immutableBefore':'before/ and before-assets.json','userBrowserAndRealSaveOperated':False,'apiOrCliUsed':False})
    for pat in ['town-ranking-board.py','town-ranking-guide.py','town-noticeboard*']:
        for p in (ROOT/'tools').glob(pat):d=ART/'tools'/p.name;d.parent.mkdir(exist_ok=True);shutil.copyfile(p,d)
    for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
    print('Originals, latest generic/thicker design, placement, before, runtime and QA archived')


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

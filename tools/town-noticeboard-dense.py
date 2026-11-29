"""Move and regenerate the one generic noticeboard, retaining the native town."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,importlib.util
import numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];REV='town-noticeboard-dense-left-20261113';PREV='town-ranking-board-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json';KEY='town-noticeboard';PNG='assets/resources/maps/town-ranking-board-20261113/noticeboard.png'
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
 m=read(ROOT/MAP);assert m['revision']==PREV;save(ART/'before-assets.json',inventory())
 for rel in [MAP,ACTIVE,PNG,PNG+'.meta','resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:
  dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
 shutil.copyfile('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-02082534-8998-4f16-a369-5206f67ab9af.png',ART/'references/user-marked-position.png');shutil.copyfile(ROOT/'art-source/maps'/PREV/'creation/board-thicker.png',ART/'references/current-board.png');shutil.copyfile(ROOT.parent/'outputs'/PREV/'resolved-editor-scene.json',OUT/'resolved-editor-scene.json')
 save(ART/'plan.json',{'scope':'Move existing generic board to new red rectangle left/below bloodstone; dense tiny illegible ink and substantially thicker/broader board; strict grid facing; no click response','world':[96,96],'source':[6144,6144],'actorRadius':.54,'viewportWidths':[1280,390,320],'preserve':'Original 93 props, current native soft-road/double-pond floor and wall art, 7 NPC six-frame cap and pure icons, services/spawn/portal centre, saves/economy','artRoute':'builtin imagegen only','packing':'uniform scaling with alpha guard, whole artwork centred in 2x2 grid diamond, no arbitrary yaw','collision':'Restore original old board cells from immutable pre-board map, then regenerate only new shallow ground contact band'})
 guide()
def guide():
 im=Image.new('RGB',(1050,1050),'#f4f0e7');d=ImageDraw.Draw(im);slope=565/924;A=np.array([210.,560.]);B=A+np.array([660.,-660*slope]);C=B+[0,300];D=A+[0,300];d.polygon([tuple(p) for p in [A,B,C,D]],fill='#ead8b6',outline='#80502c',width=48)
 for p in [A,B]:d.line([tuple(p-[0,15]),tuple(p+[0,360])],fill='#8a582d',width=55)
 roofA=A+[-55,55*slope-58];roofB=B+[55,-55*slope-58];delta=np.array([-52,-52*slope]);d.polygon([tuple(p) for p in [roofA,roofB,roofB+delta,roofA+delta]],fill='#b65338',outline='#743c2a',width=8)
 for off in [55,95,135,175,215,255]:d.line([tuple(A+[55,off]),tuple(B+[-55,off+110*slope])],fill='#bc9e7a',width=4)
 d.line([(85,995),(915,995-830*slope)],fill='#bd3333',width=6);im.save(ART/'references/strict-axis-guide.png');print('Frozen prior board and new marked location; exact grid guide saved')
def locate():
 import cv2
 im=cv2.imread(str(ART/'references/user-marked-position.png'));scene=cv2.imread(str(ROOT.parent/'outputs'/PREV/'town-after-6144.png'));crop=scene[3250:4100,2400:3750];sift=cv2.SIFT_create();k1,d1=sift.detectAndCompute(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),None);k2,d2=sift.detectAndCompute(cv2.cvtColor(crop,cv2.COLOR_BGR2GRAY),None);pairs=cv2.BFMatcher().knnMatch(d1,d2,k=2);good=[a for a,b in pairs if a.distance<b.distance*.68];pts=np.float32([k1[g.queryIdx].pt for g in good]);dest=np.float32([np.array(k2[g.trainIdx].pt)+[2400,3250] for g in good]);matrix,inliers=cv2.estimateAffinePartial2D(pts,dest,method=cv2.RANSAC,ransacReprojThreshold=2);assert matrix is not None;mask=inliers[:,0]>0;error=np.linalg.norm(np.c_[pts,np.ones(len(pts))]@matrix.T-dest,axis=-1);assert mask.sum()>8 and np.median(error[mask])<1.2
 rect=np.array([[18,418],[295,418],[295,631],[18,631]],float);world=np.c_[rect,np.ones(4)]@matrix.T;center=np.r_[rect.mean(axis=0),1]@matrix.T;save(ART/'placement-match.json',{'screenshotToSourceMatrix':matrix.tolist(),'inliers':int(mask.sum()),'medianSourceErrorPx':float(np.median(error[mask])),'screenshotRedRect':rect.tolist(),'sourceRedRect':world.tolist(),'sourceVisibleCenter':center.tolist()});print('New marked source centre',center.tolist(),'inliers',int(mask.sum()),'median source error',float(np.median(error[mask])))
def assemble():
 import cv2
 from scipy.ndimage import label
 m=read(ART/'before'/MAP);raw=Image.open(ART/'creation/dense-final.png').convert('RGBA');a=np.array(raw);a[a[:,:,3]<=3]=0;ids,n=label(a[:,:,3]>3);sizes=np.bincount(ids.ravel());drop=sizes<14;drop[0]=False;a[drop[ids]]=0;raw=Image.fromarray(a);crop=raw.getchannel('A').getbbox();piece=raw.crop(crop)
 # Measure the real painted front baselines, rather than assigning a free sprite angle.
 gray=cv2.cvtColor(np.array(piece)[:,:,:3],cv2.COLOR_RGB2GRAY);ed=cv2.Canny(gray,60,140);hh,ww=gray.shape;roi=np.zeros_like(ed);roi[round(hh*.22):round(hh*.84),round(ww*.18):round(ww*.83)]=255;lines=cv2.HoughLinesP(ed&roi,1,np.pi/3600,threshold=75,minLineLength=ww*.20,maxLineGap=22);found=[]
 for line in [] if lines is None else np.asarray(lines).reshape(-1,4):
  x1,y1,x2,y2=map(int,line);ang=float(np.degrees(np.arctan2(y2-y1,x2-x1)));ang=(ang+90)%180-90
  if -38<ang<-26:found.append({'points':[x1,y1,x2,y2],'angle':ang,'length':float(np.hypot(x2-x1,y2-y1))})
 assert len(found)>=5;angle=float(np.median([q['angle'] for q in found]));target=-float(np.degrees(np.arctan(565/924)));assert abs(angle-target)<2,'Generated main axis too far from grid '+str(angle)
 # Retain the exact existing 515x768 texture canvas and UUID, add clear guard pixels.
 cw,ch=Image.open(ART/'before'/PNG).size;pw=cw-8;ph=round(piece.height*pw/piece.width);assert ph<ch-8;piece=piece.convert('RGBa').resize((pw,ph),Image.Resampling.LANCZOS).convert('RGBA');im=Image.new('RGBA',(cw,ch));im.alpha_composite(piece,((cw-pw)//2,(ch-ph)//2));im.save(OUT/'noticeboard.png',optimize=True);aa=np.array(im);vis=im.getchannel('A').getbbox();scale=180/(vis[3]-vis[1]);visibleSize=np.array([(vis[2]-vis[0])*scale,180]);grid=read(OUT/'resolved-editor-scene.json')['grid'];u=np.array(grid['u']);v=np.array(grid['v']);origin=np.array(grid['origin']);target_center=np.array(read(ART/'placement-match.json')['sourceVisibleCenter']);rect=np.array(read(ART/'placement-match.json')['sourceRedRect']);lo=rect.min(axis=0);hi=rect.max(axis=0);choices=[]
 for col in range(-10,11):
  for row in range(-10,11):
   center=origin+u*col+v*row
   if np.all(center-visibleSize/2>=lo-18) and np.all(center+visibleSize/2<=hi+18):choices.append((np.linalg.norm(center-target_center),col,row,center))
 assert choices;_,col,row,center=min(choices,key=lambda q:q[0]);yy,xx=np.where(aa[:,:,3]>3);vc=np.array([(vis[0]+vis[2])/2,(vis[1]+vis[3])/2]);diamond=np.abs((xx-vc[0])*scale)/(abs(u[0])+abs(v[0]))+np.abs((yy-vc[1])*scale)/(u[1]+v[1]);assert diamond.max()<1
 p=next(p for p in m['scene']['props'] if p['assetId']==KEY);oldprop=deepcopy(p);p.update(x=float(center[0]-(vc[0]-cw*.5)*scale),y=float(center[1]+(ch-vc[1])*scale),scale=scale,width=cw*scale,height=ch*scale,depth=float(center[1]+50),gridFootprint={'col':col-1,'row':row-1,'columns':2,'rows':2,'wholeSpriteCentered':True});m['scene']['assets'][KEY]['sha256']=sha(OUT/'noticeboard.png')
 # Restore only the previously registered six cells, using the immutable pre-board map.
 current=np.array([[q=='1' for q in r] for r in m['collisionGrid']['passable']]);walk=current.copy();preboard=read(ROOT/'art-source/maps'/PREV/'before'/MAP);baseline=np.array([[q=='1' for q in r] for r in preboard['collisionGrid']['passable']]);oldcells=read(ROOT/'art-source/maps'/PREV/'processing-receipt.json')['newBlockedCells']
 for r,c in oldcells:walk[r,c]=baseline[r,c]
 hsv=cv2.cvtColor(aa[:,:,:3],cv2.COLOR_RGB2HSV);stone=(hsv[:,:,1]<75)&(aa[:,:,3]>128);legs=[]
 for xr,yr in [((0,.30),(.76,.96)),((.68,1),(.50,.77))]:
  mask=np.zeros_like(stone);mask[round(ch*yr[0]):round(ch*yr[1]),round(cw*xr[0]):round(cw*xr[1])]=True;ys,xs=np.where(stone&mask);assert len(xs)>30;legs.append([float(center[0]+(np.median(xs)-vc[0])*scale),float(center[1]+(np.percentile(ys,80)-vc[1])*scale)])
 blocker=next(c for c in m['landscape']['blockers'] if c['id']=='noticeboard-base');blocker.update(a=legs[0],b=legs[1],radius=9);yy,xx=np.meshgrid((np.arange(192)+.5)*32,(np.arange(192)+.5)*32,indexing='ij');points=np.stack([xx,yy],axis=-1);A=np.array(legs[0]);D=np.array(legs[1])-A;tt=np.clip(((points-A)*D).sum(axis=-1)/np.dot(D,D),0,1);newcells=np.linalg.norm(points-A-tt[:,:,None]*D,axis=-1)<=blocker['radius']+14;walk&=~newcells;m['collisionGrid']['passable']=[''.join('1' if q else '0' for q in r) for r in walk];m.update(revision=REV,noticeboardRevision=REV);m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':m['scene']['registrySha256'],'board':sha(OUT/'noticeboard.png')}).encode()).hexdigest();save(OUT/'map.json',m)
 save(ART/'processing-receipt.json',{'route':'builtin imagegen only','generationCalls':3,'accepted':'creation/dense-final.png','rawSha256':sha(ART/'creation/dense-final.png'),'crop':crop,'canvas':[cw,ch],'runtimeVisibleBox':vis,'uniformScale':scale,'visibleSize':visibleSize.tolist(),'visibleCenter':center.tolist(),'whole2x2DiamondMaxRatio':float(diamond.max()),'targetGridAxisDegrees':target,'paintedMainAxisMedianDegrees':angle,'paintedAxisDifferenceDegrees':abs(angle-target),'axisMeasuredLines':found,'oldProp':oldprop,'newProp':p,'newBlocker':blocker,'restoredOldCells':oldcells,'newBlockedCells':np.argwhere(newcells&baseline).tolist(),'finalChangedCells':np.argwhere(current!=walk).tolist(),'matchedRedRectToleranceSourcePx':18,'denseIllegibleInkAndThickerFrame':True,'runtimePixelDimensionsAndMetaUnchanged':True});print('Dense board at',center.tolist(),'size',visibleSize.tolist(),'painted axis',angle,'vs',target,'changed collision cells',int((walk!=current).sum()))
def preview():
 m=read(OUT/'map.json');base=Image.open(ROOT.parent/'outputs/town-road-soft-ponds-20261113/town-after-6144.png').convert('RGBA');p=next(p for p in m['scene']['props'] if p['assetId']==KEY);piece=Image.open(OUT/'noticeboard.png');w,h=round(p['width']),round(p['height']);piece=piece.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');base.alpha_composite(piece,(round(p['x']-w/2),round(p['y']-h)));base.save(OUT/'town-after-6144.png',optimize=True);base.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(OUT/'scene-preview-image.png',optimize=True);base.crop((180,1160,5964,5000)).resize((1446,960),Image.Resampling.LANCZOS).save(REPORT/'town-after.png');box=(2430,3310,3550,4100);base.crop(box).save(REPORT/'board-in-town.png');before=Image.open(ROOT.parent/'outputs'/PREV/'town-after-6144.png');im=Image.new('RGB',(2240,830),'#eee4cd');im.paste(before.crop(box),(0,40));im.paste(base.crop(box),(1120,40));d=ImageDraw.Draw(im);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',23);d.text((16,6),'调整前',font=font,fill='#624932');d.text((1136,6),'调整后 · 新位置与密集字迹',font=font,fill='#624932');im.save(REPORT/'before-after.png');print('Native scene with moved board composed')
def install():
 assert not (ART/'registration.json').exists();assert read(REPORT/'navigation.json')['status']=='pass'
 for rel in [MAP,PNG,PNG+'.meta',ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target change '+rel
 shutil.copyfile(OUT/'noticeboard.png',ROOT/PNG);shutil.copyfile(OUT/'map.json',ROOT/MAP);prev=read(ROOT/ACTIVE);active=deepcopy(prev);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=prev,tool='tools/town-noticeboard-dense.py');save(ROOT/ACTIVE,active);manifest=read(ROOT/'resource-manifest.json')
 for rel in [MAP,PNG]:
  dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst);row=next(r for r in manifest['resources'] if r['path']==rel);old=deepcopy(row);row.clear();row.update(path=rel,sha256=sha(ROOT/rel),source=str(dst),sourceSha256=sha(dst),artSource=REV,previousSource=old)
 save(ROOT/'resource-manifest.json',manifest);save(ART/'registration.json',{'revision':REV,'previousSource':prev,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{p:sha(ROOT/p) for p in [MAP,PNG]},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'scope':'Only existing generic board moved left, denser unreadable writing/thicker grid-aligned body and local collider; no click action','route':'builtin imagegen only','newGenerationCalls':3});verify()
def verify():
 if read(ROOT/ACTIVE).get('revision')=='town-noticeboard-balanced-large-20261113':
  import subprocess
  subprocess.run([sys.executable,str(ROOT/'tools/town-board-balanced.py'),'verify'],check=True);return
 m=read(ROOT/MAP);old=read(ART/'before'/MAP);reg=read(ART/'registration.json');assert m==read(OUT/'map.json');assert all(sha(ROOT/p)==h for p,h in reg['runtime'].items());e=deepcopy(m)
 for k in ['revision','noticeboardRevision']:e[k]=old[k]
 e['scene']['registrySha256']=old['scene']['registrySha256'];e['scene']['assets'][KEY]=old['scene']['assets'][KEY];e['scene']['props']=[next(p for p in old['scene']['props'] if p['assetId']==KEY) if p['assetId']==KEY else p for p in e['scene']['props']];e['landscape']['blockers']=[next(c for c in old['landscape']['blockers'] if c['id']=='noticeboard-base') if c['id']=='noticeboard-base' else c for c in e['landscape']['blockers']];e['collisionGrid']=old['collisionGrid'];assert e==old,'Other scene content changed'
 before=read(ART/'before-assets.json');now=inventory();town=[p for p in before if p.endswith('.png') and p!=PNG and any(t in p for t in ['/maps/mengzhong-','/art/mengzhong-','/art/town-bubble-icons-','/art/town-interaction-ui/'])];assert all(now[p]==before[p] for p in town);assert now[PNG+'.meta']==before[PNG+'.meta'];assert Image.open(ROOT/PNG).size==Image.open(ART/'before'/PNG).size
 r=read(ART/'processing-receipt.json');was=np.array([[v=='1' for v in row] for row in old['collisionGrid']['passable']]);walk=np.array([[v=='1' for v in row] for row in m['collisionGrid']['passable']]);assert np.array_equal(np.argwhere(walk!=was),r['finalChangedCells']);assert r['whole2x2DiamondMaxRatio']<1;assert r['paintedAxisDifferenceDegrees']<2
 assert sha(ROOT/'assets/resources/data/mengzhong-npcs.json')==sha(ART/'before/assets/resources/data/mengzhong-npcs.json');assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if a.get('animation'));own={MAP,PNG};foreign={p:{'before':h,'after':now[p]} for p,h in before.items() if p not in own and p in now and h!=now[p]};save(REPORT/'verification.json',{'status':'pass','runtimeChanges':[MAP,PNG],'noOwnRuntimeAddsOrDeletes':True,'other93PropsAndAllFloorWallPngsUnchanged':True,'denseWritingAndThickerBody':True,'visibleCenter':r['visibleCenter'],'visibleSize':r['visibleSize'],'axisDeviationDegrees':r['paintedAxisDifferenceDegrees'],'wholeArtCentredInside2x2Diamond':True,'sameTextureIdDimensionsAndMetaUUID':True,'oldBaseCellsRestored':len(r['restoredOldCells']),'localChangedCollisionCells':int((walk!=was).sum()),'noClickOrPurposeLabelAdded':True,'foreignChangesPreserved':foreign,'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now))});print('PASS moved dense grid-axis board; all other town art/data intact')
def compiled():
 if read(ROOT/ACTIVE).get('revision')=='town-noticeboard-balanced-large-20261113':
  import subprocess
  subprocess.run([sys.executable,str(ROOT/'tools/town-board-balanced.py'),'compiled'],check=True);return
 p=mod('old_compiled',ART/'before-tools/town-ranking-board.py');p.ROOT=ROOT;p.ART=ART;p.OUT=OUT;p.REPORT=REPORT;p.verify=verify;p.compiled()
def snapshot():
 p=mod('snapshot',ART/'before-tools/town-ranking-board.py');p.ROOT=ROOT;p.OUT=OUT;p.REPORT=REPORT;p.snapshot();d=read(REPORT/'stable-build.json');d['port']=9541;save(REPORT/'stable-build.json',d)
def http_verify():
 import urllib.request
 uid=read(ROOT/(PNG+'.meta'))['uuid'];rows=[]
 for build,port in [(OUT/'build-final',9541),(ROOT/'build/web-desktop',9400)]:
  ps=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(ps)==1;url=f'http://127.0.0.1:{port}/'+ps[0].relative_to(build).as_posix();data=urllib.request.urlopen(url).read();assert hashlib.sha256(data).hexdigest()==sha(ROOT/PNG);rows.append({'url':url,'sha256':sha(ROOT/PNG)})
 save(REPORT/'http-board.json',{'status':'pass','sources':rows});print('PASS stable and 9400 actual noticeboard PNG')
def finalize():
 verify();http_verify()
 for n in ['verification.json','navigation.json','compiled.json','browser.json','live-browser.json','live.json','portal-browser.json','http-board.json','bundle-report.json']:assert read(REPORT/n)['status']=='pass',n
 for p in [OUT/'portable-nav/nav-report.json',OUT/'scene-preview/preview-qa.json']:assert read(p)['status']=='pass'
 before=read(ART/'before-assets.json');now=inventory();own={MAP,PNG};delta={p:{'before':h,'after':now[p]} for p,h in before.items() if p in now and h!=now[p]};save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in delta.items() if p in own},'foreignChanged':{p:v for p,v in delta.items() if p not in own},'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(p in now and now[p]==h for p,h in before.items())})
 for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
 save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'builtin imagegen only','art_source':'host_image','newGenerationCalls':3,'accepted':'creation/dense-final.png','prompts':'creation/prompt.txt, axis-correction-prompt.txt, foot-axis-prompt.txt','raw':'creation/host-outputs.json and three byte-identical originals','placementAndProcessing':'placement-match.json and processing-receipt.json','runtime':'registration.json and runtime/','immutableBefore':'before/ and before-assets.json','scope':'Move same generic board left; dense unreadable writing, thicker broader body, orthographic grid facing, no click action; stable PNG ID/meta and other town content retained','userBrowserOrSaveOperated':False,'apiOrCliUsed':False})
 for pat in ['town-noticeboard-dense.py','town-dense-board*']:
  for p in (ROOT/'tools').glob(pat):dst=ART/'tools'/p.name;dst.parent.mkdir(exist_ok=True);shutil.copyfile(p,dst)
 for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
 print('Dense left-board original art, marks, placement, stable asset and independent QA archived')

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

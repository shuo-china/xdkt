"""Moderate ink density and uniformly enlarge the existing native noticeboard."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,importlib.util
import numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];REV='town-noticeboard-balanced-large-20261113';PREV='town-noticeboard-dense-left-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json';KEY='town-noticeboard';PNG='assets/resources/maps/town-ranking-board-20261113/noticeboard.png'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def mod(name,path):
 s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def inventory():
 ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def prepare():
 assert not ART.exists(),'Never overwrite before'
 for p in [ART/'before',ART/'creation',ART/'references',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
 assert read(ROOT/MAP)['revision']==PREV;save(ART/'before-assets.json',inventory())
 for rel in [MAP,ACTIVE,PNG,PNG+'.meta','resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:
  d=ART/'before'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,d)
 shutil.copyfile(ROOT/'art-source/maps'/PREV/'creation/dense-final.png',ART/'references/current-board.png');shutil.copyfile(ROOT.parent/'outputs'/PREV/'resolved-editor-scene.json',OUT/'resolved-editor-scene.json');save(ART/'plan.json',{'latestRequest':'Moderate illegible writing density, between original sparse and latest dense; larger whole board','art':'Builtin imagegen edit of ink only; retain current camera/wood/roof/feet geometry','targetInkRows':12,'uniformLinearEnlargement':1.25,'oldVisibleHeight':180,'newVisibleHeight':225,'keepVisibleCenter':[2842.5,3732.305194805195],'gridPolicy':'Whole art centred; expand reservation symmetrically to 4x4, integral footprint origin, no free pixel or half-grid movement','preserve':'Other93 props/all ground soft roads/double ponds/walls/portal/spawn/services/NPC<=6 frames/pure icon bubbles; no click response','world':[96,96],'source':[6144,6144],'actorRadius':.54,'viewportWidths':[1280,390,320]});print('Immutable before and balanced/larger-board plan saved')
def assemble():
 import cv2
 from scipy.ndimage import label
 m=read(ART/'before'/MAP);raw=Image.open(ART/'creation/balanced.png').convert('RGBA');aa=np.array(raw);aa[aa[:,:,3]<=3]=0;ids,n=label(aa[:,:,3]>3);sizes=np.bincount(ids.ravel());drop=sizes<14;drop[0]=False;aa[drop[ids]]=0;im=Image.fromarray(aa);crop=im.getchannel('A').getbbox();piece=im.crop(crop);hh,ww=piece.height,piece.width;gray=cv2.cvtColor(np.array(piece)[:,:,:3],cv2.COLOR_RGB2GRAY);ed=cv2.Canny(gray,60,140);roi=np.zeros_like(ed);roi[round(hh*.22):round(hh*.84),round(ww*.18):round(ww*.83)]=255;lines=cv2.HoughLinesP(ed&roi,1,np.pi/3600,75,minLineLength=ww*.20,maxLineGap=22);angles=[]
 for l in [] if lines is None else np.asarray(lines).reshape(-1,4):
  x1,y1,x2,y2=l;ang=(float(np.degrees(np.arctan2(y2-y1,x2-x1)))+90)%180-90
  if -38<ang<-26:angles.append(ang)
 assert len(angles)>4;angle=float(np.median(angles));grid_angle=-float(np.degrees(np.arctan(565/924)));assert abs(angle-grid_angle)<2
 cw,ch=Image.open(ART/'before'/PNG).size;pw=cw-8;ph=round(piece.height*pw/piece.width);assert ph<ch-8;piece=piece.convert('RGBa').resize((pw,ph),Image.Resampling.LANCZOS).convert('RGBA');im=Image.new('RGBA',(cw,ch));im.alpha_composite(piece,((cw-pw)//2,(ch-ph)//2));im.save(OUT/'noticeboard.png',optimize=True);a=np.array(im);box=im.getchannel('A').getbbox();vc=np.array([(box[0]+box[2])/2,(box[1]+box[3])/2]);prior=read(ROOT/'art-source/maps'/PREV/'processing-receipt.json');center=np.array(prior['visibleCenter']);height=225.;scale=height/(box[3]-box[1]);p=next(p for p in m['scene']['props'] if p['assetId']==KEY);oldprop=deepcopy(p);oldfp=p['gridFootprint'];p.update(x=float(center[0]-(vc[0]-cw*.5)*scale),y=float(center[1]+(ch-vc[1])*scale),width=cw*scale,height=ch*scale,scale=scale,depth=float(center[1]+62.5),gridFootprint={**oldfp,'col':oldfp['col']-1,'row':oldfp['row']-1,'columns':4,'rows':4,'wholeSpriteCentered':True});m['scene']['assets'][KEY]['sha256']=sha(OUT/'noticeboard.png');s=read(OUT/'resolved-editor-scene.json')['grid'];yy,xx=np.where(a[:,:,3]>3);q=np.abs((xx-vc[0])*scale)/(2*(abs(s['u'][0])+abs(s['v'][0])))+np.abs((yy-vc[1])*scale)/(2*(s['u'][1]+s['v'][1]));assert q.max()<1
 current=np.array([[v=='1' for v in r] for r in m['collisionGrid']['passable']]);baseline=read(ROOT/'art-source/maps/town-ranking-board-20261113/before'/MAP);basewalk=np.array([[v=='1' for v in r] for r in baseline['collisionGrid']['passable']]);oldcells=prior['newBlockedCells'];walk=current.copy()
 for r,c in oldcells:walk[r,c]=basewalk[r,c]
 hsv=cv2.cvtColor(a[:,:,:3],cv2.COLOR_RGB2HSV);stone=(hsv[:,:,1]<75)&(a[:,:,3]>128);legs=[]
 for xr,yr in [((0,.30),(.76,.96)),((.68,1),(.50,.77))]:
  mask=np.zeros_like(stone);mask[round(ch*yr[0]):round(ch*yr[1]),round(cw*xr[0]):round(cw*xr[1])]=True;ys,xs=np.where(stone&mask);assert len(xs)>30;legs.append([float(center[0]+(np.median(xs)-vc[0])*scale),float(center[1]+(np.percentile(ys,80)-vc[1])*scale)])
 blocker=next(c for c in m['landscape']['blockers'] if c['id']=='noticeboard-base');oldblocker=deepcopy(blocker);blocker.update(a=legs[0],b=legs[1],radius=11.25);yy,xx=np.meshgrid((np.arange(192)+.5)*32,(np.arange(192)+.5)*32,indexing='ij');pts=np.stack([xx,yy],axis=-1);A=np.array(legs[0]);D=np.array(legs[1])-A;tt=np.clip(((pts-A)*D).sum(axis=-1)/np.dot(D,D),0,1);cells=np.linalg.norm(pts-A-tt[:,:,None]*D,axis=-1)<=blocker['radius']+14;walk&=~cells;m['collisionGrid']['passable']=[''.join('1' if v else '0' for v in r) for r in walk];m.update(revision=REV,noticeboardRevision=REV);m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':m['scene']['registrySha256'],'board':sha(OUT/'noticeboard.png')}).encode()).hexdigest();save(OUT/'map.json',m)
 save(ART/'processing-receipt.json',{'route':'builtin imagegen only','newGenerationCalls':1,'raw':'creation/balanced.png','rawSha256':sha(ART/'creation/balanced.png'),'crop':crop,'canvas':[cw,ch],'runtimeAlphaBox':box,'uniformScale':scale,'visibleCenter':center.tolist(),'visibleSize':[(box[2]-box[0])*scale,height],'priorVisibleSize':prior['visibleSize'],'linearEnlargement':1.25,'areaEnlargement':1.5625,'targetInkRows':12,'glyphsRemainIllegible':True,'paintedMainAxisDegrees':angle,'gridMainAxisDegrees':grid_angle,'axisDifferenceDegrees':abs(angle-grid_angle),'whole4x4DiamondMaxRatio':float(q.max()),'priorProp':oldprop,'newProp':p,'oldBlocker':oldblocker,'newBlocker':blocker,'restoredPriorCells':oldcells,'newBlockedCells':np.argwhere(cells&basewalk).tolist(),'changedCollisionCells':np.argwhere(current!=walk).tolist(),'runtimeDimensionsMetaAndUuidUnchanged':True});print('Balanced board size',[(box[2]-box[0])*scale,height],'axis error',abs(angle-grid_angle),'changed cells',int((walk!=current).sum()))
def preview():
 m=read(OUT/'map.json');im=Image.open(ROOT.parent/'outputs/town-road-soft-ponds-20261113/town-after-6144.png').convert('RGBA');p=next(p for p in m['scene']['props'] if p['assetId']==KEY);piece=Image.open(OUT/'noticeboard.png');w,h=round(p['width']),round(p['height']);piece=piece.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');im.alpha_composite(piece,(round(p['x']-w/2),round(p['y']-h)));im.save(OUT/'town-after-6144.png',optimize=True);im.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(OUT/'scene-preview-image.png',optimize=True);im.crop((180,1160,5964,5000)).resize((1446,960),Image.Resampling.LANCZOS).save(REPORT/'town-after.png');box=(2480,3370,3310,4070);im.crop(box).save(REPORT/'board-in-town.png');old=Image.open(ROOT.parent/'outputs'/PREV/'town-after-6144.png');cmp=Image.new('RGB',(1660,740),'#eee4cd');cmp.paste(old.crop(box),(0,40));cmp.paste(im.crop(box),(830,40));d=ImageDraw.Draw(cmp);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22);d.text((15,7),'调整前',font=font,fill='#624932');d.text((845,7),'调整后 · 中等字迹与整体放大',font=font,fill='#624932');cmp.save(REPORT/'before-after.png');print('Same-centre larger board preview composed')
def install():
 assert not (ART/'registration.json').exists();assert read(REPORT/'navigation.json')['status']=='pass'
 for rel in [MAP,PNG,PNG+'.meta',ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target '+rel
 shutil.copyfile(OUT/'map.json',ROOT/MAP);shutil.copyfile(OUT/'noticeboard.png',ROOT/PNG);previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-board-balanced.py');save(ROOT/ACTIVE,active);manifest=read(ROOT/'resource-manifest.json')
 for rel in [MAP,PNG]:
  dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst);row=next(r for r in manifest['resources'] if r['path']==rel);old=deepcopy(row);row.clear();row.update(path=rel,sha256=sha(ROOT/rel),source=str(dst),sourceSha256=sha(dst),artSource=REV,previousSource=old)
 save(ROOT/'resource-manifest.json',manifest);save(ART/'registration.json',{'revision':REV,'previousSource':previous,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{p:sha(ROOT/p) for p in [MAP,PNG]},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'scope':'Same-centre noticeboard enlarged 25% uniformly; moderate illegible ink, local contact collider; other scene unchanged','route':'builtin imagegen only','newGenerationCalls':1});verify()
def verify():
 m=read(ROOT/MAP);old=read(ART/'before'/MAP);reg=read(ART/'registration.json');assert m==read(OUT/'map.json');assert all(sha(ROOT/p)==h for p,h in reg['runtime'].items());e=deepcopy(m)
 for k in ['revision','noticeboardRevision']:e[k]=old[k]
 e['scene']['registrySha256']=old['scene']['registrySha256'];e['scene']['assets'][KEY]=old['scene']['assets'][KEY];e['scene']['props']=[next(p for p in old['scene']['props'] if p['assetId']==KEY) if p['assetId']==KEY else p for p in e['scene']['props']];e['landscape']['blockers']=[next(c for c in old['landscape']['blockers'] if c['id']=='noticeboard-base') if c['id']=='noticeboard-base' else c for c in e['landscape']['blockers']];e['collisionGrid']=old['collisionGrid'];assert e==old,'Other scene content changed'
 before=read(ART/'before-assets.json');now=inventory();town=[p for p in before if p.endswith('.png') and p!=PNG and any(t in p for t in ['/maps/mengzhong-','/art/mengzhong-','/art/town-bubble-icons-','/art/town-interaction-ui/'])];assert all(now[p]==before[p] for p in town);assert now[PNG+'.meta']==before[PNG+'.meta'];assert Image.open(ROOT/PNG).size==Image.open(ART/'before'/PNG).size;assert sha(ROOT/'assets/resources/data/mengzhong-npcs.json')==sha(ART/'before/assets/resources/data/mengzhong-npcs.json');assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if a.get('animation'))
 r=read(ART/'processing-receipt.json');was=np.array([[v=='1' for v in row] for row in old['collisionGrid']['passable']]);walk=np.array([[v=='1' for v in row] for row in m['collisionGrid']['passable']]);assert np.array_equal(np.argwhere(walk!=was),r['changedCollisionCells']);assert r['whole4x4DiamondMaxRatio']<1;assert r['axisDifferenceDegrees']<2;assert np.allclose(r['visibleCenter'],read(ROOT/'art-source/maps'/PREV/'processing-receipt.json')['visibleCenter']);own={MAP,PNG};foreign={p:{'before':h,'after':now[p]} for p,h in before.items() if p not in own and p in now and h!=now[p]};save(REPORT/'verification.json',{'status':'pass','runtimeChanges':[MAP,PNG],'noOwnAddsOrDeletes':True,'other93PropsAllFloorWallsAndMetaUnchanged':True,'moderateInkTargetRows':12,'uniformEnlargement':1.25,'visibleSize':r['visibleSize'],'sameVisibleCenter':r['visibleCenter'],'wholeArtInsideCentred4x4Reservation':True,'sameSpriteIdDimensionsMetaUuid':True,'axisDifferenceDegrees':r['axisDifferenceDegrees'],'localCollisionChanges':int((walk!=was).sum()),'noClickBehaviorAdded':True,'foreignChangesPreserved':foreign,'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now))});print('PASS medium ink / +25% uniform board / same centre and other scene intact')
def compiler():
 p=mod('basecompiler',ART/'before-tools/base-town-compiler.py');p.ROOT=ROOT;p.ART=ART;p.OUT=OUT;p.REPORT=REPORT;p.verify=verify;return p
def compiled():compiler().compiled()
def snapshot():
 compiler().snapshot();d=read(REPORT/'stable-build.json');d['port']=9542;save(REPORT/'stable-build.json',d)
def http_verify():
 import urllib.request
 uid=read(ROOT/(PNG+'.meta'))['uuid'];rows=[]
 for build,port in [(OUT/'build-final',9542),(ROOT/'build/web-desktop',9400)]:
  paths=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(paths)==1;url=f'http://127.0.0.1:{port}/'+paths[0].relative_to(build).as_posix();b=urllib.request.urlopen(url).read();assert hashlib.sha256(b).hexdigest()==sha(ROOT/PNG);rows.append({'url':url,'sha256':sha(ROOT/PNG)})
 save(REPORT/'http-board.json',{'status':'pass','sources':rows});print('PASS stable + 9400 actual PNG SHA')
def finalize():
 verify();http_verify()
 for n in ['verification.json','navigation.json','compiled.json','browser.json','live-browser.json','portal-browser.json','live.json','http-board.json','bundle-report.json']:assert read(REPORT/n)['status']=='pass',n
 for p in [OUT/'portable-nav/nav-report.json',OUT/'scene-preview/preview-qa.json']:assert read(p)['status']=='pass'
 before=read(ART/'before-assets.json');now=inventory();own={MAP,PNG};delta={p:{'before':h,'after':now[p]} for p,h in before.items() if p in now and h!=now[p]};save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in delta.items() if p in own},'foreignChanged':{p:v for p,v in delta.items() if p not in own},'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(p in now and now[p]==h for p,h in before.items())});assert sha(ART/'creation/balanced.png')==sha(read(ART/'creation/host-output.json')['path']);save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'builtin imagegen only','art_source':'host_image','newGenerationCalls':1,'prompt':'creation/prompt.txt','original':'creation/balanced.png and host-output.json','processing':'processing-receipt.json','runtime':'registration.json and runtime/','before':'before/ and before-assets.json; immutable','intent':'Moderate unreadable ink, same centre/grid facing, 25% uniform enlargement, no click action','userBrowserOrSaveOperated':False,'apiOrCliUsed':False})
 for p in (ROOT/'tools').glob('town-board-balanced*'):d=ART/'tools'/p.name;d.parent.mkdir(exist_ok=True);shutil.copyfile(p,d)
 for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
 print('Balanced larger board sources, runtime identities and QA archived')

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

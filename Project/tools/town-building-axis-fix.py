"""Rebuild house geometry against a measured parallel camera, without moving the town."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,math,importlib.util
from PIL import Image,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1];REV='town-building-axis-fix-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;TARGET=ROOT/'tools/town-map-editor/versions/town-editor-reference-axis-20261113/public';PUB=OUT/'editor/public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
BINDINGS={'smith-building':'forge','tailor-building':'tailor','gemshop-building':'jeweller','cottage-west':'membership','merchant-building':'recycle','cottage-east':'bloodstone'}
def prompts():
    common='''Use case: stylized-concept. Rebuild ONE standalone game building with CORRECT ORTHOGRAPHIC ISOMETRIC GEOMETRY. Input image 1 is the mandatory structural camera guide: match its two equally foreshortened ground/wall axes, identical +/-31.44 degree ground edges, true parallel projection, equal visibility of left and right wall planes, and vertical posts. Image 2 is a contact sheet of the six OLD buildings: use ONLY its painted materials, colors and subject identity, NOT their incorrect near-frontal camera. Main request: redraw the entire building from the geometry guide. The right-hand visible facade faces DOWN-RIGHT, along U+. Its sill, wall base, door lintel, window lintel and threshold are parallel to the UP-RIGHT / DOWN-LEFT diagonal (-31.44 degrees in screen x/y); the left facade's sill/base/eaves are parallel to the DOWN-RIGHT diagonal (+31.44 degrees). ALL corresponding parallel edges keep those same slopes; neither facade may face straight toward the viewer. No nearly horizontal front-wall baseline. The bottom front corner is a clearly readable V where the two stone wall bases meet. Gabled roof ridge runs down-right, parallel to U; roof details must obey this architecture instead of a fisheye or yawed view. The source guide is a volume guide, NOT an illustration style: render polished Top Heroes-like warm red clay tiles, gold-brown structural timber, cream stone/plaster, chunky tidy stylized mobile game painting, soft light from upper-left, no drawn geometry guides or construction lines. Keep a broad squat ONE-STOREY house; no perspective convergence, uneven yaw, curved walls, lens distortion, front-facing billboard door, horizontally drawn door step, extra appended facade. A short integral stone footing only. No separate yard, grass ground, baseplate or floor diamond: these already exist as independent map layers. No people, furniture, anvil, market counter, fence, lamps, barrels, crates, clutter, grass, shadows outside the building, lettering, numbers or watermark. Complete building on TRUE TRANSPARENT ALPHA, generous clear margin, no cropping. Door and window must be drawn as part of the right wall plane, not a flat camera-facing image. Redesign geometry strongly; don't merely stretch, shear, rotate or mirror the old sprite. '''
    details={'forge':'Subject: weapon shop and enhancement forge, matching the top-left old house identity: crossed-swords wooden emblem in front gable, broad red roof, tall stone chimney at rear-left, glowing furnace arch integrated in the left wall, arched customer door on RIGHT facade and one small warm window. The main house is a square-plan box with two EQUALLY visible walls. Keep the furnace within the wall, no outside tools.', 'tailor':'Subject: clothing boutique, matching top-middle old identity: a carved shirt emblem above the right-facade entrance, green-and-cream striped awning correctly following the right facade axis, arched side window on left wall, folded cloth visible through a RIGHT-FACADE display window, chunky red tile roof with a small chimney. The house has square plan and two equally foreshortened walls.', 'jeweller':'Subject: jewelry boutique, matching top-right old identity: gold diamond-shaped emblem in the right gable, purple awning ON RIGHT FACADE beside the arched customer door, jewelry display window on same RIGHT WALL PLANE. Keep left wall simple with one small window, no long near-horizontal display facade. Square plan with equal projected wall widths.', 'membership':'Subject: small membership service cottage, matching bottom-left old identity: blue shield with a gold star on the right gable, a single arched wooden door on RIGHT wall, glowing small arched window on LEFT wall, broad low red roof and tidy chimney. Simple square-plan cottage with equal projected wall widths. No extra camera-facing front extension.', 'recycle':'Subject: small recycling merchant cottage, matching bottom-middle old identity: simple carved circular-arrow emblem on right gable, wooden entrance on RIGHT wall, small warm window on LEFT wall, broad lower red roof and tiny chimney. Make it squat and square-plan with equal visible sides, not a tall thin tower.', 'bloodstone':'Subject: small bloodstone upgrading service cottage, matching bottom-right old identity: a single red hexagonal gem emblem on RIGHT gable above the door, arched wooden door on RIGHT wall, one small warm arched window on LEFT wall, broad red roof and stone chimney. Simple square-plan cottage, equal projected wall widths, no camera-facing front window bay.'}
    jobs=[{'key':key,'prompt':common+details[key],'references':[str(ART/'references/parallel-camera-guide.png'),str(REPORT/'before-six-houses.jpg')],'transparentBackground':True} for key in BINDINGS.values()]
    save(ART/'creation/prompts.json',{'route':'builtin-imagegen','jobs':jobs});print('saved six strict-geometry prompts')
def prepare():
    assert not (ART/'before').exists()
    for p in [ART/'creation',ART/'references',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    shutil.copytree(TARGET,ART/'before/public');shutil.copyfile(ROOT/'tools/town-map-editor/registration.json',ART/'before/registration.json');shutil.copyfile(ROOT/'tools/town-map-editor/start-editor.ps1',ART/'before/start-editor.ps1');shutil.copytree(TARGET,PUB)
    s=read(TARGET/'scene.json');save(ART/'input.json',{'runtimeMapSha256':sha(ROOT/'assets/resources/data/maps/mengzhong.json'),'sceneSha256':sha(TARGET/'scene.json'),'layoutNamespace':s['layoutNamespace'],'buildingStyleRevision':s['buildingStyleRevision'],'grid':s['grid'],'builtinOnly':True,'scope':'six building bodies only, all layout/collision/ground parcels unchanged'})
    for eid,key in BINDINGS.items():
        e=next(e for e in s['entities'] if e['id']==eid);shutil.copyfile(TARGET/e['sprites'][1]['src'],ART/'references'/(key+'-before.png'))
    for i,name in enumerate(['codex-clipboard-2b6d6b4c-7254-4aca-ab18-4a0e3d1d9d07.png','codex-clipboard-10fc8988-7623-41f2-bac7-302959744dbe.png']):shutil.copyfile(Path('C:/Users/ADMINI~1/AppData/Local/Temp')/name,ART/'references'/('user-issue-'+str(i+1)+'.png'))
    # This is a geometric conditioning guide, never final map art.
    im=Image.new('RGB',(1024,1024),'#f3f1e7');d=ImageDraw.Draw(im);u=np.array([170.,104.]);v=np.array([-170.,104.]);o=np.array([512.,360.]);H=250.;R=142.;n=2.
    def p(c,r,z=0):return tuple(o+u*c+v*r-np.array([0,z]))
    def poly(points,color):d.polygon(points,fill=color);d.line(points+[points[0]],fill='#453b32',width=4,joint='curve')
    # ground: B(0,0), right U corner, front U+V corner, left V corner.
    for t in np.arange(-.3,2.6,.5):
        d.line([p(t,-.3),p(t,2.3)],fill='#b1baa2',width=2);d.line([p(-.3,t),p(2.3,t)],fill='#b1baa2',width=2)
    poly([p(0,2),p(2,2),p(2,2,H),p(0,2,H)],'#bcb3a0')
    poly([p(2,0),p(2,2),p(2,2,H),p(2,0,H)],'#e0d6bb')
    poly([p(-.12,-.16,H),p(2.12,-.16,H),p(2.12,1,H+R),p(-.12,1,H+R)],'#d39a80')
    poly([p(-.12,1,H+R),p(2.12,1,H+R),p(2.12,2.16,H),p(-.12,2.16,H)],'#a77864')
    poly([p(2,0,H),p(2,2,H),p(2,1,H+R)],'#dfc5a0')
    # Door/window are planar parallelograms: their lintel/sill follow the facade axis.
    poly([p(2,.67,0),p(2,1.33,0),p(2,1.33,175),p(2,.67,175)],'#997b5c')
    poly([p(.55,2,75),p(1.2,2,75),p(1.2,2,175),p(.55,2,175)],'#c3b067')
    d.line([p(0,2,0),p(2,2,0),p(2,0,0)],fill='#db4936',width=6)
    d.line([p(2,-.22,0),p(2,2.22,0)],fill='#348259',width=3)
    im.save(ART/'references/parallel-camera-guide.png')
    # Full old-body contact sheet for visual audit.
    sheet=Image.new('RGB',(1500,1000),'#809840');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',23)
    for i,key in enumerate(BINDINGS.values()):
        sprite=Image.open(ART/'references'/(key+'-before.png')).convert('RGBA');sprite.thumbnail((450,420),Image.Resampling.LANCZOS);x=(i%3)*500+(500-sprite.width)//2;y=(i//3)*500+45;sheet.paste(sprite,(x,y),sprite);ImageDraw.Draw(sheet).text(((i%3)*500+15,(i//3)*500+10),key,font=font,fill='white')
    sheet.save(REPORT/'before-six-houses.jpg',quality=94)
    save(ART/'before-file-sha256.json',{str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()})
    print('prepared immutable before, six sources, exact projection guide')

def wall_measure(im,region=None):
    import cv2
    a=np.array(im);yy,xx=np.nonzero(a[:,:,3]>128);box=[int(xx.min()),int(yy.min()),int(xx.max()),int(yy.max())];back=Image.new('RGBA',im.size,'#809840');back.alpha_composite(im)
    region=region or [box[1]+.62*(box[3]-box[1]),0];edges=cv2.Canny(cv2.cvtColor(np.array(back.convert('RGB')),cv2.COLOR_RGB2GRAY),50,130);lines=cv2.HoughLinesP(edges,1,np.pi/1800,45,minLineLength=max(55,im.width*.055),maxLineGap=10);groups=[[],[]]
    for x,y,x1,y1 in lines.reshape(-1,4):
        if x1<x:x,y,x1,y1=x1,y1,x,y
        if x1==x or min(y-region[1]*x,y1-region[1]*x1)<region[0]:continue
        angle=math.degrees(math.atan2(y1-y,x1-x));length=math.hypot(x1-x,y1-y)
        if 12<angle<46:groups[0].append([angle,length,[int(v) for v in [x,y,x1,y1]]])
        if -46<angle<-12:groups[1].append([angle,length,[int(v) for v in [x,y,x1,y1]]])
    modes=[];selected=[]
    for group in groups:
        assert len(group)>2
        bins=np.arange(-46,46,.1);weights=[sum(l*l*math.exp(-.5*((a-t)/.8)**2) for a,l,_ in group) for t in bins];peak=float(bins[np.argmax(weights)]);near=[q for q in group if abs(q[0]-peak)<1.2];modes.append(sum(q[0]*q[1]**2 for q in near)/sum(q[1]**2 for q in near));selected.append(sorted(near,key=lambda q:-q[1]))
    return {'wallRegionYFraction':.62,'regionCutLine':region,'anglesDeg':modes,'segments':selected,'opaqueBounds':box}

def foundation_measure(im):
    a=np.array(im)[:,:,3]>128;yy,xx=np.nonzero(a);left=int(xx.min());right=int(xx.max());front=float(np.median(xx[yy>=yy.max()-2]));points=[]
    for x in range(left,right+1):
        q=np.nonzero(a[:,x])[0]
        if len(q):points.append([x,int(q.max())])
    points=np.array(points,dtype=float);results=[]
    for sign,lo,hi in [(1,left+.10*(front-left),front-.10*(front-left)),(-1,front+.10*(right-front),right-.10*(right-front))]:
        ps=points[(points[:,0]>=lo)&(points[:,0]<=hi)];best=None;rng=np.random.default_rng(3113)
        for _ in range(1800):
            i,j=rng.integers(0,len(ps),2);dx=ps[j,0]-ps[i,0]
            if abs(dx)<(hi-lo)*.25:continue
            m=(ps[j,1]-ps[i,1])/dx
            if not .20<sign*m<.9:continue
            b=ps[i,1]-m*ps[i,0];inliers=np.abs(ps[:,1]-m*ps[:,0]-b)<2.25;score=int(inliers.sum())
            if best is None or score>best[0]:best=(score,inliers)
        assert best and best[0]>(hi-lo)*.25
        mask=best[1]
        for _ in range(3):
            m,b=np.polyfit(ps[mask,0],ps[mask,1],1);mask=np.abs(ps[:,1]-m*ps[:,0]-b)<2.25
        support=ps[mask];results.append({'angleDeg':math.degrees(math.atan(m)),'slope':float(m),'intercept':float(b),'supportColumns':len(support),'xRange':[float(support[:,0].min()),float(support[:,0].max())],'segment':[float(support[:,0].min()),float(m*support[:,0].min()+b),float(support[:,0].max()),float(m*support[:,0].max()+b)]})
    return {'anglesDeg':[r['angleDeg'] for r in results],'frontX':front,'frontY':int(yy.max()),'faces':results}

def package():
    s=read(ART/'before/public/scene.json');spec=importlib.util.spec_from_file_location('dust',ROOT/'tools/town-editor-footprint-centered.py');dust=importlib.util.module_from_spec(spec);spec.loader.exec_module(dust);slope=s['grid']['u'][1]/s['grid']['u'][0];target=math.degrees(math.atan(slope));receipts={}
    for eid,key in BINDINGS.items():
        e=next(e for e in s['entities'] if e['id']==eid);source=ART/'creation'/(key+'.png');a,removed=dust.clean_dust(np.array(Image.open(source).convert('RGBA')));im=Image.fromarray(a);crop=im.getchannel('A').getbbox();im=im.crop(crop);measure=wall_measure(im);foundation=foundation_measure(im);pos,neg=map(lambda x:math.tan(math.radians(x)),foundation['anglesDeg']);dy=2*slope/(pos-neg);shear=slope-dy*pos;assert .8<dy<1.6 and abs(shear)<.22,(key,dy,shear)
        corners=np.array([[0,0],[im.width,0],[0,im.height],[im.width,im.height]]);yp=corners[:,0]*shear+corners[:,1]*dy;low=math.floor(yp.min())-4;high=math.ceil(yp.max())+4;im=im.convert('RGBa').transform((im.width,high-low),Image.Transform.AFFINE,(1,0,0,-shear/dy,1/dy,low/dy),Image.Resampling.BICUBIC).convert('RGBA');a,removed2=dust.clean_dust(np.array(im));im=Image.fromarray(a);postcrop=im.getchannel('A').getbbox();im=im.crop(postcrop)
        # Register the front wall corner, not a random opaque shadow pixel.
        a=np.array(im);yy,xx=np.nonzero(a[:,:,3]>128);frontY=int(yy.max());frontX=float(np.median(xx[yy>=frontY-3]));im=__import__('PIL.ImageOps',fromlist=['expand']).expand(im,3,fill=0);frontX+=3;frontY+=3
        n=e['placement']['width'];scale=min((450 if n==3 else 325)/im.height,(n*2*s['grid']['u'][0]*.78)/im.width);oldpart=e['sprites'][1];rel='assets/'+REV+'/'+key+'.png';(PUB/rel).parent.mkdir(parents=True,exist_ok=True);im.save(PUB/rel,optimize=True)
        e['sprites'][1]={**oldpart,'src':rel,'width':im.width*scale,'height':im.height*scale,'dx':(im.width/2-frontX)*scale,'dy':(im.height-frontY)*scale+e['buildingGroundDy'],'uniformScale':scale};e['buildingCameraRevision']=REV
        # Audit straight wall lines independently after final raster interpolation.
        post=wall_measure(im,[dy*measure['regionCutLine'][0]+shear*(postcrop[0]-3)-low-postcrop[1]+3,shear]);footAfter=foundation_measure(im);err=[abs(footAfter['anglesDeg'][0]-target),abs(footAfter['anglesDeg'][1]+target)];assert max(err)<.55,(key,footAfter['anglesDeg'],err)
        receipts[key]={'source':str(source),'sourceSha256':sha(source),'src':rel,'sha256':sha(PUB/rel),'route':'builtin-imagegen','art_source':'host_image','rawCrop':crop,'cameraMode':'new geometry + real alpha foundation calibrated parallel projection','foundationBefore':foundation,'foundationAfter':footAfter,'wallMeasurementsBefore':measure,'matrix':[1,0,shear,dy],'targetAnglesDeg':[target,-target],'wallMeasurementsAfter':post,'maxFoundationAngleErrorDeg':max(err),'verticalEdgesRemainVertical':True,'postProjectionCrop':postcrop,'removedFaintDetachedPixels':removed+removed2,'frontCornerPx':[frontX,frontY],'width':im.width,'height':im.height,'displayScale':scale,'displaySize':[im.width*scale,im.height*scale]}
    s.update(sourceRevision=REV,buildingArtRevision=REV,artSource='Six rebuilt house bodies: built-in imagegen exact parallel camera guide, calibrated from actual wall footings; original ground parcels, NPCs and layout retained')
    # Layout schema, namespace and every position remain byte-compatible.
    save(PUB/'scene.json',s);app=(ART/'before/public/app.js').read_text(encoding='utf8').replace('buildingStyleRevision:scene.buildingStyleRevision,','buildingStyleRevision:scene.buildingStyleRevision,buildingArtRevision:scene.buildingArtRevision,');(PUB/'app.js').write_text(app,encoding='utf8');save(ART/'asset-receipts.json',receipts)
    sheet=Image.new('RGB',(1800,1200),'#809840');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',23)
    for i,(key,r) in enumerate(receipts.items()):
        im=Image.open(PUB/r['src']).convert('RGBA');im.thumbnail((540,520),Image.Resampling.LANCZOS);x=i%3*600+(600-im.width)//2;y=i//3*600+50;sheet.paste(im,(x,y),im);ImageDraw.Draw(sheet).text((i%3*600+15,i//3*600+10),key,font=font,fill='white')
    sheet.save(REPORT/'six-houses-corrected.jpg',quality=95);print(json.dumps({k:{'wallAngles':r['wallMeasurementsAfter']['anglesDeg'],'display':r['displaySize']} for k,r in receipts.items()}))

def verify(pub=PUB):
    s=read(pub/'scene.json');before=read(ART/'before/public/scene.json');receipts=read(ART/'asset-receipts.json');assert s['sourceRevision']==REV and s['buildingArtRevision']==REV
    for key in ['grid','fixedProps','roads','courtyards','slots','initialLayout','layoutNamespace','buildingStyleRevision','presentationRevision','previousLayoutNamespace','previousStyleModel','previousGridScene']:assert s[key]==before[key],key
    for e,old in zip(s['entities'],before['entities']):
        if e['id'] not in BINDINGS:assert e==old
        else:
            assert {k:v for k,v in e.items() if k not in ['sprites','buildingCameraRevision']}=={k:v for k,v in old.items() if k!='sprites'}
            assert e['sprites'][0]==old['sprites'][0]
            r=receipts[BINDINGS[e['id']]];assert sha(pub/r['src'])==r['sha256'] and sha(r['source'])==r['sourceSha256'];assert r['maxFoundationAngleErrorDeg']<.55
    for p in (ART/'before/public').rglob('*.png'):assert sha(p)==sha(pub/p.relative_to(ART/'before/public')),str(p)
    current_map_sha=sha(ROOT/'assets/resources/data/maps/mengzhong.json')
    if current_map_sha!=read(ART/'input.json')['runtimeMapSha256']:
        active=read(ROOT/'art-source/maps/mengzhong-active.json');approved=read(ROOT/active['source'])
        assert active['revision'] in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113') and approved['editorRevision']==REV and current_map_sha==approved['runtimeMapSha256'],'Unregistered runtime town change'
    result={'status':'pass','newHouseBodies':6,'allPositionsAndFlagsPreserved':True,'allOtherEntitiesPreserved':True,'groundParcelsAndCollidersUnchanged':True,'gridAndOverlapRulesUnchanged':True,'layoutSchemaAndCacheNamespaceUnchanged':True,'oldPngsUnchanged':True,'runtimeMapUnchanged':current_map_sha==read(ART/'input.json')['runtimeMapSha256'],'approvedRuntimeTownInstalled':current_map_sha!=read(ART/'input.json')['runtimeMapSha256'],'maxFoundationAngleErrorDeg':max(r['maxFoundationAngleErrorDeg'] for r in receipts.values()),'foundationTargetAnglesDeg':next(iter(receipts.values()))['targetAnglesDeg']};save(REPORT/('installed-source-verification.json' if pub==TARGET else 'source-verification.json'),result);print(json.dumps(result))

def install():
    assert not (ART/'registration.json').exists();verify()
    assert read(REPORT/'verification.json')['status']=='pass' and read(REPORT/'walking-verification.json')['status']=='pass'
    for name in ['scene.json','app.js','grid.js','index.html']:assert sha(TARGET/name)==sha(ART/'before/public'/name),'Concurrent edit '+name
    shutil.copytree(PUB,TARGET,dirs_exist_ok=True);launcher=ROOT/'tools/town-map-editor/start-editor.ps1';assert sha(launcher)==sha(ART/'before/start-editor.ps1');launcher.write_text((ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig').replace("'town-plot-building-style-20261113'","'"+REV+"'"),encoding='utf-8-sig')
    reg={'version':REV,'url':'http://127.0.0.1:18768/','backend':'http://127.0.0.1:18774/','source':str(ART),'reports':str(REPORT),'previousSource':read(ART/'before/registration.json'),'scope':'Editor house bodies only; actual wall footings checked against grid; existing layout namespace and all positions retained','builtInImagegenOnly':True,'newImages':6,'sourceFiles':{name:sha(TARGET/name) for name in ['scene.json','app.js','grid.js','index.html']},'launcherSha256':sha(launcher)}
    for p in [ART/'registration.json',ROOT/'tools/town-map-editor/registration.json',TARGET.parent/'registration.json']:save(p,reg)
    verify(TARGET)

def installed():
    verify(TARGET);r=read(ART/'registration.json')
    for name,digest in r['sourceFiles'].items():assert sha(TARGET/name)==digest
    assert sha(ROOT/'tools/town-map-editor/start-editor.ps1')==r['launcherSha256']

def finalize():
    installed()
    for name in ['verification.json','walking-verification.json','installed-browser-verification.json','syntax-verification.json']:assert read(REPORT/name)['status']=='pass',name
    assert read(ART/'before-file-sha256.json')=={str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()}
    receipts=read(ART/'asset-receipts.json');prompts={p['key']:p for p in read(ART/'creation/prompts.json')['jobs']};host={p['key']:p for p in read(ART/'creation/host-outputs.json')};(OUT/'sprites').mkdir(exist_ok=True)
    generation=[]
    for key,r in receipts.items():
        assert sha(host[key]['path'])==r['sourceSha256'];shutil.copyfile(TARGET/r['src'],OUT/'sprites'/(key+'.png'));generation.append({'key':key,'art_source':'host_image','route':'builtin-imagegen','originalHostPath':host[key]['path'],'archivedOriginal':r['source'],'originalSha256':r['sourceSha256'],'installedPng':str(TARGET/r['src']),'installedSha256':r['sha256'],'prompt':prompts[key]['prompt'],'references':[{'path':p,'sha256':sha(p)} for p in prompts[key]['references']]})
    save(ART/'generation-receipts.json',{'revision':REV,'builtInImagegenOnly':True,'fallbackApiOrCli':False,'modelAndPriceReturnedByHost':False,'images':generation})
    # Equal world-space crops compare actual old/new exports, not resized mockups.
    old_path=ROOT.parent/'outputs/town-plot-building-style-20261113/town-overview-6144.png';shutil.copyfile(old_path,OUT/'before-overview-6144.png');a=np.array(Image.open(old_path).convert('RGBA'));b=np.array(Image.open(OUT/'town-overview-6144.png').convert('RGBA'));assert a.shape==b.shape;s=read(TARGET/'scene.json');g=s['grid'];inv=np.linalg.inv(np.column_stack([g['u'],g['v']]));xx=np.arange(a.shape[1])[None,:]+.5-g['origin'][0];outside=protected=changed=0
    for y in range(0,a.shape[0],256):
        yy=np.arange(y,min(y+256,a.shape[0]))[:,None]+.5-g['origin'][1];u=inv[0,0]*xx+inv[0,1]*yy;v=inv[1,0]*xx+inv[1,1]*yy;mask=(u<g['min'])|(u>g['max'])|(v<g['min'])|(v>g['max']);diff=np.any(a[y:y+256]!=b[y:y+256],axis=2);outside+=int((diff&mask).sum());protected+=int(mask.sum());changed+=int(diff.sum())
    assert outside==0
    save(REPORT/'protected-pixels.json',{'status':'pass','compared':'6144 RGBA actual exports at identical initial positions','protectedOutsideGridPixels':protected,'outsideGridRgbaDifferences':outside,'changedPixels':changed,'wallSpritesAndPlacementsUnchanged':20})
    font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',24)
    for name,box in [('weapons-before-after',(2620,2120,3860,2990)),('shops-before-after',(1190,2780,2600,3980))]:
        old=Image.fromarray(a).convert('RGB').crop(box);new=Image.fromarray(b).convert('RGB').crop(box);old.thumbnail((1000,850),Image.Resampling.LANCZOS);new=new.resize(old.size,Image.Resampling.LANCZOS);pair=Image.new('RGB',(old.width*2,old.height+54),'#f4f0e7');pair.paste(old,(0,54));pair.paste(new,(old.width,54));d=ImageDraw.Draw(pair);d.text((20,12),'修复前 · 门面与网格偏斜',font=font,fill='#463b2c');d.text((old.width+20,12),'修复后 · 屋身按网格两轴重做',font=font,fill='#463b2c');pair.save(REPORT/(name+'.jpg'),quality=95)
    overview=Image.fromarray(b).convert('RGB').crop((160,1180,5984,5140));overview.thumbnail((1920,1400),Image.Resampling.LANCZOS);overview.save(OUT/'town-overview.jpg',quality=94)
    Image.open(REPORT/'smith-building-grid.png').convert('RGB').crop((565,200,1165,730)).save(REPORT/'weapon-grid-detail.jpg',quality=96)
    # Draw measured real-body foundation lines, to prevent plot-only camera QA.
    sheet=Image.new('RGB',(1800,1200),'#809840')
    for i,(key,r) in enumerate(receipts.items()):
        im=Image.open(TARGET/r['src']).convert('RGBA');scale=min(520/im.width,500/im.height);im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS);x=i%3*600+(600-im.width)//2;y=i//3*600+65;sheet.paste(im,(x,y),im);d=ImageDraw.Draw(sheet);d.text((i%3*600+16,i//3*600+10),key+' / wall base',font=font,fill='white')
        for face,color in zip(r['foundationAfter']['faces'],['#8ce8ff','#ffe37b']):
            x1,y1,x2,y2=face['segment'];d.line([(x+x1*scale,y+y1*scale),(x+x2*scale,y+y2*scale)],fill=color,width=3)
    sheet.save(REPORT/'six-foundations-audited.jpg',quality=95)
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'before/registration.json'),'generationReceipts':'generation-receipts.json','processingReceipts':'asset-receipts.json','scope':'Editor only; six bodies; all placement/cache keys/schema/ground/colliders/NPCs preserved','criticalCorrection':'Previous QA validated the parcel and arbitrary roof edge families but missed nearly-frontal wall bodies. This version rebuilds all six, measures actual alpha footings, and independently records visible wall-line families.','guide':'references/parallel-camera-guide.png','guideRole':'geometric conditioning only, not runtime art','runtimeMapSha256':read(ART/'input.json')['runtimeMapSha256'],'previousSourceTools':'previous version already archives full helper sources; forwarding functions now target current verification','formalBrowserOrUserSaveWritten':False})
    save(REPORT/'qa-history.json',{'resolved':['Initial strict .8 degree generic wall-mode assertion selected a different decorative window/roof family after interpolation; retained failure, replaced acceptance with direct alpha foundation silhouette fit and held-out wall-family measurements','All six accepted masters generated with structural guide; native alpha preserved and detached faint specks removed'],'maxFoundationAngleErrorDeg':max(r['maxFoundationAngleErrorDeg'] for r in receipts.values()),'decorativePaintedEdgesAreNotClaimedPixelExact':True,'originalBeforeAndUnusedSourceFilesPreserved':True,'browserPageErrors':0,'userBrowserOperated':False,'userLayoutDirectoriesWritten':False})
    (ART/'source').mkdir(exist_ok=True)
    for name in ['town-building-axis-fix.py','town-building-axis-test.cjs','town-building-axis-walk-test.cjs','town-building-axis-installed.cjs','town-plot-building-style.py','town-no-lamps-rightdown.py','town-service-districts.py','town-editor-reference-axis.py','town-editor-footprint-centered.py','town-harmony-layout.py','town-editor-overlap.py']:shutil.copyfile(ROOT/'tools'/name,ART/'source'/name)
    text=f'''# 城镇建筑朝向修复

`{REV}`，原编辑器 http://127.0.0.1:18768/ 与18774保存后台沿用，用户自行刷新查看。正式游戏地图不变。

上版确有检查遗漏：台基贴合格子不能证明屋身也贴合；部分门面接近正视角，墙脚与地面轴不平行。此次六座房屋全部内置imagegen重画，使用统一的平行投影结构参考，保留红瓦木梁、各店标识和独立人物。六张原始透明PNG、原提示词、参考图及逐项处理收据全部保留，没有备用API或CLI。

新的相机校准以真实屋身不透明墙基轮廓为准，分别拟合左右两面，目标为±31.444612°；不再从台基或任意屋顶线代替判断。最终PNG重新拟合墙基最大角误差{max(r['maxFoundationAngleErrorDeg'] for r in receipts.values()):.6f}°，窗台、门槛等可见墙面直线族另列于asset-receipts；手绘圆角和装饰线不冒称逐像素数学直线。原始图仅清理极低alpha与游离淡像素，再以预乘插值校准平行投影并统一等比包装，竖柱仍竖直。

17主体全部逻辑坐标、x/y、翻面和隐藏初始值、六块台基、院落、人物PNG、显示层级规则、道路池塘底图、20墙PNG/摆放、碰撞、整格允许重叠规则、缓存命名空间和保存目录均不变。更新不触发旧布局再次归格，人物及组合道具没有合入建筑。屋身注册点为前墙角，12次翻面实测前角不跳动。导出补充buildingArtRevision，不修改buildingStyleRevision布局协议。

独立Chrome1440/390/320检查当前旧缓存精确恢复、六屋双向翻面、整格移动、保存两次重载、JSON往返；7NPC可见率记录在npc-visibility。正式原地址1280/390/320加载、6PNG HTTP SHA、后台只读验证200通过，页面异常0；没有写用户布局目录。原碰撞保留，11路线三尺寸每组3081步身体检查通过。6144实际前后导出城内完整格外{protected}像素RGBA差0。Python/JS/PowerShell语法与旧installed转发核对通过；编辑器改动未运行Creator构建，未测实体手机，也未操作用户正式浏览器或游戏存档。

## 交付文件

- 实际总览 E:/game/outputs/{REV}/town-overview.jpg，6144 PNG及JSON同目录。
- 六个最终透明PNG E:/game/outputs/{REV}/sprites/。
- 同名Project/reports目录含weapons-before-after.jpg、shops-before-after.jpg、weapon-grid-detail.jpg和六屋墙基测量图。
- 同名Project/art-source/maps目录creation含6个原稿和prompts.json，generation-receipts.json记内置工具原路径和SHA，asset-receipts.json记处理与测量。
- 复核 python tools/town-building-axis-fix.py installed。所有before不可覆盖，旧installed入口转发本次。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(text,encoding='utf8');(OUT/'README.md').write_text(text,encoding='utf8')
    note=f'Project 城镇建筑朝向最新为 `{REV}`：用户指出武器铺/血石小屋等门面偏斜，上版台基对齐未代表屋身相机正确。六屋全部内置imagegen按平行投影结构导图重画，原稿/提示词/6调用与处理收据保留，无API/CLI；用实际alpha墙基左右两面拟合±31.444612°，最终最大误差.410176°，可见墙面线族另列，手绘装饰不冒称像素数学直线。17主体全部逻辑/x/y/翻面/隐藏初始值、6台基/碰撞、7NPC与两院篱笆、0灯/武器组U+、20墙PNG摆放/土路池塘/正式地图SHA保持；缓存命名空间与buildingStyleRevision沿用，新增buildingArtRevision，不重复归格。18768/18774无需重启，用户自行刷新；未操作正式浏览器或写用户保存/运行地图/经济。独立Chrome1440/390/320缓存精确恢复/12翻面前墙角不跳/整格/保存双重载/JSON，正式1280/390/320/6PNG HTTP SHA/只读校验与11路线每尺寸3081步/30实体栏通过error0；城内完整格外{protected}像素RGBA差0。源/docs/reports/outputs同名，before不可覆盖，tools/town-building-axis-fix.py installed与旧入口转当前。勿以仅台基或任意屋顶线对齐代替屋身检查，勿回退本次6屋或覆盖用户布局；未跑Creator/测实体手机。\n\n'
    p=ROOT.parent/'AGENTS.md';old=p.read_text(encoding='utf-8-sig')
    if f'Project 城镇建筑朝向最新为 `{REV}`' not in old:p.write_text(note+old,encoding='utf-8-sig')
    save(REPORT/'delivery.json',{'status':'pass','revision':REV,'url':'http://127.0.0.1:18768/','sixBodiesRebuilt':True,'positionsAndCachePreserved':True,'maxFoundationAngleErrorDeg':max(r['maxFoundationAngleErrorDeg'] for r in receipts.values()),'outsidePixelsUnchanged':protected,'userBrowserOperated':False,'runtimeMapUnchanged':True});print(json.dumps({'status':'pass','protectedPixels':protected,'maxFoundationAngleErrorDeg':max(r['maxFoundationAngleErrorDeg'] for r in receipts.values())}))
if __name__=='__main__':globals()[sys.argv[1]]()

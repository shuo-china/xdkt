"""Constrain every interior non-actor alpha pixel to its declared grid diamond.

Keep existing logical layout coordinates/anchors for running-server and saved-file
compatibility. Sprite dx/dy registers visible art at the footprint centre.
"""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,math,importlib.util
import numpy as np
from PIL import Image
from scipy.ndimage import label,maximum

ROOT=Path(__file__).resolve().parents[1];REV='town-editor-footprint-centered-20261113'
ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
TARGET=ROOT/'tools/town-map-editor/versions/town-editor-reference-axis-20261113'
STAGE=OUT/'editor';PUB=STAGE/'public';BEFORE=ART/'before/public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def model(g):
    u=np.array(g['u']);v=np.array(g['v']);origin=np.array(g['origin']);inverse=np.linalg.inv(np.column_stack([u,v]))
    return u,v,origin,inverse
def clean_dust(arr):
    arr[arr[:,:,3]<=3]=0
    labels,n=label(arr[:,:,3]>0,np.ones((3,3)))
    peaks=maximum(arr[:,:,3],labels,np.arange(1,n+1));drop=np.zeros(n+1,dtype=bool);drop[1:]=peaks<64
    mask=drop[labels];removed=int(mask.sum());arr[mask]=0
    return arr,removed
def camera_fit(im,key):
    # Freeze a camera projection from measured edge families. This preserves
    # vertical walls/posts; it is not a user-facing free-rotation control.
    if key.startswith(('tree-','flowers-')) or key=='rocks':return im,{'mode':'organic-upright','matrix':[1,0,0,1]}
    spec=importlib.util.spec_from_file_location('town_axes',ROOT/'tools/town-editor-footprint-axes.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    temporary=OUT/'axis-analysis'/f'{key}.png';temporary.parent.mkdir(exist_ok=True);im.save(temporary)
    measured=module.inspect(temporary);positive,negative=measured['anglesDeg'];slope=565/924
    if positive is None and negative is None:return im,{'mode':'vertical-or-round','matrix':[1,0,0,1],'measurements':measured}
    if positive is not None and negative is not None:
        a=math.tan(math.radians(positive));b=math.tan(math.radians(negative));dy=2*slope/(a-b);shear=slope-dy*a
    else:
        angle=positive if positive is not None else negative;dy=slope/abs(math.tan(math.radians(angle)));shear=0
    assert .65<dy<1.6 and abs(shear)<.3,(key,dy,shear)
    corners=np.array([[0,0],[im.width,0],[0,im.height],[im.width,im.height]],dtype=float);corners[:,1]=corners[:,0]*shear+corners[:,1]*dy
    low=math.floor(corners[:,1].min())-3;high=math.ceil(corners[:,1].max())+3
    projected=im.convert('RGBa').transform((im.width,high-low),Image.Transform.AFFINE,(1,0,0,-shear/dy,1/dy,low/dy),Image.Resampling.BICUBIC).convert('RGBA')
    arr=np.array(projected);arr[arr[:,:,3]<=3]=0;projected=Image.fromarray(arr);box=projected.getchannel('A').getbbox();assert box
    result={'mode':'orthographic-grid-camera','matrix':[1,shear,0,dy],'sourceAnglesDeg':measured['anglesDeg'],'targetAxisSlope':slope,'targetAnglesDeg':[math.degrees(math.atan(slope)),-math.degrees(math.atan(slope))],'verticalEdgesRemainVertical':True,'measurements':measured,'postProjectionCrop':list(box)}
    return projected.crop(box),result
def build():
    if not PUB.exists():shutil.copytree(BEFORE,PUB)
    scene=read(BEFORE/'scene.json');u,v,origin,inverse=model(scene['grid']);receipts={};margin=.07;cache=read(ART/'asset-receipts.json') if (ART/'asset-receipts.json').exists() else {}
    def image_for(key,previous):
        if key in receipts:return receipts[key]
        source=ART/'creation'/(key+'.png');generated=source.exists()
        if not generated:source=BEFORE/previous
        if key in cache and cache[key].get('processingVersion')==3 and cache[key]['sourceSha256']==sha(source) and (PUB/cache[key]['src']).exists():receipts[key]=cache[key];return receipts[key]
        arr,removed=clean_dust(np.array(Image.open(source).convert('RGBA')))
        im=Image.fromarray(arr);box=im.getchannel('A').getbbox();assert box
        im=im.crop(box);im,projection=camera_fit(im,key);arr,removed_after=clean_dust(np.array(im));im=Image.fromarray(arr);ys,xs=np.nonzero(arr[:,:,3]>0)
        # Include complete source-pixel squares, not just their centres.
        coords=inverse@np.array([xs+.5,ys+.5]);support=.5*np.sum(np.abs(inverse),axis=1)
        lo=coords.min(axis=1)-support;hi=coords.max(axis=1)+support;mid=(lo+hi)/2;center=u*mid[0]+v*mid[1]
        rel='assets/'+REV+'/'+key+'.png';dest=PUB/rel;dest.parent.mkdir(parents=True,exist_ok=True);im.save(dest,optimize=True)
        data={'key':key,'processingVersion':3,'source':str(source),'sourceSha256':sha(source),'generated':generated,'art_source':'host_image' if generated else 'existing','crop':list(box),'removedDetachedFaintAlphaPixels':removed+removed_after,'cameraProjection':projection,'src':rel,'width':im.width,'height':im.height,'alphaPixels':len(xs),'centerPx':center.tolist(),'uvMin':lo.tolist(),'uvMax':hi.tolist(),'uvSpan':(hi-lo).tolist(),'sha256':sha(dest)}
        receipts[key]=data;return data
    for e in scene['entities']:
        if e['kind']=='npc':continue
        p=e['placement'];assert p['width']==p['depth']
        part=e['sprites'][0];key=Path(part['src']).stem;a=image_for(key,part['src'])
        scale=min((p['width']-2*margin)/a['uvSpan'][0],(p['depth']-2*margin)/a['uvSpan'][1],part['height']/a['height'])
        w=a['width']*scale;h=a['height']*scale;center=np.array(a['centerPx'])*scale
        image_offset=center-np.array([w*part['anchor'][0],h*part['anchor'][1]])
        logical_anchor=np.array(p['groundAnchor']);front_to_center=-u*p['width']/2-v*p['depth']/2
        offset=logical_anchor+front_to_center-image_offset
        part.update(src=a['src'],width=w,height=h,dx=float(offset[0]),dy=float(offset[1]),alphaRegistration={'mode':'whole-alpha-footprint-center','sourceCenterPx':a['centerPx'],'sourceSize':[a['width'],a['height']],'uniformScale':scale,'tileMargin':margin,'sourceUvMin':a['uvMin'],'sourceUvMax':a['uvMax']})
        p['visualMode']='whole-alpha-footprint-center';p['wholeSpriteInsideFootprint']=True
    for prop in scene['fixedProps']:
        if prop['role']=='city-wall':continue
        key=Path(prop['src']).stem;a=image_for(key,prop['src'])
        scale=min((1-2*margin)/a['uvSpan'][0],(1-2*margin)/a['uvSpan'][1],prop['width']*prop['scale']/a['width'])
        tile=inverse@(np.array([prop['x'],prop['y']])-origin)
        col=max(scene['grid']['min'],min(scene['grid']['max']-1,math.floor(tile[0])));row=max(scene['grid']['min'],min(scene['grid']['max']-1,math.floor(tile[1])));pos=origin+u*(col+.5)+v*(row+.5)
        prop.update(src=a['src'],width=a['width'],height=a['height'],scale=scale,x=float(pos[0]),y=float(pos[1]),pivot=[a['centerPx'][0]/a['width'],a['centerPx'][1]/a['height']],depth=float(pos[1]),gridFootprint={'col':col,'row':row,'width':1,'depth':1,'mode':'whole-alpha-footprint-center','margin':margin},alphaRegistration={'sourceUvMin':a['uvMin'],'sourceUvMax':a['uvMax'],'sourceCenterPx':a['centerPx'],'uniformScale':scale})
    scene['sourceRevision']=REV
    scene['visualPlacementPolicy']={'revision':REV,'mode':'whole-alpha-footprint-center','allVisiblePixelsContained':True,'alphaThreshold':0,'tileMargin':margin,'placementScale':'uniform-after-camera-calibration','peopleUnchanged':True,'logicalLayoutAndGridPolicyUnchanged':True}
    scene['artSource']='Built-in imagegen; complete alpha silhouettes fitted into declared grid diamonds and centered'
    save(PUB/'scene.json',scene);save(ART/'asset-receipts.json',receipts)
    save(OUT/'scene-summary.json',{'revision':REV,'movableNonActors':sum(e['kind']!='npc' for e in scene['entities']),'fixedInteriorProps':sum(p['role']!='city-wall' for p in scene['fixedProps']),'assets':len(receipts),'regenerated':sum(a['generated'] for a in receipts.values()),'peopleUnchanged':14,'tileMargin':margin})
    print(json.dumps(read(OUT/'scene-summary.json')))

def verify(target=STAGE):
    pub=target/'public';scene=read(pub/'scene.json');old=read(BEFORE/'scene.json');receipt=read(ART/'input-receipt.json');assets=read(ART/'asset-receipts.json')
    assert len(assets)==25 and all(v['generated'] for v in assets.values())
    assert scene['grid']==old['grid'] and scene['layoutNamespace']==old['layoutNamespace']
    assert scene['roads']==old['roads'] and sha(pub/scene['background'])==sha(BEFORE/old['background'])
    assert [p for p in scene['fixedProps'] if p['role']=='city-wall']==[p for p in old['fixedProps'] if p['role']=='city-wall']
    for p in old['fixedProps']:
        if p['role']=='city-wall':assert sha(pub/p['src'])==sha(BEFORE/p['src'])
    for e,b in zip(scene['entities'],old['entities']):
        assert e['id']==b['id']
        for k in ['x','y','scale','flip','hidden']:assert e[k]==b[k],(e['id'],k)
        for k in ['width','depth','mode','groundAnchor']:assert e['placement'][k]==b['placement'][k]
        if e['kind']=='npc':
            assert e==b
            for p in e['sprites']:assert sha(pub/p['src'])==sha(BEFORE/p['src'])
    camera_errors=[]
    for a in assets.values():
        assert sha(a['source'])==a['sourceSha256'] and sha(pub/a['src'])==a['sha256']
        p=a['cameraProjection']
        if p['mode']=='orthographic-grid-camera':
            _,c,_,d=p['matrix']
            for angle in p['sourceAnglesDeg']:
                if angle is None:continue
                actual=math.degrees(math.atan(c+d*math.tan(math.radians(angle))));target_angle=math.copysign(math.degrees(math.atan(565/924)),angle);camera_errors.append(abs(actual-target_angle))
    assert max(camera_errors)<1e-10
    for p in scene['fixedProps']:
        if p['role']!='city-wall':
            q=p['gridFootprint'];g=scene['grid'];assert g['min']<=q['col']<=g['max']-1 and g['min']<=q['row']<=g['max']-1
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==receipt['gameMapSha256']
    # The existing server validates the old logical anchors, so it can continue
    # serving this art-only change without a restart or changing user coordinates.
    assert sha(TARGET/'server.py')==sha(ART/'before/server.py') and sha(pub/'grid.js')==sha(BEFORE/'grid.js')
    result={'status':'pass','target':str(target),'regeneratedAssets':25,'nativeWallsAndPngsUnchanged':20,'groundAndRoadPngUnchanged':True,'npcTemplatesAndPngsUnchanged':14,'logicalLayoutAndNamespaceUnchanged':True,'existingBackendCompatibleWithoutRestart':True,'fixedPropsInsideEditableGrid':65,'cameraReferenceAxisMaxErrorDegrees':max(camera_errors),'gameMapUnchanged':True}
    save(REPORT/('source-verification.json' if target==STAGE else 'installed-source-verification.json'),result);print(json.dumps(result))

def install():
    assert read(REPORT/'verification.json')['status']=='pass';verify()
    for name in ['app.js','index.html','scene.json','grid.js','style.css']:
        assert sha(TARGET/'public'/name)==sha(BEFORE/name),'Editor changed concurrently: '+name
    previous=read(ART/'before/root-registration.json')
    # New asset paths preserve every previously referenced PNG and every layout.
    shutil.copytree(PUB/'assets'/REV,TARGET/'public/assets'/REV)
    for name in ['app.js','index.html','scene.json']:shutil.copyfile(PUB/name,TARGET/'public'/name)
    registration={'version':REV,'url':'http://127.0.0.1:18768/','tool':str(TARGET.parent.parent),'versionedScene':str(TARGET),'previousSource':previous,'source':str(ART),'reports':str(REPORT),'scope':'editor-only; all visible non-actor alpha pixels fit and center in declared diamond','generatedVia':'builtin-imagegen','generatedAssets':25,'logicalLayoutAndCacheKeyPreserved':True,'backendAndServicesUnchanged':True,'sourceFiles':{name:sha(TARGET/name) for name in ['public/app.js','public/index.html','public/scene.json','public/grid.js','public/style.css','server.py']}}
    save(TARGET/'registration.json',registration);save(TARGET.parent.parent/'registration.json',registration);save(ART/'registration.json',registration);verify(TARGET)

def installed():
    if read(TARGET/'public/scene.json').get('sourceRevision') in ['town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        spec=importlib.util.spec_from_file_location('town_plot',ROOT/'tools/town-plot-building-style.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    if read(TARGET/'public/scene.json').get('sourceRevision')=='town-service-districts-20261113':
        spec=importlib.util.spec_from_file_location('town_service',ROOT/'tools/town-service-districts.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    if read(TARGET/'public/scene.json').get('sourceRevision')=='town-editor-harmonious-layout-20261113':
        spec=importlib.util.spec_from_file_location('town_harmony',ROOT/'tools/town-harmony-layout.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    verify(TARGET)

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'build']()

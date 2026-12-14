"""Soft generated dirt shoulders, coherent old bank and a new original south pond."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,importlib.util
import numpy as np
from PIL import Image,ImageFilter,ImageOps,ImageDraw,ImageFont
from scipy.ndimage import distance_transform_edt,binary_fill_holes,label
ROOT=Path(__file__).resolve().parents[1];REV='town-road-soft-ponds-20261113';PREV='town-ground-layered-calm-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def inventory():
    ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def floor(m):
    im=Image.new('RGBA',(6144,6144))
    for c in m['scene']['floorChunks']:im.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA'),(c['x'],c['y']))
    return im
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'before',ART/'references',ART/'creation',OUT/'textures',REPORT]:p.mkdir(parents=True,exist_ok=True)
    m=read(ROOT/MAP);assert m['revision']==PREV;save(ART/'before-assets.json',inventory())
    for rel in [MAP,ACTIVE,'resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']+['assets/resources/'+c['texture']+'.png' for c in m['scene']['floorChunks']]:
        d=ART/'before'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,d)
    floor(m).save(OUT/'ground-before.png',optimize=True)
    for key,src in [('pond-style',ROOT/'art-source/maps/town-reference-interior-20261112/creation/pond.png'),('town-style',ROOT/'reports'/PREV/'town-after.png'),('grass-style',ROOT/'art-source/maps'/PREV/'creation/grass-base.png')]:shutil.copyfile(src,ART/'references'/(key+'.png'))
    shutil.copyfile(ROOT.parent/'outputs'/PREV/'resolved-editor-scene.json',OUT/'resolved-editor-scene.json')
    save(ART/'plan.json',{'mode':'native scene','viewportWidths':[1280,390,320],'source':[6144,6144],'world':[96,96],'scale':64,'actorRadius':.54,'sourceOrigin':[3072,3072],'sourceCrossroads':[3072,3170.974025974026],'preserve':'93 props, all house/NPC/wall/portal art, source user layout, services, camera, spawn, <=6-frame timelines and icons','road':'Straight-cross axes and core preserved; replace only a narrow shoulder with generated material/mask transition','oldPond':'Retain right-hand original pond including blue water and sandy rim; replace stale grass outside its native-alpha cutout','newPond':'Additional bottom/south pond, irregular oval with gentle asymmetric bays, all visual pixels inside wall and away from trunks/routes','artRoute':'builtin imagegen only','collision':'Water-silhouette mask adds only new pond cells; previous grid untouched elsewhere; native actual-radius connectivity proof required'})
    prompts=[{'key':'south-pond','transparent':True,'prompt':'Use case: stylized-concept. Create ONE ORIGINAL small pond cutout for the supplied polished hand-painted isometric fantasy village. The first reference is STYLE ONLY (water, sand and daylight), NOT a silhouette to copy; the second is the current grass palette. Design a NEW broad flattened oval pond, visibly organic and asymmetric: one side slightly fuller, a shallow inward bank on the far-right side, 2 or 3 very gentle uneven bulges, not a perfect ellipse, circle, bean, figure-eight, dumbbell or two connected pools. Isometric orthographic ground surface, approximately 2.2 times wider than tall in the image, not a raised bowl. Calm clear blue/turquoise water, darker blue centre softly blending to shallower cyan by the shore, a very narrow warm sand/soil bank with gently irregular edge. Soft upper-left daylight, friendly rounded readable forms. Add only two tiny groups of small lily pads and at most one tiny cream water-lily near a bank, leave most water calm. Entire cutout on TRUE TRANSPARENT ALPHA outside the sand edge. Critically: NO grass carpet, green oval mat, grassy halo, surrounding meadow, raised stone rim, wall, rocks, reeds, tree, building, bridge, characters, shadow, white foam ring, white wave line, border, text or grid. The transparent outside allows the existing game grass to meet the sand naturally; never paint a green background. Generous clear margins, high-quality game-ready asset.'},
    {'key':'edge-grunge','transparent':False,'prompt':'Use case: stylized-concept. Generate an ORIGINAL grayscale seamless texture MASK for softly weathered dirt-to-grass ROAD EDGES in a polished hand-painted 2D fantasy game. One opaque square, filled edge to edge. The mask is irregular natural soil mottling: medium gray overall, broad calm cloudy areas mixed with sparse tiny rounded clustered flecks and small soft irregular chips. Organic gentle low-frequency variation, restrained fine breakup, not random high-frequency TV noise, no stripes, no repeated grid, no diagonal strokes, no hard tile border or vignette. Mostly mid-gray, a few dark gray small soft islands and lighter gray small soft islands, no pure black or white large fields. Think of compacted earth gradually breaking into sparse meadow blades; abstract mask only, no visible objects, road outlines, blades, flowers, silhouettes, lettering, symbols or actual coloured scene. Flat directly overhead material map with no lighting, bevel or cast shadow. It must read as subtle natural wear rather than gravel or rough rock.'}]
    save(ART/'creation/prompts.json',{'route':'builtin imagegen only','jobs':prompts});print('Immutable before and two original-art prompts saved')
def resize(im,w):return im.convert('RGBa').resize((round(w),round(im.height*w/im.width)),Image.Resampling.LANCZOS).convert('RGBA')
def clean(im):
    a=np.array(im.convert('RGBA'));a[a[:,:,3]<=3]=0;labs,n=label(a[:,:,3]>3);sizes=np.bincount(labs.ravel());small=sizes<12;small[0]=False;a[small[labs]]=0;im=Image.fromarray(a);box=im.getchannel('A').getbbox();return im.crop(box),list(box)
def assemble():
    import cv2
    m=read(ART/'before'/MAP);before=Image.open(OUT/'ground-before.png').convert('RGBA');road=np.array(Image.open(ROOT.parent/'outputs/town-editor-reference-axis-20261113/road-mask.png').convert('L'));road_binary=road>=128
    # Reuse the exact already-approved generated grass/material and overlay layers.
    prev=ROOT.parent/'outputs'/PREV;src=ROOT/'art-source/maps'/PREV/'creation';base=Image.open(src/'grass-base.png').convert('RGB').resize((6144,6144),Image.Resampling.LANCZOS);tone=Image.open(src/'meadow-tone.png').convert('RGB').resize((6144,6144),Image.Resampling.LANCZOS);grass=Image.composite(tone,base,Image.open(prev/'meadow-variation-mask.png')).convert('RGBA');grass.alpha_composite(Image.open(prev/'ground-details.png').convert('RGBA'));g=np.array(grass);old=np.array(before)
    # Dirt-edge mattes use authored road geometry + generated grunge, not new drawn art.
    din=distance_transform_edt(road_binary);dout=distance_transform_edt(~road_binary);signed=(din-dout).astype('float32');del din,dout
    raw=Image.open(ART/'creation/edge-grunge.png').convert('L');coarse=np.array(raw.resize((6144,6144),Image.Resampling.BILINEAR),dtype='float32');fine=np.tile(np.array(raw.resize((512,512),Image.Resampling.LANCZOS),dtype='float32'),(12,12));jitter=np.clip((coarse-128)*.20+(fine-128)*.45,-8,8)
    alpha=np.clip((signed+jitter+6)/14,0,1);alpha=alpha*alpha*(3-2*alpha);edge=(np.abs(signed)<=20)&(np.array(Image.open(prev/'paint-mask.png'))>0)
    # Take the native generated dirt swatch from the approved source, retaining its pixels/scale.
    oldmod=module('original_floor_material',ROOT/'tools/town-original-animation.py');tile=Image.open(ROOT/'art-source/maps/town-original-art-animated-npcs-20261113/creation/dirt-texture.png').convert('RGB').resize((384,384),Image.Resampling.LANCZOS);row=Image.new('RGB',(768,384));row.paste(tile,(0,0));row.paste(ImageOps.mirror(tile),(384,0));tile2=Image.new('RGB',(768,768));tile2.paste(row,(0,0));tile2.paste(ImageOps.flip(row),(0,384));dirt=Image.new('RGB',(6144,6144))
    for y in range(0,6144,768):
        for x in range(0,6144,768):dirt.paste(tile2,(x,y))
    new=np.array(Image.composite(dirt,grass.convert('RGB'),Image.fromarray((alpha*255+.5).astype('uint8'))).convert('RGBA'));out=old.copy();out[edge]=new[edge];del new,coarse,fine,jitter,alpha,signed
    # Replace the previous large mismatched grass patch with the underlying current meadow.
    fix=(4197,3421,4839,3867);x0,y0,x1,y1=fix
    city=np.zeros((6144,6144),np.uint8);xx=np.arange(6144)[None,:]
    for yy0 in range(0,6144,192):
        yy=np.arange(yy0,yy0+192)[:,None];dx=(xx-3072)/2700;dy=(yy-1520)/(2700*565/924);u=(dx+dy)/2;v=(dy-dx)/2;e=np.minimum(np.minimum(u,v),np.minimum(1-u,1-v));t=np.clip((e-.020)/.018,0,1);city[yy0:yy0+192]=(255*t*t*(3-2*t)+.5).astype('uint8')
    original_bg=Image.open(prev/'ground-before.png').convert('RGBA');repair=np.array(Image.composite(grass,original_bg,Image.fromarray(city)));permitted=np.zeros_like(edge);permitted[y0:y1,x0:x1]=True;permitted&=(city>0)&(road==0)&~edge;out[permitted]=repair[permitted];Image.fromarray(city).save(OUT/'city-paint-mask.png');del repair
    original,_=clean(Image.open(ART/'references/pond-style.png'));original=resize(original,470);assert original.size==(470,274);oa=np.array(original);green=(oa[:,:,1].astype(float)>oa[:,:,0]*.95)&(oa[:,:,1]>oa[:,:,2]*1.3);preserved=(oa[:,:,3]>240)&(~green);oa[green,3]=(oa[green,3].astype(float)*.16).astype('uint8');original=Image.fromarray(oa);im=Image.fromarray(out);im.alpha_composite(original,(4283,3507));out=np.array(im);region=out[3507:3781,4283:4753];region[preserved]=old[3507:3781,4283:4753][preserved];Image.fromarray((preserved*255).astype('uint8')).save(OUT/'old-pond-preserved-mask.png')
    # New original pond is centred in the clear south lawn, in front of the bottom wall.
    pond,crop=clean(Image.open(ART/'creation/south-pond.png'));pond=resize(pond,540);left=round(3072-pond.width/2);top=round(4380-pond.height/2);ps=np.array(pond);blue=(ps[:,:,2].astype('int16')>ps[:,:,0].astype('int16')+20)&(ps[:,:,2]>ps[:,:,1])&(ps[:,:,3]>128);water=binary_fill_holes(blue);contours,_=cv2.findContours(water.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE);contour=max(contours,key=cv2.contourArea);poly=cv2.approxPolyDP(contour,1.2,True).reshape(-1,2)+[left,top]
    water_full=np.zeros((6144,6144),bool);water_full[top:top+pond.height,left:left+pond.width]=water;pond.save(OUT/'south-pond-cutout.png',optimize=True);Image.fromarray((water_full*255).astype('uint8')).save(OUT/'new-water-mask.png');im=Image.fromarray(out);im.alpha_composite(pond,(left,top));out=np.array(im)
    # Every visible new-pool pixel stays inside the existing protected wall margin.
    pp=city;assert np.all(pp[top:top+pond.height,left:left+pond.width][ps[:,:,3]>3]==255)
    changed=[];oldwalk=np.array([[q=='1' for q in r] for r in m['collisionGrid']['passable']]);cells=water_full.reshape(192,32,192,32).any(axis=(1,3));walk=oldwalk&~cells;m['collisionGrid']['passable']=[''.join('1' if q else '0' for q in row) for row in walk];m['landscape']['blockers'].append({'id':'pond-south','kind':'polygon','points':poly.tolist()});m['landscape']['pondRevision']=REV
    Image.fromarray(out).save(OUT/'ground-after.png',optimize=True);Image.fromarray((edge*255).astype('uint8')).save(OUT/'road-edge-mask.png');Image.fromarray((cells*255).astype('uint8')).save(OUT/'new-water-cells.png')
    for c in m['scene']['floorChunks']:
        p=OUT/'textures'/Path(c['texture']+'.png').name;piece=Image.fromarray(out).crop((c['x'],c['y'],c['x']+c['width'],c['y']+c['height']));same=np.array_equal(np.array(piece),old[c['y']:c['y']+c['height'],c['x']:c['x']+c['width']]);rel='assets/resources/'+c['texture']+'.png'
        if same:shutil.copyfile(ART/'before'/rel,p)
        else:piece.save(p,optimize=True);c['sha256']=sha(p);changed.append(rel)
    m.update(revision=REV,groundArtRevision=REV);m['scene']['terrainSourceRevision']=REV;m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':m['scene']['registrySha256'],'ground':sha(OUT/'ground-after.png')}).encode()).hexdigest();m['ponds']={'revision':REV,'existing':{'placement':[4283,3507,470,274],'waterAndSandOpaquePixelsPreserved':int(preserved.sum())},'south':{'placement':[left,top,pond.width,pond.height],'waterBlockerId':'pond-south','sourceSha256':sha(ART/'creation/south-pond.png')}};save(OUT/'map.json',m);save(ART/'changed-floor-files.json',changed)
    allowed=edge.copy();allowed[y0:y1,x0:x1]=True;allowed[top:top+pond.height,left:left+pond.width]|=ps[:,:,3]>0;assert np.array_equal(out[~allowed],old[~allowed]);assert np.array_equal(walk[~cells],oldwalk[~cells]);assert np.array_equal(out[pp==0],old[pp==0]);Image.fromarray((allowed*255).astype('uint8')).save(OUT/'allowed-change-mask.png')
    save(ART/'processing-receipt.json',{'route':'builtin imagegen only','generatedCalls':2,'sources':{k:sha(ART/'creation'/(k+'.png')) for k in ['south-pond','edge-grunge']},'roadShoulderMaximumDistanceSourcePx':20,'roadWidthAndAxesPreserved':True,'roadEdgePixelCount':int(edge.sum()),'oldPondGrassRepairBox':list(fix),'oldPondWaterAndSandPreservedPixels':int(preserved.sum()),'newPond':{'crop':crop,'placement':[left,top,pond.width,pond.height],'uniformResize':True,'solidBlueWaterWithLilyHolesFilled':int(water.sum())},'newlyBlockedCells':np.argwhere(oldwalk!=walk).tolist(),'changedFloorPngCount':len(changed),'unchanged93Props':True,'outsideProtectedPixelsUnchanged':True});print('Composed',len(changed),'ground chunks; added water blocks',int((oldwalk!=walk).sum()),'south pond',pond.size,'at',left,top)

def install():
    assert not (ART/'registration.json').exists(),'Already installed'
    assert read(REPORT/'navigation.json')['status']=='pass'
    own=[MAP]+read(ART/'changed-floor-files.json')
    for rel in own+[ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target changed '+rel
    for rel in own:
        src=OUT/'map.json' if rel==MAP else OUT/'textures'/Path(rel).name;shutil.copyfile(src,ROOT/rel);d=ART/'runtime'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,d)
    prev=read(ROOT/ACTIVE);active=deepcopy(prev);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=prev,tool='tools/town-road-ponds.py');save(ROOT/ACTIVE,active)
    manifest=read(ROOT/'resource-manifest.json')
    for rel in own:
        row=next(r for r in manifest['resources'] if r['path']==rel);old=deepcopy(row);runtime=ART/'runtime'/rel;row.clear();row.update(path=rel,sha256=sha(ROOT/rel),source=str(runtime),sourceSha256=sha(runtime),artSource=REV,previousSource=old)
    save(ROOT/'resource-manifest.json',manifest);save(ART/'registration.json',{'revision':REV,'previousSource':prev,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{p:sha(ROOT/p) for p in own},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'newGenerationCalls':2,'route':'builtin imagegen only','scope':'Narrow dirt shoulders, old right-hand pond grass matte repair, additional original organic oval pond at south and its water collision cells; 93 props/portal/7 NPCs/services unchanged'});verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-ranking-board.py'),'verify'],check=True);return
    reg=read(ART/'registration.json');m=read(ROOT/MAP);old=read(ART/'before'/MAP);assert m==read(OUT/'map.json');assert sha(ROOT/MAP)==reg['runtimeMapSha256']
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h,rel
    expected=deepcopy(m)
    for k in ['revision','groundArtRevision']:expected[k]=old[k]
    for k in ['terrainSourceRevision','registrySha256','floorChunks']:expected['scene'][k]=old['scene'][k]
    expected['landscape'].pop('pondRevision');assert expected['landscape']['blockers'].pop()['id']=='pond-south';expected['collisionGrid']=old['collisionGrid'];expected.pop('ponds');assert expected==old,'Change outside approved terrain/water scope'
    before=read(ART/'before-assets.json');now=inventory();own=set(reg['runtime']);town={};textures=set()
    for a in m['scene']['assets'].values():
        textures.add(a['texture'])
        if a.get('animation'):textures.add(a['animation']['texture']);assert len(a['animation']['frames'])<=6
    for t in textures:
        rel='assets/resources/'+t+'.png';assert now[rel]==before[rel],rel;town[rel]=now[rel]
    for c in m['scene']['floorChunks']:
        rel='assets/resources/'+c['texture']+'.png';assert sha(ROOT/rel)==c['sha256'];assert Image.open(ROOT/rel).size==(1024,1024);assert now[rel+'.meta']==before[rel+'.meta']
    for rel in ['assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:assert sha(ROOT/rel)==sha(ART/'before'/rel)
    for k,h in before.items():
        if k.endswith('.png') and any(s in k for s in ['/art/mengzhong-','/art/town-bubble-icons-','/art/town-interaction-ui/']):assert now.get(k)==h,k
    prior=np.array(Image.open(OUT/'ground-before.png'));after=np.array(floor(m));assert np.array_equal(after,np.array(Image.open(OUT/'ground-after.png')));allowed=np.array(Image.open(OUT/'allowed-change-mask.png'))>0;protected=np.array(Image.open(OUT/'city-paint-mask.png'))==0;assert np.array_equal(prior[~allowed],after[~allowed]);assert np.array_equal(prior[protected],after[protected]);keep=np.array(Image.open(OUT/'old-pond-preserved-mask.png'))>0;assert np.array_equal(after[3507:3781,4283:4753][keep],prior[3507:3781,4283:4753][keep])
    water=np.array(Image.open(OUT/'new-water-cells.png'))>0;was=np.array([[v=='1' for v in row] for row in old['collisionGrid']['passable']]);walk=np.array([[v=='1' for v in row] for row in m['collisionGrid']['passable']]);assert np.array_equal(walk,was&~water);assert np.array_equal(np.argwhere(walk!=was),read(ART/'processing-receipt.json')['newlyBlockedCells']);assert all(sha(ART/'before'/p)==before[p] for p in own)
    foreign={p:{'before':h,'after':now[p]} for p,h in before.items() if p not in own and p in now and h!=now[p]};save(REPORT/'verification.json',{'status':'pass','ownChanged':len(own),'floorPngChanges':len(own)-1,'unchanged93PropsAndAllSpritePngs':True,'unchangedOutsidePixels':int(protected.sum()),'outsideApprovedTerrainEditsPixelDifference':0,'rightPondWaterAndSandPreservedPixels':int(keep.sum()),'additionalSouthPond':m['ponds']['south'],'newlyBlockedWaterCells':int((was!=walk).sum()),'spawnServicesSixFramesIconsAndExactCenteredPortalPreserved':True,'allOtherCollisionCellsPreserved':True,'foreignChangesPreserved':foreign,'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now)),'otherExistingAssetsUnchanged':sum(k not in own and k in now and now[k]==h for k,h in before.items())});print('PASS dirt shoulders / 2 ponds / exact scope, sprites, outside, core and local water collision')

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-ranking-board.py'),'compiled'],check=True);return
    p=module('ground_compile',ART/'before-tools/town-ground-calm.py');p.ROOT=ROOT;p.OUT=OUT;p.REPORT=REPORT;p.ART=ART;p.REV=REV;p.verify=verify;p.compiled()

def snapshot():
    p=module('ground_snapshot',ROOT/'tools/town-ground-calm.py');p.OUT=OUT;p.REPORT=REPORT;p.snapshot();d=read(REPORT/'stable-build.json');d['port']=9528;save(REPORT/'stable-build.json',d)

def preview():
    p=module('ground_review',ROOT/'tools/town-ground-calm.py');p.ART=ART;p.OUT=OUT;p.REPORT=REPORT;p.preview()

def finalize():
    verify();compiled()
    for n in ['verification.json','navigation.json','compiled.json','browser.json','live.json','services-browser.json','visual-browser.json','bundle-report-final.json']:assert read(REPORT/n)['status']=='pass',n
    for p in [OUT/'portable-nav/nav-report.json',OUT/'scene-preview-final/preview-qa.json']:assert read(p)['status']=='pass'
    before=read(ART/'before-assets.json');now=inventory();own=read(ART/'registration.json')['runtime'];delta={p:{'before':h,'after':now[p]} for p,h in before.items() if p in now and h!=now[p]};save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in delta.items() if p in own},'foreignChanged':{p:v for p,v in delta.items() if p not in own},'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(p in now and now[p]==h for p,h in before.items())})
    for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'builtin imagegen only','art_source':'host_image','newGenerationCalls':2,'prompts':'creation/prompts.json','originalOutputs':'creation/host-outputs.json and unaltered original PNGs','processing':'processing-receipt.json','immutableBefore':'before/ and before-assets.json','runtime':'registration.json and runtime/','userChoice':'Keep original right pond and add second irregular oval pond to south','nativePixelsInstalled':False,'browserAndRealSaveOperated':False})
    for p in (ROOT/'tools').glob('town-road-ponds*'):
        d=ART/'tools'/p.name;d.parent.mkdir(exist_ok=True);shutil.copyfile(p,d)
    for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
    print('Archived original ponds/edge source, immutable before, source chain, floor/water collision and independent QA')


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

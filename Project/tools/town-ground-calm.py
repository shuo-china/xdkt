"""Layered, restrained original ground dressing under the approved native town scene."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,math,concurrent.futures,random
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageOps
import numpy as np
ROOT=Path(__file__).resolve().parents[1];REV='town-ground-layered-calm-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def floor(m):
    im=Image.new('RGBA',(6144,6144))
    for c in m['scene']['floorChunks']:im.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA'),(c['x'],c['y']))
    return im
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'references',ART/'creation',ART/'before',OUT/'textures',REPORT]:p.mkdir(parents=True,exist_ok=True)
    m=read(ROOT/MAP);save(ART/'before-assets.json',inventory());own=[MAP,ACTIVE,'resource-manifest.json','assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']+['assets/resources/'+c['texture']+'.png' for c in m['scene']['floorChunks']]
    for rel in own:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    floor(m).save(OUT/'ground-before.png',optimize=True);shutil.copyfile(ROOT.parent/'outputs/town-editor-reference-axis-20261113/road-mask.png',ART/'references/road-mask.png');shutil.copyfile(ROOT.parent/'outputs/town-portal-crossroads-center-20261113/resolved-editor-scene.json',OUT/'resolved-editor-scene.json')
    native=ROOT.parent/'Top-Heroes-Original/resources/textures';folder=next(native.glob('Common.spriteatlas*'));items=['Tile_Grass_1_','Tile_Grass_2_','Tile_Grass_3_','Tile_Grass_4_','Tile_Road_12_','Tile_Road_13_','Tile_Road_14_','Tile_Road_17_','Dec_Grass_3_','Dec_Grass_4_','Dec_Grass_7_','Dec_grass_2_'];rows=[];sheet=Image.new('RGB',(1200,900),'#829b48');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',17)
    for i,key in enumerate(items):
        p=next(folder.glob(key+'*.png'));dst=ART/'references'/('native-'+key.rstrip('_')+'.png');shutil.copyfile(p,dst);im=Image.open(p).convert('RGBA');im.thumbnail((260,220),Image.Resampling.LANCZOS);x=i%4*300+(300-im.width)//2;y=i//4*300+35;sheet.paste(im,(x,y),im);ImageDraw.Draw(sheet).text((i%4*300+10,i//4*300+8),key.rstrip('_'),font=font,fill='white');rows.append({'key':key,'source':str(p),'sha256':sha(p),'role':'style/design reference only; no native pixels will be installed'})
    sheet.save(ART/'references/topheroes-ground-study.png');save(ART/'references/source-receipts.json',rows)
    save(ART/'plan.json',{'sceneMode':'scene_mode','viewportWidths':[1280,390,320],'world':[96,96],'sourceResolution':[6144,6144],'pixelsPerWorldUnit':64,'actorRadius':.54,'cameraAndZoom':'existing unchanged','origin':'existing source-pixel origin; crossroads [3072,3170.974025974]','propsAndDrawOrder':'all 93 placement records unchanged','terrainLayers':['quiet generated grass material','broad low-contrast meadow variations','sparse clustered ground tufts and clover','small worn-earth patches near existing ground contacts','existing straight-cross road core and pond pixels retained'],'densityPolicy':'broad grass remains dominant; small details grouped near road edges/trees/pond, open central lawns left clear','collision':'existing native grid exactly retained; all new details are flat floor paint','artRoute':'builtin imagegen only, no API/CLI','protected':'wall line, outside, portal grounding, houses/fences/NPCs, <=6 frames, icon-only bubbles, road centre and main axes, pond/shore'})
    print('frozen ground/map and authored concise terrain plan; native style study saved')

def prompts():
    m=read(ART/'before'/MAP);shutil.copyfile(ROOT/'assets/resources'/(m['scene']['assets']['subject-smith-building']['texture']+'.png'),ART/'references/approved-house-style.png')
    common='Use case: stylized-concept. Create ORIGINAL polished hand-painted 2D game GROUND artwork, compatible with the supplied warm red-roof fantasy town house. The native reference sheet is DESIGN STUDY ONLY: observe layered grass values, quiet dirt and restrained ground tufts, never reproduce its pixels, labels, diamond tiles or dark desaturated palette. Soft broad stylized shapes, clean readable HD paint, low visual noise, no photographic grain or pixel grid. Upper-left diffuse light. No text, grid lines, labels, watermark, UI, border, tree, building, furniture, lamp, path network or characters. '
    refs=[str(ART/'references/topheroes-ground-study.png'),str(ART/'references/approved-house-style.png')]
    jobs=[{'key':'grass-base','transparent':False,'references':refs,'prompt':common+'One square OPAQUE grass material swatch filling the canvas edge to edge. Healthy warm olive-meadow green, average close to RGB(132,155,65), flat ground seen from directly above. Broad very gentle irregular color drift and tiny soft brush variation, consistent lighting without central spotlight or vignette. Calm wide-open meadow, not a carpet of detailed individual blades. Visible surface should stay smooth and quiet at game scale. No grass clumps, clover, stones, flowers, soil, directional shadow, horizon or circular island. No repeating cross-hatch, checker or diagonal stripe. Material only, not a map.'},
      {'key':'meadow-tone','transparent':False,'references':refs,'prompt':common+'One square OPAQUE slightly cooler meadow grass material swatch, edge-to-edge, average close to RGB(110,143,64). Very subtle broad moss-green and leaf-green variation, matte and calm, not dark forest. Flat directly overhead surface, soft diffuse light, no vignette, linear strokes, repeated geometric pattern or hard patches. No identifiable clumps, stones, dirt, leaves, flowers, horizon, shadows or objects. This is a secondary low-contrast material that will blend softly into the main olive lawn, not a distinct floor tile or a scene.'},
      {'key':'grass-tuft','transparent':True,'references':refs,'prompt':common+'ONE small low ground-dressing cluster: 5 to 7 short soft meadow grass tufts arranged in an irregular loose horizontal group with little transparent gaps, a few broad tiny rounded leaves mixed between the blades. Fresh medium olive-green with restrained brighter tips, not neon. Orthographic isometric view, flattened oval footprint, about 2.3 times as wide as high; plants only a few centimeters tall, not a shrub, fern, bush or tall reeds. No soil patch, opaque green ground disk, flowers, pebbles, roots, object shadow or separate scenery. Entire cluster on actual transparent alpha with generous clear margins, crisp soft painted edges.'},
      {'key':'clover-patch','transparent':True,'references':refs,'prompt':common+'ONE sparse flat ground cluster of 5 or 6 small clover leaf rosettes and 3 very short grass shoots, gently irregular arrangement, leafy muted medium green with a few yellow-green highlights. Low flattened oval isometric footprint, around 2.2 times wider than tall. Very small simple leaves, minimal height; the soil must show through the transparent spaces between plants. No blossoms, mushrooms, tree, tall plants, bush, opaque green ground island, rim, dirt mound, stones or glow. Native transparent alpha outside the individual plants and between them; generous clear margins, compact single patch.'},
      {'key':'worn-earth','transparent':True,'references':refs,'prompt':common+'ONE very flat subtle worn-earth ground decal: an irregular shallow scuffed patch of warm muted ochre-tan dusty earth, with an extremely soft feathered organic perimeter and tiny transparent gaps. A few pinhead-sized beige grit flecks, maximum three, no raised stones. Isometric flattened oval about 2.5 times as wide as high. Colour close to RGB(164,132,79), low contrast and matte. No crater, hole, mound, border, bricks, footprints, wheel marks, grass, weeds, object shadow or glowing halo. No solid opaque rectangle. True transparent alpha smoothly fading around the patch, generous clear margin. Small ground wear, not a path, road, platform or large bare field.'}]
    save(ART/'creation/prompts.json',{'route':'builtin-imagegen only','jobs':jobs});print('five original low-noise ground material/decal prompts saved')

def adopt():
    for row in read(ART/'creation/host-outputs.json'):
        p=ART/'creation'/(row['key']+'.png')
        if p.exists():assert sha(p)==sha(row['path'])
        else:shutil.copyfile(row['path'],p)
    print('five built-in originals copied without alteration')

def clean(im):
    from scipy.ndimage import label,maximum
    a=np.array(im.convert('RGBA'));a[a[:,:,3]<=3]=0;ids,n=label(a[:,:,3]>0,np.ones((3,3)));peaks=maximum(a[:,:,3],ids,np.arange(1,n+1));drop=np.zeros(n+1,bool);drop[1:]=peaks<64;a[drop[ids]]=0;return Image.fromarray(a)

def compose():
    old=read(ART/'before'/MAP);prior=Image.open(OUT/'ground-before.png').convert('RGB');road=Image.open(ART/'references/road-mask.png').convert('L');road_a=np.array(road);base=Image.open(ART/'creation/grass-base.png').convert('RGB').resize((6144,6144),Image.Resampling.LANCZOS);tone=Image.open(ART/'creation/meadow-tone.png').convert('RGB').resize((6144,6144),Image.Resampling.LANCZOS)
    xs=np.arange(6144)[None,:];paint=np.zeros((6144,6144),np.uint8);macro=paint.copy();regions=[(3070,2060,660,400,.40),(1810,2760,530,330,.32),(4300,2760,600,360,.42),(2240,3600,430,270,.27),(3770,3850,450,310,.32),(2990,4260,650,370,.45)]
    for y in range(0,6144,192):
        yy=np.arange(y,min(y+192,6144))[:,None];dx=(xs-3072)/2700;dy=(yy-1520)/(2700*565/924);u=(dx+dy)/2;v=(dy-dx)/2;edge=np.minimum(np.minimum(u,v),np.minimum(1-u,1-v));t=np.clip((edge-.020)/.018,0,1);p=t*t*(3-2*t)
        ddx=np.maximum(np.maximum(4283-xs,0),xs-4753);ddy=np.maximum(np.maximum(3507-yy,0),yy-3781);distance=np.sqrt(ddx**2+ddy**2);pp=np.clip(distance/85,0,1);p*=pp*pp*(3-2*pp);paint[y:y+len(yy)]=(p*255+.5).astype('uint8');mix=np.zeros_like(p)
        for cx,cy,rx,ry,op in regions:mix=np.maximum(mix,np.exp(-2.8*(((xs-cx)/rx)**2+((yy-cy)/ry)**2))*op)
        macro[y:y+len(yy)]=(mix*255+.5).astype('uint8')
    grass=Image.composite(tone,base,Image.fromarray(macro));foundation=Image.composite(prior,grass,road).convert('RGBA');decals=Image.new('RGBA',(6144,6144));records=[];rng=random.Random(20261113);assets={}
    for key in ['grass-tuft','clover-patch','worn-earth']:
        src=ART/'creation'/({'worn-earth':'worn-earth-fixed.png','grass-tuft':'grass-tuft-fixed.png'}.get(key,key+'.png'));im=clean(Image.open(src));box=im.getchannel('A').getbbox();assets[key]=im.crop(box);save(ART/'creation'/(key+'-processing.json'),{'source':str(src),'sourceSha256':sha(src),'crop':box,'processing':'near-transparent/detached faint cleanup, uniform premultiplied resize, opacity at composition only'})
    def stamp(key,x,y,width,opacity=1,flip=False):
        src=assets[key];h=round(src.height*width/src.width);im=src.convert('RGBa').resize((round(width),h),Image.Resampling.LANCZOS).convert('RGBA')
        if flip:im=ImageOps.mirror(im)
        aa=np.array(im);aa[:,:,3]=(aa[:,:,3].astype('float32')*opacity+.5).astype('uint8');im=Image.fromarray(aa);xy=(round(x-width/2),round(y-h/2));decals.alpha_composite(im,xy);records.append({'key':key,'center':[x,y],'width':width,'height':h,'opacity':opacity,'flip':flip})
    trees=[]
    for p in old['scene']['props']:
        if p.get('role')!='tree':continue
        a=old['scene']['assets'][p['assetId']];x=p['x']+a['width']*p['scale']*(.5-p['pivot'][0]);y=p['y']+a['height']*p['scale']*(.92-p['pivot'][1]);trees.append((x,y));stamp('worn-earth',x,y+9,135,.17,False)
        stamp('grass-tuft',x+(-1 if len(trees)%2 else 1)*75,y+30,150+rng.randrange(25),.80,bool(len(trees)%2))
    clovers=[(2580,2130),(3460,2180),(1790,2810),(4370,2860),(2260,3080),(2720,3740),(3720,3860),(3180,4290),(4150,3560),(4740,3785),(4580,3880),(2070,3930)]
    for i,(x,y) in enumerate(clovers):stamp('clover-patch',x,y,145+(i%3)*18,.70,bool(i%2))
    shoulders=[(2210,2810),(3820,2720),(1730,3670),(4220,3610),(2560,4070),(3410,4130)]
    for i,(x,y) in enumerate(shoulders):stamp('grass-tuft',x,y,170,.72,bool(i%2))
    stamp('worn-earth',3250,2900,260,.18);stamp('worn-earth',2500,3310,155,.14);stamp('worn-earth',1920,3660,155,.14);stamp('worn-earth',3980,3520,150,.14)
    da=np.array(decals);da[:,:,3]=(da[:,:,3].astype('uint16')*(255-road_a).astype('uint16')//255).astype('uint8');decals=Image.fromarray(da);foundation.alpha_composite(decals);result=Image.composite(foundation.convert('RGB'),prior,Image.fromarray(paint)).convert('RGBA');pa=np.array(prior);after=np.array(result);protected=(paint==0)|(road_a>=240);after[protected,:3]=pa[protected];after[:,:,3]=255;result=Image.fromarray(after);result.save(OUT/'ground-after.png',optimize=True);Image.fromarray(paint).save(OUT/'paint-mask.png');Image.fromarray(macro).save(OUT/'meadow-variation-mask.png');decals.save(OUT/'ground-details.png',optimize=True)
    changed=[];m=deepcopy(old)
    for c in m['scene']['floorChunks']:
        p=OUT/'textures'/(Path(c['texture']).name+'.png');result.crop((c['x'],c['y'],c['x']+c['width'],c['y']+c['height'])).save(p,optimize=True);before=Image.open(ART/'before/assets/resources'/(c['texture']+'.png')).convert('RGBA');same=np.array_equal(np.array(before),np.array(Image.open(p)))
        if not same:c['sha256']=sha(p);changed.append('assets/resources/'+c['texture']+'.png')
        else:shutil.copyfile(ART/'before/assets/resources'/(c['texture']+'.png'),p)
    m.update(revision=REV,groundArtRevision=REV);m['scene']['terrainSourceRevision']=REV;m['scene']['registrySha256']=hashlib.sha256(json.dumps({'previous':old['scene']['registrySha256'],'newGround':sha(OUT/'ground-after.png')},sort_keys=True).encode()).hexdigest();save(OUT/'map.json',m);save(ART/'changed-floor-files.json',changed)
    details_alpha=np.array(decals)[:,:,3];inside=paint>240;grass_region=inside&(road_a==0);coverage=float(((details_alpha>16)&grass_region).sum()/grass_region.sum());assert coverage<.045
    assert np.array_equal(after[paint==0,:3],pa[paint==0]);assert np.array_equal(after[road_a>=240,:3],pa[road_a>=240]);assert np.array_equal(after[3507:3781,4283:4753,:3],pa[3507:3781,4283:4753]);save(ART/'terrain-processing.json',{'route':'builtin-imagegen only','nativePixelsInstalled':False,'grassMaterialPlacement':'single full-surface image, no mirrored repetitive quilting','meadowRegions':regions,'decals':records,'detailGrassAreaFraction':coverage,'protectedOutsidePixelCount':int((paint==0).sum()),'roadCorePixelsPreserved':int((road_a>=240).sum()),'pondRectPreserved':[4283,3507,470,274],'changedFloorCount':len(changed),'placementAndCollisionUnchanged':True});print('layered ground composed:',len(records),'small decals,',round(coverage*100,2),'percent grass detail cover,',len(changed),'changed chunks')

def preview():
    old=read(ART/'before'/MAP)
    def render(base):
        im=base.convert('RGBA')
        for p in sorted(old['scene']['props'],key=lambda p:p['depth']):
            a=old['scene']['assets'][p['assetId']];piece=Image.open(ROOT/'assets/resources'/(a['texture']+'.png')).convert('RGBA')
            if a.get('animation'):
                an=a['animation'];s=an['pixelScale'];w=round(piece.width*s);h=round(piece.height*s);x=p['x']+an['offset'][0]-an['anchor'][0]*s;y=p['y']-an['offset'][1]-an['anchor'][1]*s
                if p.get('flipX'):x=p['x']-an['offset'][0]-(piece.width-an['anchor'][0])*s
            else:w=round(p.get('width',a['width']*p['scale']));h=round(p.get('height',a['height']*p['scale']));x=p['x']-w*p['pivot'][0];y=p['y']-h*p['pivot'][1]
            piece=piece.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
            if p.get('flipX'):piece=ImageOps.mirror(piece)
            im.alpha_composite(piece,(round(x),round(y)))
        return im
    before=render(Image.open(OUT/'ground-before.png'));after=render(Image.open(OUT/'ground-after.png'));after.save(OUT/'town-after-6144.png',optimize=True);before.crop((180,1160,5964,5000)).resize((1446,960),Image.Resampling.LANCZOS).save(REPORT/'town-before.png');after.crop((180,1160,5964,5000)).resize((1446,960),Image.Resampling.LANCZOS).save(REPORT/'town-after.png');after.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(OUT/'scene-preview-image.png',optimize=True)
    compare=Image.new('RGB',(1928,680),'#f1ead7');compare.paste(Image.open(REPORT/'town-before.png').resize((964,640),Image.Resampling.LANCZOS),(0,40));compare.paste(Image.open(REPORT/'town-after.png').resize((964,640),Image.Resampling.LANCZOS),(964,40));font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20);d=ImageDraw.Draw(compare);d.text((18,10),'调整前',fill='#614e30',font=font);d.text((982,10),'调整后 · 草地层次与集中细节',fill='#614e30',font=font);compare.save(REPORT/'before-after.png');print('composed real-size unchanged town subjects over before/after ground')
def install():
    assert not (ART/'registration.json').exists(),'Already installed; before is immutable'
    assert read(REPORT/'navigation.json')['status']=='pass'
    own=[MAP]+read(ART/'changed-floor-files.json')
    for rel in own+[ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target changed: '+rel
    for rel in own:
        src=OUT/'map.json' if rel==MAP else OUT/'textures'/Path(rel).name
        shutil.copyfile(src,ROOT/rel);dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-ground-calm.py');save(ROOT/ACTIVE,active)
    manifest=read(ROOT/'resource-manifest.json')
    for rel in own:
        row=next(r for r in manifest['resources'] if r['path']==rel);oldrow=deepcopy(row);runtime=ART/'runtime'/rel;row.clear();row.update(path=rel,sha256=sha(ROOT/rel),source=str(runtime),sourceSha256=sha(runtime),artSource=REV,previousSource=oldrow)
    save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{p:sha(ROOT/p) for p in own},'sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'scope':'Floor paint only; all original geometry, 93 props, crossroads-centred portal, spawn, services, <=6-frame NPCs and icon-only bubbles preserved','newGenerationCalls':7,'artSource':'host_image','route':'builtin imagegen only','originalNativePixelsInstalled':False})
    verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-road-ponds.py'),'verify'],check=True);return
    reg=read(ART/'registration.json');m=read(ROOT/MAP);old=read(ART/'before'/MAP);assert m==read(OUT/'map.json');assert sha(ROOT/MAP)==reg['runtimeMapSha256']
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h,rel
    expected=deepcopy(m);expected['revision']=old['revision'];expected.pop('groundArtRevision');expected['scene']['terrainSourceRevision']=old['scene']['terrainSourceRevision'];expected['scene']['registrySha256']=old['scene']['registrySha256'];expected['scene']['floorChunks']=old['scene']['floorChunks'];assert expected==old,'Unexpected geometry or feature change'
    before=read(ART/'before-assets.json');now=inventory();own=set(reg['runtime']);town=[]
    for a in m['scene']['assets'].values():
        town.append('assets/resources/'+a['texture']+'.png')
        if 'animation' in a:town.append('assets/resources/'+a['animation']['texture']+'.png');assert len(a['animation']['frames'])<=6
    for rel in set(town):assert now[rel]==before[rel],rel
    for c in m['scene']['floorChunks']:
        rel='assets/resources/'+c['texture']+'.png';assert sha(ROOT/rel)==c['sha256'];assert Image.open(ROOT/rel).size==(1024,1024);assert now[rel+'.meta']==before[rel+'.meta']
    for rel in ['assets/resources/data/mengzhong-npcs.json','art-source/ui/town-interactions-active.json']:assert sha(ROOT/rel)==sha(ART/'before'/rel),rel
    for k,v in before.items():
        if k.endswith('.png') and any(s in k for s in ['/art/mengzhong-','/art/town-bubble-icons-','/art/town-interaction-ui/']):assert now.get(k)==v,k
    prior=np.array(Image.open(OUT/'ground-before.png').convert('RGBA'));after=np.array(floor(m));assert np.array_equal(after,np.array(Image.open(OUT/'ground-after.png').convert('RGBA')))
    paint=np.array(Image.open(OUT/'paint-mask.png'));road=np.array(Image.open(ART/'references/road-mask.png'));assert np.array_equal(prior[paint==0],after[paint==0]);assert np.array_equal(prior[road>=240],after[road>=240]);assert np.array_equal(prior[3507:3781,4283:4753],after[3507:3781,4283:4753]);assert all(sha(ART/'before'/p)==before[p] for p in own)
    changes={k:{'before':v,'after':now[k]} for k,v in before.items() if k in now and v!=now[k]};foreign={k:v for k,v in changes.items() if k not in own};added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now))
    save(REPORT/'verification.json',{'status':'pass','ownChanged':len(own),'changedFloorPngs':len(own)-1,'unchangedTownObjectPngs':len(set(town)),'protectedOutsidePixels':int((paint==0).sum()),'preservedRoadCorePixels':int((road>=240).sum()),'pondPixelsUnchanged':True,'all93PlacementsCollisionSpawnAndServicesUnchanged':True,'floorMetaUuidsDimensionsUnchanged':True,'detailGrassAreaFraction':read(ART/'terrain-processing.json')['detailGrassAreaFraction'],'foreignChangesPreserved':foreign,'foreignAdded':added,'foreignRemoved':removed,'otherExistingAssetsUnchanged':sum(k not in own and k in now and now[k]==v for k,v in before.items())})
    print('PASS restrained original ground; protected outside/road/pond exact; all props and navigation data unchanged')

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-road-ponds.py'),'compiled'],check=True);return
    import importlib.util
    spec=importlib.util.spec_from_file_location('portal_check',ART/'before-tools/town-portal-center.py');p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p);p.ROOT=ROOT;p.OUT=OUT;p.REPORT=REPORT;p.ART=ART;p.verify=verify;p.compiled()
    build=OUT/'build-final' if (OUT/'build-final').exists() else ROOT/'build/web-desktop'
    ui=['art/town-bubble-icons-20261113/'+k for k in ['armor','accessory','weapon']]+['maps/mengzhong-original-art/ui-'+k for k in ['panel','close','bubble','recycle']]+['art/mengzhong-square-icons/'+k for k in ['strengthen','bloodstone','membership','berserk','portal']]+['art/town-interaction-ui/portal-frame']
    for t in ui:
        src=ROOT/'assets/resources'/(t+'.png');uid=read(str(src)+'.meta')['uuid'];ps=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(ps)==1 and sha(ps[0])==sha(src),t
    d=read(REPORT/'compiled.json');d.update(pngs=100,groundRevision=REV,extraTownUiPngs=13);save(REPORT/'compiled.json',d)

def snapshot():
    src=ROOT/'build/web-desktop';dst=OUT/'build-final';assert not dst.exists();before={p.relative_to(src).as_posix():sha(p) for p in src.rglob('*') if p.is_file()};assert 'index.html' in before;shutil.copytree(src,dst);assert all(sha(src/p)==h and sha(dst/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'path':str(dst),'port':9527});print('stable complete build',len(before),'files')

def finalize():
    verify();compiled()
    for n in ['verification.json','navigation.json','compiled.json','browser.json','live.json','services-browser.json','visual-browser.json','bundle-report-final.json']:assert read(REPORT/n)['status']=='pass',n
    assert read(OUT/'portable-nav/nav-report.json')['status']=='pass'
    assert read(OUT/'scene-preview/preview-qa.json')['status']=='pass'
    before=read(ART/'before-assets.json');now=inventory();own=read(ART/'registration.json')['runtime'];changed={p:{'before':before[p],'after':now[p]} for p in before if p in now and before[p]!=now[p]};save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in changed.items() if p in own},'foreignChanged':{p:v for p,v in changed.items() if p not in own},'foreignAdded':sorted(set(now)-set(before)),'foreignRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(p in now and now[p]==h for p,h in before.items())})
    for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'artSource':'host_image','route':'builtin imagegen only','newGenerationCalls':7,'acceptedGeneratedComponents':5,'rejectedEarlyCutouts':['grass-tuft.png (shared oval platform/halo)','worn-earth.png (light matte edge)'],'prompts':'creation/prompts.json and *-edge-fix-prompt.txt','rawOutputs':'creation/host-outputs.json and byte-identical PNGs','processing':'terrain-processing.json and creation/*-processing.json','nativeStudy':'references/source-receipts.json; style study only, no original pixels installed','immutableBefore':'before/ and before-assets.json','runtime':'registration.json and runtime/','userBrowserAndSavesOperated':False})
    for name in ['town-ground-calm.py','town-ground-calm-nav.cjs','town-ground-calm-test.cjs','town-ground-calm-live.cjs','town-ground-services-test.cjs','town-ground-visual-test.cjs','town-ground-maintenance.py','town-ground-preview.py']:
        p=ROOT/'tools'/name;dst=ART/'tools'/name;dst.parent.mkdir(exist_ok=True);shutil.copyfile(p,dst)
    for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
    print('Ground source chain, 7 built-in outputs, prompts, before, runtime identities and checks archived')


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

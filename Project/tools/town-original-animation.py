"""Original town art audit and independent PNG-frame NPC loops."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,math,uuid,concurrent.futures
from PIL import Image,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1];REV='town-original-art-animated-npcs-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';NPC='assets/resources/data/mengzhong-npcs.json';ACTIVE='art-source/maps/mengzhong-active.json';PREFIX='maps/mengzhong-original-art'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
NPC_KEYS={'smith':'subject-smith-npc','weapons':'weapon-seller-npc','membership':'subject-vip-npc','recycle':'subject-recycle-npc','bloodstone':'subject-bloodstone-npc','tailor':'tailor-visitor','jeweller':'gemshop-npc'}
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'references',ART/'creation',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    files=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:before=dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),files))
    save(ART/'before-assets.json',before)
    own=[MAP,NPC,ACTIVE,'resource-manifest.json','art-source/ui/town-interactions-active.json']+['assets/scripts/'+n for n in ['SharedMapScene.ts','DemoGame.ts','TownInteractionUi.ts']]
    for rel in own:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    m=read(ROOT/MAP);save(ART/'layout-baseline.json',{'approvedLayout':m['approvedLayout'],'collisionGrid':m['collisionGrid'],'heroSpawn':m['heroSpawn'],'props':m['scene']['props'],'sceneScale':m['scene']['displayScale']})
    for key,aid in NPC_KEYS.items():shutil.copyfile(ROOT/'assets/resources'/(m['scene']['assets'][aid]['texture']+'.png'),ART/'references'/(key+'-previous.png'))
    shutil.copyfile('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-8bb422c6-1166-47e6-8003-116a11efc3b5.png',ART/'references/user-working-npcs.png')
    shutil.copyfile(ROOT/'assets/resources'/(m['scene']['assets']['subject-smith-building']['texture']+'.png'),ART/'references/approved-forge-style.png')
    # Geometry-only conditioning diagram; no code-drawn pixels enter runtime art.
    im=Image.new('RGB',(1024,768),'#f4f1e6');d=ImageDraw.Draw(im);u=np.array([160,160*565/924]);v=np.array([-160,160*565/924]);o=np.array([180,190])
    p=lambda c,r,z=0:tuple(o+u*c+v*r-np.array([0,z]))
    def polygon(q,fill):d.polygon(q,fill=fill);d.line(q+[q[0]],fill='#675a4c',width=3)
    polygon([p(0,.24),p(4,.24),p(4,.24,95),p(0,.24,95)],'#b0ad9d');polygon([p(0,0,95),p(4,0,95),p(4,.24,95),p(0,.24,95)],'#d8d1b9');polygon([p(4,0),p(4,.24),p(4,.24,95),p(4,0,95)],'#97968a')
    for c in np.arange(0,4,.5):polygon([p(c,.24,95),p(c+.28,.24,95),p(c+.28,.24,125),p(c,.24,125)],'#c3bdab')
    d.line([p(0,.24),p(4,.24)],fill='#bd4132',width=4);im.save(ART/'references/wall-camera-guide.png')
    sheet=Image.new('RGB',(1750,1000),'#809840');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',22)
    for i,key in enumerate(NPC_KEYS):
        im=Image.open(ART/'references'/(key+'-previous.png')).convert('RGBA');im.thumbnail((220,420),Image.Resampling.LANCZOS);x=i%7*250+(250-im.width)//2;sheet.paste(im,(x,65),im);ImageDraw.Draw(sheet).text((i%7*250+10,15),key,font=font,fill='white')
    sheet.crop((0,0,1750,520)).save(REPORT/'npcs-before.jpg',quality=95)
    save(ART/'route.json',{'art_source':'host_image','route':'builtin-imagegen','nativeVideoTool':False,'userConstraint':'Only built-in imagegen; no external API/CLI','animationMethod':'Individually generated transparent pose PNGs, not character sprite-sheet generation; existing accepted five masters retained','scope':'Current town scene and its NPC entry artwork; existing player and unrelated game pages unchanged','wallDirection':'Great Wall-inspired grey brick crenellations and flat square beacon towers; wall line/corners/collision fixed'})
    print('frozen town before, exact layout/collision and seven NPC references')

def prompts():
    refs=ART/'references'
    style='Use case: stylized-concept. Original hand-painted 2D fantasy mobile town artwork, warm red-roof cottage-compatible colors, chunky clean readable shapes, soft upper-left light, full color HD illustration, no pixel grid. Orthographic isometric ground axes (+1,+0.61147) and (-1,+0.61147), all posts vertical. True transparent alpha, clear margins, no cropping, lettering, logos, UI, magic effects or separate scenery. '
    common=style+'ONE stationary service character and their attached work prop in a single sprite. Canonical facing DOWN-RIGHT U+ at 45 degrees on the ground, head, torso and feet all oriented coherently. Three-head-tall adult chibi, large expressive readable face, broad simple material shapes, never a rough pixel-sprite. Feet planted; no cast shadow outside the subject. Leave 16 percent empty top margin for a small working gesture; keep generous side margin. '
    jobs=[{'key':'smith-master','prompt':common+'Subject: an ORIGINAL friendly male forge artisan wearing a red folded bandana, cream rolled-sleeve shirt, brown leather apron, dark trousers and sturdy boots, short brown beard and thick eyebrows. He stands slightly behind and to the left of a solid dark steel anvil mounted on a round oak block with metal bands, exactly as a working smith. His near right hand holds a short wooden-handled blacksmith hammer low over the anvil in a relaxed ready pose, far hand holds metal tongs on a tiny steel piece. Keep the anvil small enough for the whole compact human/work cluster to read vertically. Base rest pose, both eyes open. The screenshot is work-role/composition reference ONLY; rebuild the face and all tools as polished HD art in the approved house style. No background floor, forge building or bubble.','references':[str(refs/'user-working-npcs.png'),str(refs/'approved-forge-style.png')]},
    {'key':'weapons-master','prompt':common+'Subject: an ORIGINAL friendly male weapon merchant/artisan in an olive green soft cap, short brown hair and neat moustache, cream rolled sleeves, russet waistcoat and dark boots. He sits or stands naturally behind a compact waist-high oak workbench with a tiny silver short-sword blade, leather roll and sharpening tool. He is inspecting the blade with his near right hand held low, left hand steady on the table. No weapons rack, no extra tools outside the compact single character-and-bench cluster. Base rest pose, eyes open. Rebuild the old screenshot figure in polished HD house-compatible art, not a blown-up pixel sprite. Face and feet down-right U+, bench edges exactly parallel to the two ground axes.','references':[str(refs/'user-working-npcs.png'),str(refs/'approved-forge-style.png')]},
    {'key':'greatwall-module','prompt':style+'One SHORT MODULAR STRAIGHT SECTION of the Chinese Great Wall. Follow the supplied geometry guide for the parallel camera and exact down-right slope. Grey-tan stone bricks, thick masonry, a narrow flat walkable stone top, Chinese-style solid parapet with square crenellations and arrow slits, 5 or 6 evenly spaced battlements. No blue roof, conical tower, European castle turret, flag, banner, roof, people, foliage, rocks, symbols or extra floor. This is a low wall run, not a building or a tower. Both ends must be clean and joinable to another identical run; no protruding pillars or oversized end cap. Minimal integral footing, no surrounding dirt island. Crenellated top line and the bottom contact line run parallel to (+1,+0.61147). Material shading should be compatible with the approved warm stone/timber town houses. Complete wall with transparent clear padding.','references':[str(refs/'wall-camera-guide.png'),str(refs/'approved-forge-style.png')]},
    {'key':'greatwall-tower','prompt':style+'One compact square BEACON WATCHTOWER inspired by the Chinese Great Wall, roofless crenellated terrace and solid grey-tan brick masonry. Two equally visible vertical wall faces; both base edges exactly parallel to the two isometric grid axes. Small arched observation opening/arrow slit on each face, broad chunky stone corner blocks, subtle weathering. Low military stone beacon tower, not an inhabited house. No blue pointed roof, no pagoda roof, no European conical castle turret, no flag, no text, no adjoining wall runs or ground patch. Modestly tall silhouette, about 1.5 times as tall as wide, so it works as the four corners of an existing enclosure. Flat crenellated top, warm upper-left daylight, true transparent cutout.','references':[str(refs/'approved-forge-style.png')]}]
    save(ART/'creation/master-prompts.json',{'route':'builtin-imagegen','jobs':jobs});print('saved initial four master prompts')

def terrain_prompts():
    jobs=[{'key':'grass-texture','transparent':False,'prompt':'Use case: stylized-concept. A new original seamless hand-painted GRASS GROUND TEXTURE for the approved isometric fantasy town. Flat orthographic material swatch fills the entire square image, no viewpoint or horizon. Warm muted yellow-green with average close to RGB(128,152,64), delicate low contrast natural grass mottling, tiny indistinct blades and soft painterly grain. Uniform diffuse lighting over the whole swatch, matte finish, no directional vignette, shadows, tree, flower, rock, weed cluster, paths, grid, floor diamond, border or text. Avoid strong large blobs or iconic details that reveal repetition. OPAQUE image, not transparent. It will replace an existing material under unchanged paths and objects; no map, only seamless ground material.'},
          {'key':'dirt-texture','transparent':False,'prompt':'Use case: stylized-concept. A new original seamless hand-painted COMPACTED EARTH ROAD MATERIAL swatch for a warm isometric fantasy village. Entire square image uniformly filled with warm desaturated ochre tan compacted soil, average color close to RGB(177,143,91). Fine restrained earth grain and sparse tiny light beige specks, extremely low contrast, broad readable clean surface. This is DIRT, no paving bricks or cobbles. Flat orthographic material only, uniform diffuse light, no road outline, grass edge, floor diamond, border, horizon, wheel marks, footprints, large stones, shadow, glow, grid, text, logos or objects. OPAQUE, not transparent. Must tile without a visible boundary, no vignette. The existing straight cross-road mask is preserved separately.'}]
    save(ART/'creation/terrain-prompts.json',{'route':'builtin-imagegen','jobs':jobs});print('two opaque original terrain prompts saved')

def audit():
    m=read(ART/'before'/MAP);editor_receipts=read(ROOT/'art-source/maps/town-editor-layout-installed-20261113/asset-receipts.json');native_sources=read(ROOT/'art-source/maps/town-natural-approved-20261112/editor-source/sources.json')['assets'];rows=[]
    for aid,a in m['scene']['assets'].items():
        if aid.startswith(('rear-wall','front-wall')):origin='native Top-Heroes wall/tower composition';action='regenerate Great Wall-style modules and beacon tower; recompose the same twenty placement boxes'
        else:
            source=editor_receipts[aid]['source'];origin='builtin-imagegen original via '+source;action='regenerate working master and animate' if aid in [NPC_KEYS['smith'],NPC_KEYS['weapons']] else 'add PNG pose loop from approved master' if aid in NPC_KEYS.values() else 'retain approved generated artwork'
        rows.append({'assetId':aid,'runtime':a['texture']+'.png','sha256':a['sha256'],'origin':origin,'action':action})
    save(ART/'origin-audit.json',{'revision':REV,'scope':'town scene and NPC service artwork, not unrelated player/outfit/maps/pages','sceneAssets':rows,'terrain':{'grass':'Top-Heroes original grass2, regenerate','road':'Top-Heroes Tile_Road12..17 composition, regenerate material only','pond':'already built-in generated pond from town-reference-interior; retain source and silhouette'},'ui':{'bubble':'native; regenerate','panel':'native bg_panel1_new; regenerate','close':'native; regenerate','recycle':'native UI crop; regenerate','portal-frame':'already built-in generated; retain','otherServiceIcons':'five already built-in generated in mengzhong-square-icons-20261104; retain'},'nativeSourceEvidence':{k:v for k,v in native_sources.items() if k in ['native-wall-a','native-blue-tower-source','grass-top-b']}})
    print('audited 44 scene assets, ground recipes, and visible service UI sources')

def adopt():
    for r in read(ART/'creation/host-outputs.json'):
        dst=ART/'creation'/(r['key']+'.png')
        if dst.exists():assert sha(dst)==sha(r['path'])
        else:shutil.copyfile(r['path'],dst)
    print('archived original host PNGs without alteration')

def clean(im):
    from scipy.ndimage import label,maximum
    a=np.array(im.convert('RGBA'));a[a[:,:,3]<=3]=0;ids,n=label(a[:,:,3]>0,np.ones((3,3)));peaks=maximum(a[:,:,3],ids,np.arange(1,n+1));drop=np.zeros(n+1,bool);drop[1:]=peaks<64;a[drop[ids]]=0;return Image.fromarray(a)

def canonical_masters():
    old=read(ART/'before'/MAP);metadata={}
    for key,aid in NPC_KEYS.items():
        source=ART/'creation'/(key+'-master.png') if key in ['smith','weapons'] else ART/'references'/(key+'-previous.png');im=clean(Image.open(source));crop=im.getchannel('A').getbbox();im=im.crop(crop);a=np.array(im);ys,xs=np.nonzero(a[:,:,3]>128);fy=int(ys.max());fx=float(np.median(xs[ys>=fy-2]));sc=min(840/im.width,1120/im.height,432/max(fx,im.width-fx));w=round(im.width*sc);h=round(im.height*sc);im=im.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');x=round(512-fx*sc);y=round(1330-fy*sc);canvas=Image.new('RGBA',(1024,1536));canvas.alpha_composite(im,(x,y));dest=ART/'masters'/key;dest.mkdir(parents=True,exist_ok=True);canvas.save(dest/'reference.png',optimize=True)
        prior=Image.open(ART/'references'/(key+'-previous.png')).convert('RGBA');a=np.array(prior);py,px=np.nonzero(a[:,:,3]>128);pfy=int(py.max());pfx=float(np.median(px[py>=pfy-2]));p=next(p for p in old['scene']['props'] if p['assetId']==aid);vw=p.get('width',prior.width*p['scale']);vh=p.get('height',prior.height*p['scale']);old_h=(py.max()-py.min()+1)/prior.height*vh;c=np.array(canvas);cy,cx=np.nonzero(c[:,:,3]>128);scale=old_h/(cy.max()-cy.min()+1)
        data={'name':key,'assetId':aid,'route':'builtin-imagegen' if key in ['smith','weapons'] else 'existing-approved-builtin-imagegen','source':str(source),'sourceSha256':sha(source),'reference':str(dest/'reference.png'),'referenceSha256':sha(dest/'reference.png'),'sourceSize':[1024,1536],'sourceAnchor':[512,1330],'facing':'u+','finish':'hd','scenePixelsPerCanonicalPixel':float(scale),'oldVisibleHeight':float(old_h),'parentFootOffsetSource':[(pfx/prior.width-.5)*vw,(1-pfy/prior.height)*vh],'normalization':{'crop':crop,'uniformScale':sc,'translation':[x,y]}};save(dest/'master.json',data);metadata[key]=data
    save(ART/'masters.json',metadata);print('seven fixed-canvas, fixed-foot canonical masters ready')

def pose_prompts():
    masters=read(ART/'masters.json');jobs=[]
    common='Use case: precise-object-edit. This is ONE pose of the EXACT character and props in the supplied accepted master. Preserve identity, face, costume, materials, colors, camera, down-right facing, full composition, subject size and the SAME transparent portrait canvas. Keep both boots and every stationary prop at the exact same image coordinates; do not zoom, recrop, move, turn, mirror or redesign. Keep the master framing: 1024x1536 portrait, grounded anchor at (512,1330), generous transparent space at top and bottom. Native alpha, no new background, shadow, text, border, effects or extra props. Render a single character pose, not a sheet. All unmentioned details stay unchanged. '
    changes={'smith':[('raise','ONLY CHANGE: the near right forearm lifts the hammer to around shoulder/cheek height for the preparatory blacksmith stroke. Elbow bends naturally. Far hand and tongs remain on the same small metal piece, head and torso barely tilt toward the anvil. Anvil and oak block are exactly stationary. Eyes focused on the work.'),('strike','ONLY CHANGE: the near right arm reaches downward so the flat hammer face touches the small metal piece on the anvil. Natural bent elbow and small working lean, eyes focused. Do not bend the anvil, block or boots. No sparks or motion blur.'),('recover','ONLY CHANGE: hammer hand is halfway raised back from the metal, just above waist height, body returns toward the master pose. Boots, far hand, tongs, steel piece, anvil and wood block stay planted.'),('blink','ONLY CHANGE: eyelids are gently closed in a natural quick blink. Every other element, including arms, hammer, feet, anvil and block, is unchanged from the master.')],
             'weapons':[('inspect','ONLY CHANGE: his near right wrist tilts the same short silver blade slightly toward his face as he inspects it, head tips a few degrees toward the blade. Left hand, feet, bench, sharpening stone and leather roll remain at exact master coordinates.'),('show','ONLY CHANGE: his near right forearm extends the same short blade forward a little toward the down-right customer, as a friendly sales demonstration. Keep the torso, left hand and table completely steady; no new weapon.'),('blink','ONLY CHANGE: eyelids softly closed for a quick blink, all other master details and the blade position exactly unchanged.')]}
    for key,m in masters.items():
        phases=changes.get(key,[('breathe','ONLY CHANGE: a subtle relaxed inhalation: shoulders and upper chest rise a very small amount, with a barely lifted scarf/cape/apron fold. Keep the head, hands, accessories, skirt hem and boot contact positions unchanged; movement is under 2 percent of body height.'),('blink','ONLY CHANGE: the eyes close gently for one natural blink. Every other part of the character, clothing, hands, staff/scroll, feet and silhouette remains exactly as the master.')])
        for phase,change in phases:jobs.append({'key':key+'-'+phase,'npc':key,'phase':phase,'prompt':common+change,'references':[m['reference']],'transparent':True})
    save(ART/'creation/pose-prompts.json',{'route':'builtin-imagegen','method':'individual PNG key poses because user restricts generation to built-in image tool','jobs':jobs});print('saved',len(jobs),'independent PNG pose prompts')

def ui_prompts():
    style='Use case: stylized-concept. Original polished 2D hand-painted fantasy game interface cutout, warm cream and restrained copper-brown outline, soft upper-left lighting, readable simple forms. True transparent alpha, clean clear padding, no text, logos, grid, watermark or background. '
    jobs=[
      {'key':'ui-bubble','prompt':style+'ONE blank cream NPC speech bubble, near circular upper body and a short centered downward pointed tail. Flat warm ivory center with a very subtle soft gradient, single thin brown outline, no surrounding shine or ornamental frame. Portrait silhouette, width to height about 98:115 including tail. Empty center large enough for a separate icon. No icon or character.'},
      {'key':'ui-panel','prompt':style+'ONE blank wide horizontal rectangular popup panel, aspect 702:331, straight sides and small softly rounded corners. A restrained thin warm copper rim encloses a completely plain pale terracotta cream center, close to #E2C2AC. Uniform flat color in the central field for readable interface text. Keep the rim evenly thick, no title, buttons, handles, diamonds, wood texture, pattern, lettering or separate ornaments. Transparent outside the panel.'},
      {'key':'ui-close','prompt':style+'ONE compact clear red-brown X close icon made of two simple diagonals, slightly rounded squared ends, a restrained light copper edge. Equal arms and centered silhouette, no circle, square backing, button plate, text or ornament. Square transparent canvas, crisp readable at 43 pixels.'},
      {'key':'ui-recycle','prompt':style+'ONE equipment recycling service icon: three chunky fresh green recycling arrows forming a circular triangle around a single small warm golden coin. Friendly fantasy-game proportions, dark green fine edge, original smooth painted forms. Compact square silhouette, readable at 48 pixels. No lettering, number, separate button or bubble.'}
    ];save(ART/'creation/ui-prompts.json',{'route':'builtin-imagegen','jobs':jobs});print('four replacement service UI prompts saved')

def terrain():
    from PIL import ImageOps
    dst=OUT/'textures';dst.mkdir(exist_ok=True)
    def material(name,size):
        src=Image.open(ART/'creation'/(name+'-texture.png')).convert('RGB').resize((size,size),Image.Resampling.LANCZOS)
        # Mirrored periodic quilting contains generated material pixels only, no painted primitives.
        tile=Image.new('RGB',(size*2,size*2));tile.paste(src,(0,0));tile.paste(ImageOps.mirror(src),(size,0));tile.paste(ImageOps.flip(src),(0,size));tile.paste(ImageOps.flip(ImageOps.mirror(src)),(size,size))
        im=Image.new('RGB',(6144,6144))
        for y in range(0,6144,size*2):
            for x in range(0,6144,size*2):im.paste(tile,(x,y))
        return im
    mask=Image.open(ROOT.parent/'outputs/town-editor-reference-axis-20261113/road-mask.png').convert('L')
    floor=Image.composite(material('dirt',384),material('grass',768),mask).convert('RGBA')
    import importlib.util
    spec=importlib.util.spec_from_file_location('reference_axis',ROOT/'tools/town-editor-reference-axis.py');ref=importlib.util.module_from_spec(spec);spec.loader.exec_module(ref)
    pond_source=ROOT/'art-source/maps/town-editor-reference-axis-20261113/creation/pond.png'
    if not pond_source.exists():pond_source=ROOT/'art-source/maps/town-reference-interior-20261112/creation/pond.png'
    pond,_=ref.clean(Image.open(pond_source));pond=ref.resize(pond,w=470);px,py=ref.point(1092,711);left=round(px-pond.width/2);top=round(py-pond.height/2);floor.alpha_composite(pond,(left,top));floor.save(OUT/'ground.png',optimize=True)
    chunks=[]
    for y in range(0,6144,1024):
        for x in range(0,6144,1024):
            name=f'ground-{x//1024}-{y//1024}';p=dst/(name+'.png');floor.crop((x,y,x+1024,y+1024)).save(p,optimize=True);chunks.append({'texture':PREFIX+'/'+name,'x':x,'y':y,'width':1024,'height':1024,'sha256':sha(p)})
    save(OUT/'floor-chunks.json',chunks);save(ART/'terrain-receipt.json',{'route':'builtin-imagegen','grassSource':sha(ART/'creation/grass-texture.png'),'dirtSource':sha(ART/'creation/dirt-texture.png'),'roadMask':str(ROOT.parent/'outputs/town-editor-reference-axis-20261113/road-mask.png'),'roadMaskSha256':sha(ROOT.parent/'outputs/town-editor-reference-axis-20261113/road-mask.png'),'roadShapePreserved':True,'nativeGrassAndDirtPixelsRetained':False,'periodicMaterialProcessing':'uniform resize, mirrored 2x2 quilting','pondSource':str(pond_source),'pondSha256':sha(pond_source),'pondPlacement':[left,top,pond.width,pond.height]});print('new grass and earth material, unchanged straight-cross mask and generated pond')

def walls():
    from PIL import ImageOps
    old=read(ART/'before'/MAP);placements=[p for p in old['scene']['props'] if p.get('role')=='city-wall'];source=clean(Image.open(ART/'creation/greatwall-module.png'));a=np.array(source);mask=a[:,:,3]>128;xs=[];ys=[]
    for x in range(400,1150):
        yy=np.flatnonzero(mask[:,x])
        if len(yy):xs.append(x);ys.append(yy.max())
    slope,intercept=np.polyfit(xs,ys,1);target=565/924;k=target-slope
    warped=source.transform((source.width,source.height+math.ceil(k*source.width)),Image.Transform.AFFINE,(1,0,0,-k,1,0),Image.Resampling.BICUBIC);bbox=warped.getchannel('A').getbbox();warped=warped.crop(bbox)
    ax=182.;ay=slope*ax+intercept+k*ax;A=np.array([ax-bbox[0],ay-bbox[1]]);span=1064.;repeats=11;step=2700/repeats;sc=step/span;unit=warped.convert('RGBa').resize((round(warped.width*sc),round(warped.height*sc)),Image.Resampling.LANCZOS).convert('RGBA');anchor=A*sc
    tower=clean(Image.open(ART/'creation/greatwall-tower.png'));tower=tower.crop(tower.getchannel('A').getbbox());tower=tower.convert('RGBa').resize((82,round(tower.height*82/tower.width)),Image.Resampling.LANCZOS).convert('RGBA')
    top=np.array([3072.,1520.]);right=np.array([5772.,1520+2700*target]);bottom=np.array([3072.,1520+5400*target]);left=np.array([372.,right[1]])
    layers={'rear':Image.new('RGBA',(6144,6144)),'objects':Image.new('RGBA',(6144,6144))};records=[]
    for layer,start,end in [('rear',top,right),('rear',top,left),('objects',left,bottom),('objects',right,bottom)]:
        flip=end[0]<start[0];im=ImageOps.mirror(unit) if flip else unit;an=np.array([unit.width-anchor[0],anchor[1]]) if flip else anchor
        for i in range(repeats):
            p=start+(end-start)*(i/repeats);xy=np.rint(p-an).astype(int);layers[layer].alpha_composite(im,tuple(xy));records.append({'layer':layer,'index':i,'position':xy.tolist(),'flip':bool(flip)})
    for p,layer in [(top,'rear'),(left,'objects'),(right,'objects'),(bottom,'objects')]:layers[layer].alpha_composite(tower,(round(p[0]-tower.width/2),round(p[1]-tower.height)))
    receipts={};coverage={}
    for layer,im in layers.items():
        arr=np.array(im);owner=np.full((6144,6144),-1,dtype='int16');ps=[p for p in placements if p['layer']==layer]
        for i,p in enumerate(ps):
            aa=old['scene']['assets'][p['assetId']];x=round(p['x']);y=round(p['y']);region=owner[y:y+aa['height'],x:x+aa['width']];region[region<0]=i
        outside=(arr[:,:,3]>3)&(owner<0);coverage[layer]={'newPixels':int((arr[:,:,3]>3).sum()),'outsideOldPlacementCoverage':int(outside.sum())}
        # Keep all original placement rectangles; transparent padding is geometry, not old artwork.
        for i,p in enumerate(ps):
            aa=old['scene']['assets'][p['assetId']];x=round(p['x']);y=round(p['y']);w=aa['width'];h=aa['height'];sub=arr[y:y+h,x:x+w].copy();sub[owner[y:y+h,x:x+w]!=i]=0;dest=OUT/'textures'/(p['assetId']+'.png');Image.fromarray(sub).save(dest,optimize=True);receipts[p['assetId']]={'texture':PREFIX+'/'+p['assetId'],'width':w,'height':h,'sha256':sha(dest),'art_source':'host_image','components':['greatwall-module','greatwall-tower']}
        arr[owner<0]=0;Image.fromarray(arr).save(OUT/(layer+'-wall.png'),optimize=True)
    save(OUT/'wall-assets.json',receipts);save(ART/'wall-processing.json',{'wallModuleSourceSha256':sha(ART/'creation/greatwall-module.png'),'towerSourceSha256':sha(ART/'creation/greatwall-tower.png'),'measuredSlope':float(slope),'gridSlope':target,'verticalShear':float(k),'uniformScale':sc,'repeatCountPerSide':repeats,'towers':[p.tolist() for p in [top,right,bottom,left]],'towerOutputSize':list(tower.size),'oldPlacementRecordsPreserved':True,'coverage':coverage,'modules':records});print(json.dumps(coverage))

def preview():
    from PIL import ImageOps
    m=read(OUT/'map.json') if (OUT/'map.json').exists() else read(ART/'before'/MAP);floor=Image.open(OUT/'ground.png').convert('RGBA')
    for p in sorted(m['scene']['props'],key=lambda p:p['depth']):
        a=m['scene']['assets'][p['assetId']];new=OUT/'textures'/(p['assetId']+'.png');src=new if new.exists() else ROOT/'assets/resources'/(a['texture']+'.png')
        if a.get('animation'):
            an=a['animation'];im=Image.open(new).convert('RGBA');s=an['pixelScale'];w=round(im.width*s);h=round(im.height*s);x=p['x']+an['offset'][0]-an['anchor'][0]*s;y=p['y']-an['offset'][1]-an['anchor'][1]*s
            if p.get('flipX'):x=p['x']-an['offset'][0]-(im.width-an['anchor'][0])*s
        else:
            im=Image.open(src).convert('RGBA');w=round(p.get('width',a['width']*p['scale']));h=round(p.get('height',a['height']*p['scale']));x=p['x']-w*p['pivot'][0];y=p['y']-h*p['pivot'][1]
        im=im.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
        if p.get('flipX'):im=ImageOps.mirror(im)
        floor.alpha_composite(im,(round(x),round(y)))
    floor.save(OUT/'town-overview-6144.png',optimize=True);area=floor.crop((180,1160,5964,5000));area.resize((1928,1280),Image.Resampling.LANCZOS).save(REPORT/'town-overview.png');print('rendered town overview')

def package_frames():
    from PIL import ImageFilter
    masters=read(ART/'masters.json');jobs=read(ART/'creation/pose-prompts.json')['jobs'];assets={};receipts={};qa=[]
    eyes={'smith':(310,450,490,560),'weapons':(430,440,650,580),'membership':(540,730,800,855),'recycle':(540,550,815,700),'bloodstone':(500,510,760,680),'tailor':(500,535,790,715),'jeweller':(500,535,790,715)}
    for key,m in masters.items():
        master=clean(Image.open(m['reference']));frames=[master];names=['master'];records=[];dest=ART/'frames'/key;dest.mkdir(parents=True,exist_ok=True)
        for j in [j for j in jobs if j['npc']==key]:
            src=ART/'creation'/('smith-recover-alpha.png' if j['key']=='smith-recover' else j['key']+'.png');pose=clean(Image.open(src));assert pose.size==master.size,(key,j['phase'],pose.size,master.size)
            mask=Image.new('L',master.size);draw=ImageDraw.Draw(mask)
            if j['phase']=='blink':draw.rectangle(eyes[key],fill=255);mask=mask.filter(ImageFilter.GaussianBlur(8))
            elif key=='smith':draw.rectangle((0,0,1023,930),fill=255);mask=mask.filter(ImageFilter.GaussianBlur(8))
            elif key=='weapons':draw.rectangle((0,0,1023,825),fill=255);mask=mask.filter(ImageFilter.GaussianBlur(8))
            else:draw.rectangle((0,850,1023,1130),fill=255);mask=mask.filter(ImageFilter.GaussianBlur(16))
            # Generated motion pixels only; accepted master keeps ground contact and work props stationary.
            registered=Image.composite(pose.convert('RGBa'),master.convert('RGBa'),mask).convert('RGBA');fixed=np.array(mask)==0;ra=np.array(registered);ra[fixed]=np.array(master)[fixed];registered=Image.fromarray(ra);frames.append(registered);names.append(j['phase']);records.append({'phase':j['phase'],'sourceSha256':sha(src),'sourceSize':list(pose.size),'translation':[0,0],'scale':1,'stationaryMasterComposite':True})
        cells=[]
        for name,im in zip(names,frames):
            cell=im.convert('RGBa').resize((256,384),Image.Resampling.LANCZOS).convert('RGBA');a=np.array(cell);a[a[:,:,3]<=3]=0;cell=Image.fromarray(a);cell.save(dest/(name+'.png'),optimize=True);cells.append(cell)
        index={name:i for i,name in enumerate(names)}
        timeline=[('master',1050),('raise',180),('strike',110),('recover',200),('master',550),('blink',110)] if key=='smith' else [('master',800),('inspect',450),('show',500),('master',450),('blink',110),('master',500)] if key=='weapons' else [('master',850),('breathe',480),('master',450),('blink',110),('master',900)]
        assert len(timeline)<=6,'NPC timeline exceeds six frames'
        atlas=Image.new('RGBA',(512,math.ceil(len(cells)/2)*384))
        for i,cell in enumerate(cells):atlas.alpha_composite(cell,(i%2*256,i//2*384))
        aid=NPC_KEYS[key];poster=OUT/'textures'/(aid+'.png');atlas_path=OUT/'textures'/(aid+'-frames.png');cells[0].save(poster,optimize=True);atlas.save(atlas_path,optimize=True)
        animation={'texture':PREFIX+'/'+aid+'-frames','frameWidth':256,'frameHeight':384,'anchor':[128,332.5],'pixelScale':m['scenePixelsPerCanonicalPixel']*4,'offset':m['parentFootOffsetSource'],'frames':[{'x':index[name]%2*256,'y':index[name]//2*384,'durationMs':ms} for name,ms in timeline]}
        assets[aid]={'texture':PREFIX+'/'+aid,'width':256,'height':384,'sha256':sha(poster),'animation':animation};receipts[aid]={'route':'builtin-imagegen','master':m,'poses':records,'uniquePoseCount':len(cells),'durationMs':sum(ms for _,ms in timeline),'atlasSha256':sha(atlas_path),'registration':'one common 1024x1536 canvas, no pose recrop/rescale/rotation; stationary master compositing, common quarter-size premultiplied resize','timeline':timeline}
        ba=np.array(cells[0]);assert all(np.array_equal(np.array(c)[300:],ba[300:]) for c in cells),'foot pixels changed'
        boxes=[c.getchannel('A').getbbox() for c in cells];qa.append({'npc':key,'uniquePoses':len(cells),'frameSize':[256,384],'fixedAnchor':[128,332.5],'bottom84RowsIdentical':True,'clearEdges':all(b[0]>2 and b[1]>2 and b[2]<254 and b[3]<382 for b in boxes),'boxes':boxes});assert qa[-1]['clearEdges']
        preview=[]
        for name,ms in timeline:
            bg=Image.new('RGBA',(256,384),'#809840');bg.alpha_composite(cells[index[name]]);preview.append(bg.convert('RGB'))
        preview[0].save(REPORT/(key+'-loop.gif'),save_all=True,append_images=preview[1:],duration=[ms for _,ms in timeline],loop=0,optimize=False)
    save(OUT/'npc-assets.json',assets);save(ART/'animation-receipts.json',receipts);save(REPORT/'frame-pack-qa.json',{'status':'pass','npcs':qa});print('seven fixed-foot PNG atlases packaged',sum(x['uniquePoses'] for x in qa),'unique poses')

def package_ui():
    receipts={};sizes={'bubble':(98,115),'panel':(702,331),'close':(43,43),'recycle':(74,74)}
    for key,size in sizes.items():
        src=ART/'creation'/('ui-panel-opaque.png' if key=='panel' else 'ui-'+key+'.png');im=clean(Image.open(src));im=im.crop(im.getchannel('A').getbbox());im=im.convert('RGBa').resize((size[0]-4,size[1]-4),Image.Resampling.LANCZOS).convert('RGBA');canvas=Image.new('RGBA',size);canvas.alpha_composite(im,(2,2));dst=OUT/'textures'/('ui-'+key+'.png');canvas.save(dst,optimize=True);receipts[key]={'source':str(src),'sourceSha256':sha(src),'runtime':PREFIX+'/ui-'+key,'size':size,'sha256':sha(dst),'processing':'alpha cleanup, tight crop, 2px guard, premultiplied resize'}
        if key in ['bubble','panel']:
            aa=np.array(canvas);cx=size[0]//2;cy=size[1]//2;assert aa[cy,cx,3]>=240,(key,aa[cy,cx].tolist())
    save(ART/'ui-receipts.json',receipts);print('four new original town UI cutouts')

OWN=[MAP,NPC]+['assets/scripts/'+n for n in ['SharedMapScene.ts','DemoGame.ts','TownInteractionUi.ts','MapSpriteAnimation.ts']]
def inventory():
    files=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),files))

def assemble():
    old=read(ART/'before'/MAP);m=deepcopy(old);m.update(revision=REV,originalArtRevision=REV,npcAnimationRevision=REV);m['scene']['assets'].update(read(OUT/'wall-assets.json'));m['scene']['assets'].update(read(OUT/'npc-assets.json'));m['scene']['floorChunks']=read(OUT/'floor-chunks.json');m['scene']['sourceMapId']=REV;m['scene']['terrainSourceRevision']=REV
    receipts={'walls':read(ART/'wall-processing.json'),'terrain':read(ART/'terrain-receipt.json'),'npcs':read(ART/'animation-receipts.json'),'ui':read(ART/'ui-receipts.json')};m['scene']['registrySha256']=hashlib.sha256(json.dumps(receipts,sort_keys=True).encode()).hexdigest();save(ART/'processing-receipts.json',receipts)
    for p in m['scene']['props']:
        if p['assetId'] in NPC_KEYS.values():assert 'width' in p and 'height' in p
    assert old['scene']['props']==m['scene']['props'];assert old['collisionGrid']==m['collisionGrid'];assert old['heroSpawn']==m['heroSpawn'];assert old['approvedLayout']==m['approvedLayout']
    save(OUT/'map.json',m);catalog=read(ART/'before'/NPC);catalog.update(revision=REV,originalArtRevision=REV);save(OUT/'npcs.json',catalog)
    shutil.copyfile(ROOT.parent/'outputs/town-editor-layout-installed-20261113/resolved-editor-scene.json',OUT/'resolved-editor-scene.json')
    save(REPORT/'candidate-geometry.json',{'status':'pass','approvedLayoutAndAllPropsUnchanged':True,'wallPlacementRecords':20,'collisionGridByteEquivalent':True,'heroSpawnUnchanged':True,'serviceEntries':7,'lamps':0,'twoFencedShopParcels':0,'animatedAssetIds':list(NPC_KEYS.values())});print('candidate map: exact layout/collision, original artwork and seven animations')

def install():
    assert not (ART/'registration.json').exists(),'Already installed; verify instead'
    assert read(REPORT/'navigation.json')['status']=='pass'
    for n in [MAP,NPC,ACTIVE]:assert sha(ROOT/n)==sha(ART/'before'/n),'Concurrent town changed '+n
    import importlib.util
    spec=importlib.util.spec_from_file_location('asset_meta',ROOT/'tools/town-natural-approved.py');meta=importlib.util.module_from_spec(spec);spec.loader.exec_module(meta);meta.REV=REV
    folder=ROOT/'assets/resources'/PREFIX;assert not folder.exists();folder.mkdir();meta.meta(folder)
    for p in (OUT/'textures').glob('*.png'):shutil.copyfile(p,folder/p.name);meta.meta(folder/p.name)
    newts=ROOT/'assets/scripts/MapSpriteAnimation.ts';mp=Path(str(newts)+'.meta');assert not mp.exists();save(mp,{'ver':'4.0.24','importer':'typescript','imported':True,'uuid':str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+REV+'/MapSpriteAnimation.ts')),'files':[],'subMetas':{},'userData':{}})
    save(ROOT/MAP,read(OUT/'map.json'));save(ROOT/NPC,read(OUT/'npcs.json'))
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-original-animation.py',interactionsRevision=REV,interactionsSource=f'art-source/maps/{REV}/registration.json');save(ROOT/ACTIVE,active)
    ui=read(ROOT/'art-source/ui/town-interactions-active.json');ui['originalArtAnimatedNpcSource']=f'art-source/maps/{REV}/registration.json';save(ROOT/'art-source/ui/town-interactions-active.json',ui)
    before=read(ART/'before-assets.json');now=inventory();changed=sorted(p for p in before if p in now and before[p]!=now[p]);added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now));assert not removed
    foreign={p:{'before':before[p],'observed':now[p]} for p in changed if p not in OWN};save(ART/'concurrent-observed.json',foreign)
    runtime={p:now[p] for p in set(OWN+added) if not p.endswith('.meta') and (p in OWN or p.startswith('assets/resources/'+PREFIX+'/'))}
    for n in runtime:
        dst=ART/'runtime'/n;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/n,dst)
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for n,h in runtime.items():
        row={'path':n,'sha256':h,'source':str(ART/'runtime'/n),'sourceSha256':h,'artSource':REV}
        if n in rows:row['previousSource']=rows[n]
        rows[n]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'runtime':runtime,'runtimeMapSha256':sha(ROOT/MAP),'editorRevision':'town-building-axis-fix-20261113','sourceJsonSha256':read(ROOT/MAP)['approvedLayout']['sha256'],'ownChanged':OWN,'addedRuntimeFiles':added,'foreignObserved':list(foreign),'newImageGenerationCalls':len(read(ART/'creation/host-outputs.json')),'route':'builtin-imagegen only','scope':'Replace remaining native town art; Great Wall-style perimeter and seven PNG-frame NPC loops. Approved layout, collision, services and economy unchanged.'});verify()

def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-npc-six-frame-cap.py'),'verify'],check=True);return
    reg=read(ART/'registration.json');old=read(ART/'before'/MAP);m=read(ROOT/MAP);assert m==read(OUT/'map.json');assert read(ROOT/NPC)==read(OUT/'npcs.json');assert m['revision']==REV
    for n,h in reg['runtime'].items():assert sha(ROOT/n)==h,n
    for k in ['heroSpawn','collisionGrid','approvedLayout','landscape']:assert m[k]==old[k],k
    assert m['scene']['props']==old['scene']['props'];assert m['scene']['displayScale']==old['scene']['displayScale']
    for aid,a in old['scene']['assets'].items():
        if aid not in NPC_KEYS.values() and not aid.startswith(('rear-wall','front-wall')):assert a==m['scene']['assets'][aid];assert sha(ROOT/'assets/resources'/(a['texture']+'.png'))==a['sha256']
    for aid,a in m['scene']['assets'].items():
        assert sha(ROOT/'assets/resources'/(a['texture']+'.png'))==a['sha256']
        if aid.startswith(('rear-wall','front-wall')):assert a['texture'].startswith(PREFIX+'/')
    for p in m['scene']['floorChunks']:assert p['texture'].startswith(PREFIX+'/') and sha(ROOT/'assets/resources'/(p['texture']+'.png'))==p['sha256']
    assert len([a for a in m['scene']['assets'].values() if 'animation' in a])==7
    before_npc=read(ART/'before'/NPC);new_npc=read(ROOT/NPC)
    for k in before_npc:
        if k!='revision':assert new_npc[k]==before_npc[k],k
    save(REPORT/'installed-verification.json',{'status':'pass','runtimeFileHashes':len(reg['runtime']),'unchangedLayoutAndProps':len(m['scene']['props']),'nativeScenePathsRemoved':True,'nativeTownEntryPathsRemapped':['bubble','panel','close','recycle'],'preservedApprovedGeneratedArt':17,'animatedServiceNpcs':7,'collisionAndSpawnExactlyPreserved':True,'npcServiceCatalogUnchanged':True});print('installed runtime hashes, approved layout, collision and seven services passed')

def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-npc-six-frame-cap.py'),'compiled'],check=True);return
    verify();m=read(ROOT/MAP);build=ROOT/'build/web-desktop';textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if 'animation' in a}|{PREFIX+'/ui-'+k for k in ['bubble','panel','close','recycle']}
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
    names=['SharedMapScene.ts','MapSpriteAnimation.ts','DemoGame.ts','TownInteractionUi.ts','MengzhongNpcDialogue.ts','PopupManager.ts','BottomNavigation.ts','ReferencePopup.ts']
    for n in names:assert sources[n]==(ROOT/'assets/scripts'/n).read_text(encoding='utf-8-sig').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','nativePngs':len(textures),'jsonAssets':2,'completeSourceMaps':names});print('compiled',len(textures),'PNG, both JSON, eight complete TS sources passed')

def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/'build-final';assert not dest.exists(),'Preserve stable snapshot'
    def tree():return {p.relative_to(source).as_posix():sha(p) for p in source.rglob('*') if p.is_file()}
    before=tree();assert 'index.html' in before;shutil.copytree(source,dest);assert tree()==before,'Concurrent build changed during copy';assert all(sha(dest/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'sha256':hashlib.sha256(json.dumps(before,sort_keys=True).encode()).hexdigest(),'snapshot':str(dest),'port':9523});print('complete stable snapshot copied and byte-verified',len(before),'files')

def observe_shared():
    import difflib
    rel='assets/scripts/DemoGame.ts';p=ART/'runtime'/rel;old=p.read_text(encoding='utf-8-sig');current=(ROOT/rel).read_text(encoding='utf-8-sig');expected=old.replace("const forward=(u.kind==='orc'", "const forward=(u.kind==='deer'||u.kind==='orc'",1);assert current==expected,'Review unexpected shared script change before accepting it'
    qa=REPORT/'qa-history/initial-build';qa.mkdir(parents=True,exist_ok=True)
    for n in ['compiled.json','stable-build.json','browser-verification.json','motion-browser.json','existing-save-verification.json','navigation-run.log']:
        if (REPORT/n).exists():shutil.copyfile(REPORT/n,qa/n)
    before=ART/'foreign-shared-script-before.ts';assert not before.exists();shutil.copyfile(p,before);shutil.copyfile(ROOT/rel,p)
    save(ART/'foreign-shared-script.json',{'path':rel,'previousRuntimeSha256':sha(before),'currentRuntimeSha256':sha(p),'scope':'Concurrent deer orientation flag only; preserved, not authored by this town task','diff':''.join(difflib.unified_diff(old.splitlines(True),current.splitlines(True))),'townAnimationHooksUnchanged':True})
    reg=read(ART/'registration.json');reg['runtime'][rel]=sha(p);reg['foreignSharedScript']='foreign-shared-script.json';save(ART/'registration.json',reg)
    manifest=read(ROOT/'resource-manifest.json')
    for row in manifest['resources']:
        if row['path']==rel:row.update(sha256=sha(p),source=str(p),sourceSha256=sha(p),concurrentSource=str(ART/'foreign-shared-script.json'))
    save(ROOT/'resource-manifest.json',manifest)
    src=(OUT/'build-final').resolve();dst=(OUT/'build-initial').resolve();assert src.is_relative_to(OUT.resolve()) and dst.is_relative_to(OUT.resolve()) and not dst.exists();src.rename(dst);print('preserved reviewed deer hunk, archived initial QA/build; town code unchanged')

def http_verify():
    from urllib.request import urlopen
    m=read(ROOT/MAP);build=OUT/'build-final';textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if 'animation' in a}|{PREFIX+'/ui-'+k for k in ['bubble','panel','close','recycle']};rows=[]
    for texture in sorted(textures):
        p=ROOT/'assets/resources'/(texture+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(files)==1,texture;rel=files[0].relative_to(build).as_posix()
        for port in [9523,9400]:
            raw=urlopen(f'http://127.0.0.1:{port}/'+rel,timeout=15).read();assert hashlib.sha256(raw).hexdigest()==sha(p),(port,texture)
        rows.append({'texture':texture,'sha256':sha(p),'httpPath':rel})
    save(REPORT/'http-assets.json',{'status':'pass','count':len(rows),'bases':['http://127.0.0.1:9523/','http://127.0.0.1:9400/'],'assets':rows});print('PASS',len(rows),'PNG payloads on final independent build and current game 9400')

def finalize():
    verify();compiled()
    for name in ['candidate-geometry.json','installed-verification.json','frame-pack-qa.json','navigation.json','browser-verification.json','motion-browser.json','existing-save-verification.json','live-verification.json','http-assets.json']:assert read(REPORT/name)['status']=='pass',name
    assert len(read(REPORT/'navigation-regression/results.json'))==4
    old=read(ART/'before-assets.json');now=inventory();changed={p:{'before':old[p],'after':now[p]} for p in old if p in now and old[p]!=now[p]};added=sorted(set(now)-set(old));removed=sorted(set(old)-set(now));assert not removed;foreign={p:v for p,v in changed.items() if p not in OWN}
    for p in (ART/'before/assets').rglob('*'):
        if p.is_file():assert sha(p)==old[p.relative_to(ART/'before').as_posix()],'Before backup changed '+str(p)
    assert read(ROOT/ACTIVE)['previousSource']==read(ART/'before'/ACTIVE)
    for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
    save(ART/'final-assets-delta.json',{'ownExistingChanged':{p:v for p,v in changed.items() if p in OWN},'ownAdded':[p for p in added if p.startswith('assets/resources/'+PREFIX) or 'MapSpriteAnimation.ts' in p],'foreignChanged':foreign,'foreignAdded':[p for p in added if not(p.startswith('assets/resources/'+PREFIX) or 'MapSpriteAnimation.ts' in p)],'removed':removed,'unchangedExistingAssets':sum(old[p]==now[p] for p in old if p in now),'scope':'Foreign files observed and preserved, not restored or certified by this town task'})
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'built-in imagegen only','generationCalls':len(read(ART/'creation/host-outputs.json')),'prompts':['creation/master-prompts.json','creation/terrain-prompts.json','creation/pose-prompts.json','creation/ui-prompts.json','creation/ui-panel-fix-prompt.txt','creation/smith-recover-alpha-prompt.txt'],'originals':'creation/host-outputs.json and corresponding original PNGs, byte-identical','acceptedExistingGeneratedArt':'origin-audit.json and previous source chain','processing':'processing-receipts.json','immutableBefore':'before/ plus before-assets.json','runtime':'registration.json and runtime/','scope':'Current town scene/NPC entry art only; player and unrelated maps/pages unchanged','latestWallOverride':'Great Wall art replaces old preserve-wall-PNG condition. Existing twenty placement records, wall line and collision remain identical. Native outside grass is also remade, so outside pixel identity is superseded.','animation':'Seven PNG pose loops, 24 unique poses; actual generated key poses with fixed master feet/work-prop compositing; no video/CLI/API generation','approvedUserLayout':'User 04-55-34 JSON remains identical; two fenced shops still have no separate parcels','formalBrowserOrSaveOperated':False})
    save(REPORT/'qa-history.json',{'resolved':['First panel generation had a transparent center; separately regenerated opaque master accepted','Smith recovery first take had a white background; retained unused, built-in alpha edit accepted','Initial strict foot-byte check exposed premultiplied round-trip rounding; restore unedited master bytes outside motion matte; bottom84 rows now identical across every pose','Explored wall module scales; final 11 segments per side preserves original PNG rectangles; two faint edge pixels outside coverage removed, recorded in wall receipt','Initial compiled/snapshot checks ran before Creator had emitted complete build despite shell session return; no incomplete snapshot kept. Retried only after Finished log, complete 91 PNG/JSON/TS checks and stable snapshot hash','Initial navigation source check detected concurrent deer orientation hunk in shared DemoGame; reviewed and preserved, initial build+QA archived, final build and four-size navigation/current9400 verified'],'notClaimed':'Initial 72 GPU pose screenshots were not repeated on the final deer-only merge; town map/art/animation renderer/hooks were identical, final compile+navigation+live-game+HTTP checks passed.','creatorNotices':'Build stderr includes existing configuration notices plus login/pipe messages; complete artifacts passed checks. Logs retained, not described as warning-free.','noUserBrowserOrSaveOperations':True,'physicalMobileTested':False})
    for name in ['town-original-animation.py','town-original-animation-test.cjs','town-original-motion.cjs','town-original-nav.cjs','town-original-browser.cjs','town-original-save-test.cjs','town-original-navigation.cjs','town-original-live.cjs']:
        dest=ART/'tools'/name;dest.parent.mkdir(exist_ok=True);shutil.copyfile(ROOT/'tools'/name,dest)
    for p in (ART/'before-tools').glob('*.py'):shutil.copyfile(ROOT/'tools'/p.name,ART/'tools'/p.name)
    shutil.copyfile(ROOT/'build.log',ART/'creator-final.log');shutil.copyfile(ROOT/'build-stderr.log',ART/'creator-final-stderr.log');print('final sources, immutable before, deltas, generation receipts and QA history verified')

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

"""Add authored groups of existing town greenery; preserve the approved layout."""
from pathlib import Path
from copy import deepcopy
import concurrent.futures, hashlib, json, os, shutil, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
REV = 'town-greenery-decoration-20261115'
A = ROOT/'art-source/maps'/REV
O = ROOT.parent/'outputs'/REV
Q = ROOT/'reports'/REV
MAP = 'assets/resources/data/maps/mengzhong.json'
ACTIVE = 'art-source/maps/mengzhong-active.json'
read = lambda p: json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()

def write(p, d):
    p = Path(p); p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2)+'\n', encoding='utf8')

def inventory():
    ps = [p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(lambda p: (p.relative_to(ROOT).as_posix(), sha(p)), ps))

def prepare():
    assert not A.exists(), 'Do not overwrite immutable before'
    for p in [A/'before', O, Q]: p.mkdir(parents=True, exist_ok=True)
    assert read(ROOT/MAP)['revision'] == 'town-noticeboard-balanced-large-20261113'
    write(A/'before-assets.json', inventory())
    for rel in [MAP, ACTIVE, 'resource-manifest.json', 'assets/resources/data/mengzhong-npcs.json',
                'tools/town-board-balanced.py', 'tools/town-original-animation-test.cjs']:
        p=A/'before'/rel; p.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(ROOT/rel, p)
    write(A/'plan.json', {
        'request':'城镇地图在现有的基础上加点装饰，现在显得太空旷',
        'mode':'native scene / authored area', 'world':[96,96], 'source':[6144,6144],
        'sourcePixelsPerWorldUnit':64, 'origin':[3072,3072], 'displayScale':10/13,
        'actorRadius':.54, 'viewports':[[1280,900],[390,844],[320,568]],
        'art_source':'existing', 'route':'existing approved town PNGs, no generation or pixel changes',
        'design':'Irregular tree groups in four lawns, matching small stones and three-colour flower pockets; flowers also beside the two shop courtyards and both pond banks.',
        'preserve':'All original 94 placements, 17 user layout entities, houses/NPCs/portal/noticeboard, ground/roads/two ponds, wall, actors/camera, seven services and six-frame cap; no lamps, furniture or idle NPCs.',
        'collision':'Only trunk/stone foot circles add blocked native cells; flowers remain walkable. Preserve every pre-existing blocked cell. Prove actual Battle radius connectivity and all service/bank routes.'})
    print('Immutable before and town greenery plan saved')

def assemble():
    m=read(A/'before'/MAP); s=m['scene']; old=deepcopy(m)
    templates={k:next(p for p in s['props'] if p['assetId']==k and p['role'] in ['tree','boulder','flowers'])
               for k in ['tree-pine','tree-round','tree-tall','rocks','flowers-white','flowers-yellow','flowers-pink']}
    # Ground coordinate basis from the approved town editor. Placement centres stay on its half-cell lattice.
    origin=np.array([3072.,3170.974025974026]); u=np.array([114.75,70.16639610389612]); v=np.array([-114.75,70.16639610389612])
    additions=[]; circles=[]; groups=[]
    def add(key, c, r, factor, group, solid=False):
        p=deepcopy(templates[key]); p.pop('fixedEditorAssetId',None)
        p.update(decorationId=f'decor-{len(additions):03d}', decorationGroup=group,
                 x=float((origin+u*c+v*r)[0]), y=float((origin+u*c+v*r)[1]), scale=p['scale']*factor)
        a=s['assets'][key]; p['width']=a['width']*p['scale']; p['height']=a['height']*p['scale']
        # Match the accepted native contact anchor, not the centre of the canopy.
        source=templates[key]
        if solid:
            prior=next(b for b in old['landscape']['blockers'] if b['kind']=='circle' and abs(b['center'][1]-source['depth'])<.01)
            centre=np.array([p['x'],p['y']])+(np.array(prior['center'])-np.array([source['x'],source['y']]))*factor
            radius=prior['radius']*factor
            p['depth']=float(centre[1])
            circles.append({'id':p['decorationId'],'kind':'circle','center':centre.tolist(),'radius':radius})
        else:
            p['layer']='objects'; p['depth']=p['y']+p['height']*.23
        additions.append(p); return p

    tree_groups=[
        ('north-grove','tree-round',-9.5,-8.5,1.00),
        ('north-grove','tree-tall',-7.5,-8.5,.94),
        ('north-grove','tree-round',-8.5,-6.5,1.02),
        ('north-east','tree-round',-4.5,-9.5,.96),
        ('north-west','tree-tall',-9.5,-3.5,.96),
        ('smith-side','tree-round',-7.5,-4.5,.94),
        ('west-grove','tree-tall',-9.5,4.5,1.00),
        ('west-grove','tree-round',-7.5,3.5,.96),
        ('west-wall','tree-round',-10.5,7.5,1.00),
        ('west-grove','tree-round',-7.5,7.5,.94),
        ('west-corner','tree-tall',-9.5,9.5,1.00),
        ('jeweller-side','tree-round',-9.5,6.5,.96),
        ('east-grove','tree-tall',3.5,-9.5,.98),
        ('east-grove','tree-round',5.5,-8.5,1.00),
        ('east-wall','tree-round',7.5,-9.5,.96),
        ('east-wall','tree-tall',9.5,-8.5,.98),
        ('east-pond','tree-round',8.5,-5.5,.94),
        ('membership-side','tree-round',4.5,-6.5,.96),
        ('south-garden','tree-round',4.5,8.5,1.00),
        ('south-garden','tree-round',5.5,7.5,.92),
        ('south-east','tree-round',7.5,3.5,1.00),
        ('south-east','tree-round',8.5,2.5,.92),
    ]
    for group,key,c,r,f in tree_groups:
        add(key,c,r,f,group,True)
    # Small complementary groups, with open gaps instead of a continuous hedge.
    flower_keys=['flowers-white','flowers-yellow','flowers-pink']
    pockets=[
        (-9,-7.3),(-7,-7),(-9,-3),(-6.3,-4.1),(-4,-9),
        (-9,4),(-8,5),(-7,3),(-10,7),(-7,7),(-6,9),(-9,9),
        (3,-9),(5,-8),(7,-9),(9,-8),(8,-5),(4,-6),
        (4,8),(6,7),(7,3),(8,2),
        (-4.3,1.7),(-6.3,3.8),(-4.3,6.7),(-6.3,8.7),
        (2.4,-4.7),(5,-4.6),(-2.7,-7.7),
        (7.1,-3),(8.2,-3.1),(8.8,-1.7),
        (7.3,8.2),(8.7,6.8),(9.8,7.0),
        (2.8,4.2),(3.5,5.1),
    ]
    for i,(c,r) in enumerate(pockets):
        group=f'flower-pocket-{i:02d}'
        for j,(dc,dr) in enumerate([(-.24,.18),(.24,.05),(.08,-.28)]):
            # Small, deliberately grouped flowers; keep the established art scale.
            add(flower_keys[(i+j//2)%3],c+dc,r+dr,[1.08,1.25,1.0][j],group)
        if i<22 and i%2==0 and i not in [4,10]:
            add('rocks',c-.45,r+.50,1.25 if i%4==0 else 1.05,group,True)
    for i,(c,r) in enumerate([(-8,-5.5),(-9,8),(6,-7),(9,-5),(6,8),(7,5)]):
        add('rocks',c,r,1.18,f'rock-detail-{i:02d}',True)
    # Native half-world cells conservatively cover the real base only, not the canopy or flowers.
    g=m['collisionGrid']; was=np.array([[x=='1' for x in row] for row in g['passable']]); walk=was.copy()
    yy,xx=np.meshgrid((np.arange(g['rows'])+.5)*32,(np.arange(g['columns'])+.5)*32,indexing='ij')
    for b in circles:
        cx,cy=b['center']; hit=(xx-cx)**2+(yy-cy)**2<=(b['radius']+12)**2
        assert np.any(hit),b['id']; walk &= ~hit
    g['passable']=[''.join('1' if x else '0' for x in row) for row in walk]
    s['props'].extend(additions); m['landscape']['blockers'].extend(circles)
    m['landscape']['treeCount']=sum(p['role']=='tree' for p in s['props'])
    m['revision']=REV; m['decorationRevision']=REV
    s['registrySha256']=hashlib.sha256(json.dumps({'previous':s['registrySha256'],'additions':additions},sort_keys=True).encode()).hexdigest()
    write(O/'map.json',m)
    write(A/'placement-receipt.json',{'art_source':'existing','route':'approved current town art','newGenerationCalls':0,
        'addedProps':additions,'newBaseCircles':circles,'newBlockedCells':np.argwhere(was!=walk).tolist(),
        'counts':{k:sum(p['role']==k for p in additions) for k in ['tree','boulder','flowers']},
        'previousProps':len(old['scene']['props']),'preservedOriginalPropsExactly':s['props'][:len(old['scene']['props'])]==old['scene']['props'],
        'allPreviousBlockedCellsPreserved':bool(np.all(~walk[~was]))})
    print('Candidate additions',len(additions),'bases',len(circles),'blocked cells',int((was!=walk).sum()))

def render(m):
    s=m['scene']; im=Image.new('RGBA',(6144,6144)); cache={}
    for c in s['floorChunks']:
        im.alpha_composite(Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA'),(c['x'],c['y']))
    props=sorted(s['props'],key=lambda p:(p['layer']!='rear',p['depth']))
    for p in props:
        a=s['assets'][p['assetId']]; path=ROOT/'assets/resources'/(a['texture']+'.png')
        if str(path) not in cache:cache[str(path)]=Image.open(path).convert('RGBA')
        art=cache[str(path)]; w=round(p.get('width',a['width']*p['scale'])); h=round(p.get('height',a['height']*p['scale']))
        art=art.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
        if p.get('flipX'):art=art.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        im.alpha_composite(art,(round(p['x']-w*p['pivot'][0]),round(p['y']-h*p['pivot'][1])))
    return im

def preview():
    m=read(O/'map.json'); after=render(m); before=render(read(A/'before'/MAP))
    after.save(O/'town-after-6144.png',optimize=True)
    after.convert('RGB').resize((1536,1536),Image.Resampling.LANCZOS).save(O/'scene-preview-image.png')
    box=(180,1160,5964,5000)
    for im,name in [(before,'town-before.png'),(after,'map-overview.png')]:
        im.convert('RGB').crop(box).resize((1735,1152),Image.Resampling.LANCZOS).save(Q/name)
    cmp=Image.new('RGB',(2000,700),'#e7dfc5'); f=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
    for i,(im,label) in enumerate([(before,'调整前'),(after,'调整后 · 四角绿化与成组花石')]):
        im=im.convert('RGB').crop(box);im.thumbnail((1000,660));cmp.paste(im,(i*1000,40));ImageDraw.Draw(cmp).text((i*1000+20,8),label,font=f,fill='#50452d')
    cmp.save(Q/'before-after.jpg',quality=94)
    d=after.copy(); draw=ImageDraw.Draw(d)
    for p in read(A/'placement-receipt.json')['addedProps']:
        if p['role']=='tree':draw.ellipse((p['x']-12,p['y']-12,p['x']+12,p['y']+12),fill='red')
    d.resize((1536,1536)).save(Q/'placement-debug.png')
    print('Rendered independent original-pixel before/after overview')

def install():
    assert not (A/'registration.json').exists()
    assert read(Q/'navigation.json')['status']=='pass'
    for rel in [MAP,ACTIVE]:assert sha(ROOT/rel)==sha(A/'before'/rel),'Concurrent target change '+rel
    shutil.copy2(O/'map.json',ROOT/MAP); p=A/'runtime'/MAP;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/MAP,p)
    prev=read(ROOT/ACTIVE); active=deepcopy(prev)
    active.update(revision=REV,sourceRevision=REV,source=f'art-source/maps/{REV}/registration.json',previousSource=prev,tool='tools/town-decoration.py')
    write(ROOT/ACTIVE,active)
    manifest=read(ROOT/'resource-manifest.json'); row=next(r for r in manifest['resources'] if r['path']==MAP); prior=deepcopy(row)
    row.clear();row.update(path=MAP,sha256=sha(ROOT/MAP),source=str(p),sourceSha256=sha(p),artSource=REV,previousSource=prior)
    write(ROOT/'resource-manifest.json',manifest)
    write(A/'registration.json',{'revision':REV,'previousSource':prev,'runtime':{MAP:sha(ROOT/MAP)},'art_source':'existing',
        'newGenerationCalls':0,'scope':'Append independent groups of existing greenery and small rocks, add matching base collision; preserve all original scene records, all PNGs and runtime code.'})
    verify()

def verify():
    m=read(ROOT/MAP); old=read(A/'before'/MAP); receipt=read(A/'placement-receipt.json')
    assert m==read(O/'map.json'); assert sha(ROOT/MAP)==read(A/'registration.json')['runtime'][MAP]
    n=len(old['scene']['props']); assert m['scene']['props'][:n]==old['scene']['props']
    assert m['scene']['props'][n:]==receipt['addedProps']; e=deepcopy(m)
    e['scene']['props']=old['scene']['props']; e['scene']['registrySha256']=old['scene']['registrySha256']
    e['landscape']=old['landscape'];e['collisionGrid']=old['collisionGrid'];e['revision']=old['revision'];e.pop('decorationRevision')
    assert e==old,'Change outside town decoration scope'
    before=read(A/'before-assets.json'); now=inventory(); own={MAP}
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    assert all(now.get(p)==h for p,h in before.items() if p.endswith('.png')),'Existing PNG changed'
    assert not set(before)-set(now),'Runtime asset removed'
    for p in ['assets/resources/data/mengzhong-npcs.json']: assert now[p]==before[p]
    assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if a.get('animation'))
    write(Q/'verification.json',{'status':'pass','counts':receipt['counts'],'ownRuntimeChanged':[MAP],
        'ownRuntimeAdded':0,'ownRuntimeRemoved':0,'original94PropsExact':True,'approved17EntitiesExact':True,
        'unchangedPNG':sum(p.endswith('.png') for p in before),'sourcePixelChanges':0,'newGenerationCalls':0,
        'concurrentChanges':{p:v for p,v in changed.items() if p not in own},'concurrentAdded':sorted(set(now)-set(before))})
    print('PASS exact scope, original placements, full PNG byte identities and NPC timelines')

def compiled():
    build=Path(os.environ.get('TOWN_BUILD_ROOT',ROOT/'build/web-desktop'))
    uid=read(str(ROOT/MAP)+'.meta')['uuid'];assert read(build/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]==read(ROOT/MAP)
    sources={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c:sources[n.replace('\\','/').split('/')[-1]]=c.replace('\r\n','\n').lstrip('\ufeff')
    scripts=list((ROOT/'assets/scripts').glob('*.ts')); concurrent=[]; baseline=read(A/'before-assets.json')
    for p in scripts:
        c=sources.get(p.name); current=p.read_text('utf-8-sig').replace('\r\n','\n')
        assert c is not None,p.name
        if c!=current:
            # A frozen build may precede an independently edited UI. Verify its complete
            # original source against our immutable inventory, and expose that difference.
            variants=[(bom+c.replace('\n',nl)).encode('utf8') for bom in ['', '\ufeff'] for nl in ['\n','\r\n']]
            rel=p.relative_to(ROOT).as_posix()
            assert sha(p)!=baseline[rel],'Stale unchanged compiled source '+p.name
            task_start_match=any(hashlib.sha256(v).hexdigest()==baseline[rel] for v in variants)
            assert task_start_match or p.name in ['ModalTemplate.ts','PickupFeed.ts','BloodstoneUpgradePanel.ts'],'Unverified core town source '+p.name
            concurrent.append({'path':rel,'compiledMatchesTaskStart':task_start_match,
                'compiledNormalizedSha256':hashlib.sha256(c.encode('utf8')).hexdigest(),
                'currentSha256':sha(p),'scope':'Concurrent UI source differs; recorded and retained, no certification of its complete latest flow'})
    count=0; concurrent_json=[]
    for src in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(str(src)+'.meta')['uuid'];compiled_value=read(build/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]
        if compiled_value!=read(src):
            rel=src.relative_to(ROOT).as_posix()
            assert rel!=MAP and sha(src)!=baseline[rel],'Unidentified compiled JSON '+rel
            concurrent_json.append({'path':rel,'scope':'Later unrelated source change preserved; its complete current workflow is outside this town task'})
        count+=1
    native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}; textures=texture_files()
    for src in textures:
        meta=read(str(src)+'.meta');ids=[meta['uuid']]+[v['uuid'] for v in meta['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==sha(src) for uid in ids),str(src)
    write(Q/('compiled-candidate.json' if 'build-review' in str(build) else 'compiled.json'),{'status':'pass','build':str(build),'fullTS':len(scripts),'fullCurrentTS':len(scripts)-len(concurrent),'concurrentLaterTS':concurrent,'fullJSON':count,'fullCurrentJSON':count-len(concurrent_json),'concurrentLaterJSON':concurrent_json,'townMapJSONExact':True,'nativeTownPNGs':len(textures)})
    print('PASS compiled full TS/JSON/town PNG',len(scripts),count,len(textures))

def texture_files():
    s=read(ROOT/MAP)['scene'];names={c['texture'] for c in s['floorChunks']}
    for a in s['assets'].values():
        names.add(a['texture'])
        if a.get('animation'):names.add(a['animation']['texture'])
    return [ROOT/'assets/resources'/(n+'.png') for n in sorted(names)]

def http_verify():
    from urllib.request import urlopen
    build=Path(os.environ.get('TOWN_BUILD_ROOT',ROOT/'build/web-desktop'));base=os.environ.get('TOWN_QA_URL','http://127.0.0.1:9400/')
    files=[build/'index.html'];native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
    for src in texture_files():
        meta=read(str(src)+'.meta');ids=[meta['uuid']]+[v['uuid'] for v in meta['subMetas'].values()]
        files.append(next(native[uid+'.png'] for uid in ids if uid+'.png' in native))
    uid=read(str(ROOT/MAP)+'.meta')['uuid'];files.append(build/'assets/resources/import'/uid[:2]/(uid+'.json'))
    files+=list((build/'assets/main').rglob('*.js'))+list((build/'assets/main').rglob('*.js.map'))
    def one(p):
        rel=p.relative_to(build).as_posix(); data=urlopen(base+rel,timeout=90).read();assert hashlib.sha256(data).hexdigest()==sha(p),rel;return rel
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:rows=list(pool.map(one,files))
    write(Q/('http-primary.json' if ':9400/' in base else 'http-candidate.json'),{'status':'pass','base':base,'requests':len(rows),'paths':rows})
    print('PASS actual HTTP identities',len(rows))

def bundle():
    m=read(O/'map.json');nav=read(Q/'navigation.json');g=m['collisionGrid']
    Image.fromarray(np.array([[int(v) for v in row] for row in g['passable']],np.uint8)).save(O/'native-material-mask.png')
    def xy(p):return [(p['x']*64+3072)/4,(3072-p['y']*64)/4]
    b={'schema':'generate2dmap.map_bundle.v2','id':'mengzhong','name':'Town greenery native collision review',
       'world':{'width':1536,'height':1536,'unit':'px'},
       'layers':[{'name':'Static visual review; game retains separate native props','kind':'image','image':'scene-preview-image.png','sha256':sha(O/'scene-preview-image.png')}],
       'collision':{'actorRadius':.54*16,'ySquash':1},'nav':{'cell':4},
       'material_map':{'image':'native-material-mask.png','materials':{'blocked':{'class':'solid','index':0},'walkable':{'class':'decor','index':1}}},
       'spawns':[{'id':'start','x':xy(m['heroSpawn'])[0],'y':xy(m['heroSpawn'])[1]}],
       'interactions':[{'id':r['name'],'x':xy(r['approach'])[0],'y':xy(r['approach'])[1],'reach':12} for r in nav['routes']],
       'provenance':{'art_source':'existing','route':'approved town art reused unchanged','tool':'town-decoration.py','version':REV,
          'params':{'previewScale':.25,'nativeGrid':True},'inputs':[],
          'limits':'Static visual adapter only. Actual engine verifies separate props/depth, actor scale, NPCs, services and storage.'}}
    write(O/'map-bundle.json',b);print('Native mask review bundle written')

def finalize():
    verify()
    for name in ['navigation.json','verification.json','compiled.json','compiled-candidate.json',
                 'http-primary.json','http-candidate.json','services-browser.json','primary-smoke.json']:
        assert read(Q/name)['status']=='pass',name
    for name in ['browser.json','primary-browser.json']:assert read(Q/name)['passed'],name
    assert read(O/'nav-first/nav-report.json')['status']=='pass'
    assert read(O/'scene-preview/preview-qa.json')['status']=='pass'
    assert read(O/'scene-preview/scene-snapshot-chrome.json')['routes']['ok']
    receipt=read(A/'placement-receipt.json'); check=read(Q/'verification.json'); navigation=read(Q/'navigation.json')
    # Preserve a reproducible source view from the immutable accepted build itself.
    frozen=O/'build-review'; dest=A/'accepted-build-source'
    project_script_names={p.name for p in (ROOT/'assets/scripts').glob('*.ts')}
    for p in (frozen/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content and name.replace('\\','/').split('/')[-1] in project_script_names:
                target=dest/'assets/scripts'/name.replace('\\','/').split('/')[-1]
                target.parent.mkdir(parents=True,exist_ok=True); target.write_text(content,encoding='utf8')
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(str(p)+'.meta')['uuid'];value=read(frozen/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]
        write(dest/p.relative_to(ROOT),value)
    write(A/'accepted-build-source-sha256.json',{p.relative_to(dest).as_posix():sha(p) for p in dest.rglob('*') if p.is_file()})
    for p in (ROOT/'tools').glob('town-decoration*'):
        if p.is_file():target=A/'source'/p.name;target.parent.mkdir(exist_ok=True);shutil.copy2(p,target)
    shutil.copy2(ROOT.parent/'outputs/town-decoration-20261115-doctor.json',A/'doctor.json')
    notices={
      'nativeCandidateFirst':{'status':'FAIL; not installed','id':'isolated_actual_radius_stands','value':5,'threshold':0,
        'file':'navigation-first-isolated.json','resolution':'Removed the north-east extra rock; moved the western tree and removed two stones from the wall/fence corridor.'},
      'nativeCandidateSecond':{'status':'FAIL; not installed','id':'isolated_actual_radius_stands','value':15,'threshold':0,
        'file':'navigation-second-cells.json','resolution':'Moved the tree into the open western grove and kept the original fence/wall passage clear. Final actual-radius stands all connected.'},
      'treeRouteProbe':{'status':'FAIL; probe corrected','value':'decor-016-front unreachable 1.656480234933556','threshold':'approach offset < 1.5 world units',
        'resolution':'Original front probe lay in the preserved pond. Tree base remained on land; route now approaches from its clear eastern side, with the same 1.5 threshold.'},
      'portCollision':{'status':'FAIL','value':'listen EADDRINUSE: address already in use 127.0.0.1:9625',
        'resolution':'Left the unrelated service intact. Review Node server uses an OS-assigned free port, recorded in outputs/server-address.json.'},
      'concurrentScope':{'initialChecks':'Full-current source checks rejected later concurrent ModalTemplate.ts, PickupFeed.ts, BloodstoneUpgradePanel.ts and woma-temple.json differences.',
        'resolution':'Accepted frozen build retains its exact compiled sources. Differences explicitly recorded in compiled-candidate.json. Never copied frozen build over primary. Primary rebuilt current source and independently checked; no certification of other tasks complete flows.'},
      'primaryInitial':{'status':'FAIL','file':'primary-browser-initial-concurrent.json','value':'page.waitForFunction: Timeout 120000ms exceeded during field return; multiple resource HTTP 404 responses',
        'resolution':'Another shared Creator rebuild replaced live resource files while the browser held the previous catalog. Initial smoke also observed two 404s and was stopped. After stable current build/HTTP checks, fresh ordinary primary smoke and full primary browser runs passed without errors/warnings.'},
      'creatorExistingDiagnostics':{'files':['build-stderr.log','creator-primary-stderr.log'],
        'messages':['web-desktop 插件构建配置无版本号，将跳过数据迁移','构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"'],
        'result':'Build wrappers required Creator exit 36 and successful finish-build.'},
      'capabilityDoctor':{'file':'doctor.json','routeUsed':'existing art only; no image model, API or CLI used',
        'warnings':['python.path: other python.exe on PATH: ~/AppData/Local/Microsoft/WindowsApps/python.exe',
                    'encoding.stdout: stdout=gbk: non-ASCII text can be garbled in pipes',
                    'encoding.files: open() and read_text() without encoding= use cp936'],
        'resolution':'Used explicit python -X utf8 and UTF-8 file I/O. Optional renderers/alternative providers were not needed.'}}
    write(Q/'qa-history-notices.json',notices)
    summary={'status':'pass','revision':REV,'installed':True,'world':[96,96],'source':[6144,6144],
        'counts':receipt['counts'],'addedPlacements':len(receipt['addedProps']),'totalProps':242,'nativeBaseCirclesAdded':37,
        'newBlockedCells':len(receipt['newBlockedCells']),'original94PropsAnd17EntitiesExact':True,
        'ownRuntimeChanges':[MAP],'ownRuntimeAdds':0,'ownRuntimeDeletes':0,'ownRuntimeTSChanges':0,
        'newPNG':0,'oldPNGChanges':0,'unchangedBaselinePNG':check['unchangedPNG'],'art_source':'existing','generationCalls':0,
        'nativeActualRadius':navigation['actorRadius'],'nativeConnectedStands':navigation['reachableCells'],
        'nativeRoutes':len(navigation['routes']),'nativeMovementTicks':navigation['totalMovementTicks'],'nativeIsolatedStands':0,
        'portableRoutes':len(read(O/'scene-preview/scene-snapshot-chrome.json')['routes']['results']),
        'candidateViewports':[[r['width'],r['height']] for r in read(Q/'browser.json')['results']],
        'primaryViewports':[[r['width'],r['height']] for r in read(Q/'primary-browser.json')['results']],
        'validation':['typecheck','full npm test','seven NPC timeline test','Creator exit 36 + finish-build',
            'native Battle actual-radius connectivity and movement','map_bundle validate; map_nav; portable Chrome walker',
            'all 242 native prop rectangles and 148 added aspects','depth sorting; keyboard/CDP touch; pause and full storage refresh; field return',
            '7 NPC services + portal physical taps at 3 sizes','ordinary primary 390 four scenes; accepted primary normal 390/1280',
            '88 original town textures + own complete map JSON and main JS/map/HTML: each origin 92 actual HTTP identities'],
        'compiledPrimary':read(Q/'compiled.json'),'compiledCandidate':read(Q/'compiled-candidate.json'),
        'concurrentChangesRetained':check['concurrentChanges'],'history':'qa-history-notices.json',
        'limits':['No physical phone or native device touch tested; CDP touch simulated.','No user regular browser/profile or actual save data accessed.',
            'Existing art reused; plants/water remain static.','Other concurrent maps/UI preserved; their complete flows are outside this town decoration task.']}
    write(Q/'summary.json',summary)
    reg=read(A/'registration.json');reg.update(status='installed and verified',counts=receipt['counts'],qa=f'reports/{REV}/summary.json',
        sourceManifest='placement-receipt.json',history=f'reports/{REV}/qa-history-notices.json');write(A/'registration.json',reg)
    for name in ['map-overview.png','before-after.jpg','summary.json','qa-history-notices.json',
                 'normal-390-decor-002-approach.png','normal-390-decor-011-approach.png','normal-390-decor-014-approach.png','normal-390-south-pond-east.png']:
        shutil.copy2(Q/name,O/name)
    text=f'''城镇装饰补充：{REV}

在现有盟重土城上补充22棵树、15组小石和111簇花，共148个独立摆放。四角草地、两座店院外围、店铺两侧及双池岸边形成小组景观，主十字路口与服务入口保持开阔。
直接复用当前城镇七种树/石/三色花PNG，art_source=existing；没有生图/API/CLI，没有修改PNG或新增运行资源。原94物件、17个用户主体布局、建筑和NPC朝向、传送石地面中心、告示牌、城墙、软路缘与双池地面、人物和镜头比例保持原值。未恢复路灯、家具或闲逛NPC，未操作旧编辑器与用户保存。
仅1个既有运行地图JSON修改；新增37个树干/石脚碰撞，105个格由可走变阻挡，其余格不变；花可通行。半径0.54的5630个可站点全部连通，40路/5297tick；标准bundle/nav/Chrome便携walker均通过、warnings0。原生1280/390/320三尺寸检查全部242节点、148新贴片比例、12区/尺寸、树前后遮挡、键盘及CDP模拟触控、暂停刷新全存储/回城通过；7NPC+传送8入口各三尺寸物理点击通过。主9400普通390四区及普通390/1280补验通过，最终console/page error/warn0。
typecheck、完整npm、七NPC时序、Creator36+finish、88城镇PNG/完整城镇JSON与每origin92实际HTTP身份通过。主/冻结完整源码范围见compiled.json和compiled-candidate.json，冻结后的同期公共弹窗/魔血石/拾取提示和祖玛地图变化已列明保留，未用冻结旧包覆盖主构建，不认证其完整流程。
基线{check['unchangedPNG']}个旧PNG字节保持。未测实体手机或原生设备触摸，未使用用户正式浏览器或真实存档，水与植物静态。
前两轮狭缝失败、池水中的测试探针修正、9625占用、共享构建404/冷启中止和Creator旧诊断均留qa-history-notices，最终通过记录独立列明。

入口：http://127.0.0.1:9400/?map=mengzhong&rev={REV}
总览：E:/game/outputs/{REV}/map-overview.png
对照：E:/game/outputs/{REV}/before-after.jpg
复核：python -X utf8 tools/town-decoration.py verify / compiled / http_verify；node tools/town-decoration-navigation.cjs；node tools/town-decoration-browser.cjs。
旧生产地图工具只读CLI转当前核验，旧写入拒覆盖。before不可覆盖；保持当前自然分组与通行空隙，不回退空旷旧版或移动原用户主体。
'''
    (ROOT/'docs'/(REV+'.txt')).write_text(text,encoding='utf8');(O/'README.txt').write_text(text,encoding='utf8')
    print('Accepted source, report, preview and immutable QA history archived')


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

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

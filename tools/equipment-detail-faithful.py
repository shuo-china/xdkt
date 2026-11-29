"""Install and verify the approved equipment-detail skin without changing item/game data."""
from pathlib import Path
import copy,hashlib,json,os,shutil,sys,uuid
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='equipment-detail-faithful-20261104'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
RESOURCE='assets/resources/art/equipment-detail-faithful'
DATA='assets/resources/data/equipment-detail-faithful.json'
NEW_TS=['EquipmentDetailModel','EquipmentDetailFaithful']
CHANGED={'assets/scripts/PopupManager.ts'}
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def metadata(path,kind):
    dest=Path(str(path)+'.meta')
    if dest.exists():return
    uid=str(uuid.uuid4())
    if kind=='image':
        m=read(ROOT/'assets/resources/art/popup-skin.png.meta')
        old=m['uuid'];m['uuid']=uid
        w,h=Image.open(path).size
        m=json.loads(json.dumps(m).replace(old,uid))
        for sm in m['subMetas'].values():sm['displayName']=path.stem
        t=m['subMetas']['6c48a']['userData'];t.update(minfilter='linear',magfilter='linear',mipfilter='linear')
        s=m['subMetas']['f9941']['userData']
        s.update(offsetX=0,offsetY=0,trimX=0,trimY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False)
        s['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
            'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],
            'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
        m['userData']['hasAlpha']=Image.open(path).mode=='RGBA'
    else:
        m={'ver':'4.0.24' if kind=='typescript' else '1.0.0','importer':kind,'imported':True,
           'uuid':uid,'files':['.json'] if kind=='json' else [],'subMetas':{},'userData':{}}
    write(dest,m)

def assets():
    assert (REPORT/'project-before.json').exists(),'Capture the immutable baseline first'
    folder=ROOT/RESOURCE;folder.mkdir(parents=True,exist_ok=True);metadata(folder,'directory')
    masters={'layout-reference.png':'reference/accepted-layout.png','panel.png':'creation/panel-raw.png','information.png':'creation/info-button-raw.png'}
    receipts=[]
    for name,source in masters.items():
        master=ART/source;dest=folder/name
        if dest.exists():assert sha(dest)==sha(master),'Do not overwrite another asset: '+str(dest)
        else:shutil.copy2(master,dest)
        metadata(dest,'image')
        im=Image.open(dest)
        receipts.append({'runtime':dest.relative_to(ROOT).as_posix(),'master':master.relative_to(ROOT).as_posix(),
                         'sha256':sha(master),'size':list(im.size),'mode':im.mode,'originalBytes':True})
    # Reuse the generated empty header so the former baked X cannot reappear.
    # The unused information raster remains archived; no live texture/frame loads it.
    definition={'revision':REV,'design':{'width':1066,'height':1193},'textures':{
        'reference':'art/equipment-detail-faithful/layout-reference/texture',
        'paper':'art/equipment-detail-faithful/panel/texture'},'frames':{
        'top':{'texture':'paper','rect':[24,84,1025,181],'target':[0,0,1066,181]},
        'identity-paper':{'texture':'paper','rect':[24,265,1025,303],'target':[0,181,1066,279]},
        'attributes-title':{'texture':'reference','rect':[28,542,1066,87],'target':[0,460,1066,87]},
        'attribute-paper':{'texture':'paper','rect':[24,656,1025,620],'target':[0,547,1066,586]},
        'bottom':{'texture':'reference','rect':[28,1215,1066,60],'target':[0,1133,1066,60]},
        'exceptional-badge':{'texture':'reference','rect':[675,412,148,66]},
        'reference-item':{'texture':'reference','rect':[103,279,231,231]}}}
    target=ROOT/DATA
    if target.exists():assert read(target)==definition,'Review an existing layout registration before replacing it'
    else:write(target,definition)
    metadata(target,'json')
    for n in NEW_TS:metadata(ROOT/f'assets/scripts/{n}.ts','typescript')
    write(ART/'asset-receipts.json',receipts)
    print('PASS: 3 original raster byte copies, generated alpha preserved, native frame rectangles and metadata')

def owned():
    return CHANGED|{f'assets/scripts/{n}.ts{s}' for n in NEW_TS for s in ['', '.meta']}|{DATA,DATA+'.meta',RESOURCE+'.meta'}|{
        f'{RESOURCE}/{name}{s}' for name in ['layout-reference.png','panel.png','information.png'] for s in ['', '.meta']}

def concurrent():
    before=read(REPORT/'project-before.json')
    now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changes={p:h for p,h in now.items() if p not in owned() and before.get(p)!=h}
    allowed=['assets/resources/art/bloodstone-upgrade-panel','assets/resources/art/skill-list-expanded-20261105',
        'assets/resources/art/membership-upgrade-panel','assets/resources/art/equipment-recycle-panel','assets/resources/data/skill-list-expanded.json',
        'assets/scripts/BloodstoneUpgradePanel.ts','assets/scripts/SkillListPanel.ts',
        'assets/scripts/SkillListPreview.ts','assets/scripts/MembershipUpgradePanel.ts','assets/scripts/PopupSkin.ts',
        'assets/scripts/EquipmentRecycleAssets.ts','assets/scripts/EquipmentRecycleModel.ts','assets/scripts/EquipmentRecyclePanel.ts',
        'assets/resources/art/backpack-navigation-20261105.png','assets/resources/data/inventory-catalog.json',
        'assets/scripts/BackpackPanel.ts','assets/scripts/InventoryStore.ts','assets/scripts/BottomNavigation.ts',
        'assets/scripts/DemoGame.ts','assets/scripts/ProjectUIState.ts']
    observed=[]
    for rel,h in changes.items():
        if not any(rel==prefix or rel.startswith(prefix+'.') or rel.startswith(prefix+'/') for prefix in allowed):observed.append(rel)
        dest=REPORT/'concurrent'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    assert not set(before)-set(now),'A baseline file was removed by another workflow'
    write(REPORT/'concurrent-runtime.json',{'reason':'Concurrent bloodstone cleanup/sizing, skill panel, membership, backpack and recycle integration, preserved verbatim; PopupManager is a shared merge.',
        'verificationBoundary':'These non-owned changes are captured without modification. Their feature behavior is not certified by this panel task.',
        'additionalUnreviewedConcurrentPaths':observed,'beforeSha256':{p:before.get(p) for p in changes},'afterSha256':changes})
    print('Recorded',len(changes),'explicit concurrent runtime files without modifying them')

def register():
    before=read(REPORT/'project-before.json')
    concurrent=read(REPORT/'concurrent-runtime.json')
    for rel,h in concurrent['afterSha256'].items():assert sha(ROOT/rel)==h,'Concurrent source changed again: '+rel
    source={'revision':REV,'appearanceRevision':'equipment-detail-no-info-20261105','parentRuntimeSha256':{p:before[p] for p in CHANGED},
        'runtimeSourceSha256':{p:sha(ROOT/p) for p in sorted(owned())},'receipts':read(ART/'asset-receipts.json'),
        'reference':{'image':'reference/accepted-layout.png','sha256':sha(ART/'reference/accepted-layout.png')},
        'generation':{'builtInCalls':2,'separatelyBilledApiCalls':0},
        'layout':{'designWidth':1066,'designHeight':1193,'maxWidth':616,'uniformScale':True,
            'staticArt':'Previously generated empty header removes the baked X; approved section/footer and generated blank parchment are reused.'},
        'interaction':{'detail':'read-only','actions':'equipment page','information':'removed per latest user request, including button, hit area, overlay and example copy',
                       'back':'detail to equipment page, then close; Escape or outside shade'},
        'values':{'source':'itemAttributeBonus, same active legacy/classic profile','exampleNotAssigned':True,
            'bonusNotation':'current natural exceptional contribution already included in total, including its reinforcement',
            'reinforcement':'base plus natural exceptional, then reinforce both; no production enhancement rate assigned'},
        'userDecisions':['详情只显示属性，操作放到装备页','装备详情的右上角图标和功能先去掉吧（覆盖早前i打开说明的选择）'],
        'concurrentRuntime':concurrent}
    for rel in sorted(owned()):
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dst)
    write(ART/'source.json',source)
    write(ACTIVE,{'revision':REV,'appearanceRevision':'equipment-detail-no-info-20261105','source':f'art-source/ui/{REV}/source.json','tool':'tools/equipment-detail-faithful.py'})
    verify()

def verify():
    source=read(ART/'source.json');assert read(ACTIVE)['revision']==REV
    for r in source['receipts']:
        assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r['runtime']
    for rel,h in source['runtimeSourceSha256'].items():
        assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    before=read(REPORT/'project-before.json')
    concurrent=source['concurrentRuntime']['afterSha256']
    for rel,h in before.items():
        if rel not in owned() and rel not in concurrent:assert sha(ROOT/rel)==h,'Unrecorded runtime edit: '+rel
    drift={}
    for rel,h in concurrent.items():
        assert sha(REPORT/'concurrent'/rel)==h,'Concurrent snapshot changed: '+rel
        current=sha(ROOT/rel) if (ROOT/rel).exists() else None
        if current!=h:drift[rel]={'recorded':h,'current':current}
    write(REPORT/'concurrent-later-drift.json',{'boundary':'Later non-owned changes are recorded, not certified by this panel verification.','paths':drift})
    definition=read(ROOT/DATA)
    sizes={k:Image.open(ROOT/RESOURCE/(p.split('/')[-2]+'.png')).size for k,p in definition['textures'].items()}
    for key,d in definition['frames'].items():
        x,y,w,h=d['rect'];tw,th=sizes[d['texture']];assert x>=0 and y>=0 and x+w<=tw and y+h<=th,key
    for r in source['receipts']:
        if r['mode']=='RGBA':assert Image.open(ROOT/r['runtime']).getchannel('A').tobytes()==Image.open(ROOT/r['master']).getchannel('A').tobytes()
    assert 'information' not in definition['textures'] and 'information' not in definition['frames']
    panel=(ROOT/'assets/scripts/EquipmentDetailFaithful.ts').read_text(encoding='utf-8')
    for removed in ['DetailInfoButton','DetailExplanation','showExplanation','closeExplanation']:assert removed not in panel,removed
    print('PASS: exact owned detail assets/source/frame bounds/alpha and no information control/function;',len(drift),'later non-owned changes recorded separately')

def scope():
    for name in ['Project','Demo']:
        root=ROOT if name=='Project' else ROOT.parent/name
        b=read(REPORT/(name.lower()+'-before.json'));a={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
        changed=[p for p,h in b.items() if p in a and a[p]!=h];added=[p for p in a if p not in b];deleted=[p for p in b if p not in a]
        result={'baseline':len(b),'current':len(a),'unchanged':sum(a.get(p)==h for p,h in b.items()),'changed':changed,'added':added,'deleted':deleted,
                'owned':[p for p in changed+added if name=='Project' and p in owned()],
                'otherChanges':[p for p in changed+added+deleted if name!='Project' or p not in owned()]}
        write(REPORT/(name.lower()+'-scope.json'),result)
        if name=='Project':
            recorded=read(REPORT/'concurrent-runtime.json')['afterSha256']
            assert not deleted and set(result['otherChanges'])==set(recorded),result
            for rel,h in recorded.items():assert a[rel]==h,rel
        print(name,{k:len(v) if isinstance(v,list) else v for k,v in result.items()})

def compiled():
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')))
    pngs={p.name:p for p in (build/'assets').rglob('*.png')};count=0
    for p in (ROOT/'assets/resources').rglob('*.png'):
        meta=Path(str(p)+'.meta')
        if not meta.exists():continue
        name=read(meta)['uuid']+'.png';assert name in pngs and sha(p)==sha(pngs[name]),p;count+=1
    maps={}
    for path in build.rglob('*.js.map'):
        data=read(path)
        for name,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:maps[name.replace('\\','/')]=content.replace('\r\n','\n')
    checked=[]
    for rel in sorted(p for p in owned() if p.endswith('.ts')):
        actual=[v for p,v in maps.items() if p.endswith('/'+rel) or p==rel];expected=(ROOT/rel).read_text(encoding='utf-8').replace('\r\n','\n')
        assert actual and all(v==expected for v in actual),'Stale/missing source map: '+rel;checked.append(rel)
    write(REPORT/('compiled-validation.json' if build==ROOT/'build/web-desktop' else 'compiled-snapshot.json'),
          {'build':str(build),'pngCount':count,'originalBytes':True,'sourceMapsMatch':checked})
    print('PASS:',count,'compiled PNG byte matches and',len(checked),'current runtime source maps')

def compiled_own():
    """Freeze proof for this panel even while other pages keep changing the shared build."""
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(REPORT/'build-snapshot-no-info')))
    files={p.name:p for p in (build/'assets').rglob('*.png')}
    receipts=read(ART/'asset-receipts.json')
    for item in receipts:
        path=ROOT/item['runtime'];uid=read(Path(str(path)+'.meta'))['uuid']
        assert uid+'.png' in files and sha(files[uid+'.png'])==sha(path)==item['sha256'],path
    maps={}
    for path in build.rglob('*.js.map'):
        data=read(path)
        for rel,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:maps[rel.replace('\\','/')]=content.replace('\r\n','\n')
    for name in NEW_TS:
        rel=f'assets/scripts/{name}.ts';matches=[v for p,v in maps.items() if p.endswith('/'+rel) or p==rel]
        assert matches and all(v==(ROOT/rel).read_text(encoding='utf-8').replace('\r\n','\n') for v in matches),rel
    assert read(REPORT/'runtime-layout.json')==read(ROOT/DATA),'The live manifest differs from the registered panel'
    write(REPORT/'compiled-own-final.json',{'build':str(build),'originalPngBytes':len(receipts),'currentPanelSourceMaps':NEW_TS,
        'runtimeManifestMatches':True,'sharedPopupManager':'Other pages may continue updating this shared file; whole-build audit is separately recorded.'})
    print('PASS: exact own panel/model, three original raster byte copies and actual live frame manifest')

if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if ACTIVE.exists() and read(ACTIVE).get('revision') in ['equipment-detail-third-installed-20261113','equipment-detail-pixel-faithful-20261113']:
        assert cmd in ['verify','scope','compiled','compiled_own'],'Protect the selected third detail design; use equipment-detail-third.py'
        import runpy
        runpy.run_path(str(ROOT/read(ACTIVE)['tool']))['compiled' if cmd=='compiled_own' else cmd]()
        sys.exit(0)
    if ACTIVE.exists() and read(ACTIVE).get('revision')=='equipment-detail-actions-20261105':
        assert cmd in ['verify','scope','compiled','compiled_own'],'Protect the later detail-footer revision; use equipment-detail-actions.py'
        import runpy
        runpy.run_path(str(ROOT/'tools/equipment-detail-actions.py'))['compiled' if cmd=='compiled_own' else cmd]()
        sys.exit(0)
    assert cmd in ['assets','concurrent','register','verify','scope','compiled','compiled_own']
    globals()[cmd]()

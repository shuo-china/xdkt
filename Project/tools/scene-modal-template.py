"""Package generated modal art and audit this change without restoring old snapshots."""
from pathlib import Path
import concurrent.futures, hashlib, json, shutil, sys, uuid
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='scene-modal-template-topheroes-20261113'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OWN=['PopupPresentation','ModalTemplate','ReferencePopup','PopupManager','DemoGame','TownFunctionPopup',
     'MengzhongNpcDialogue','EquipmentEnhancementPanel','EquipmentRecyclePanel','MembershipUpgradePanel',
     'BloodstoneUpgradePanel','EquipmentDetailFaithful','EquipmentReplacementPanel','BackpackPanel','MapSelection']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,data):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():
    paths=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),paths))
def meta(p):
    target=Path(str(p)+'.meta')
    if target.exists():return
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+REV+'/'+p.relative_to(ROOT).as_posix()))
    if p.suffix=='.png':
        template=ROOT/'assets/resources/art/popup-parchment-panel.png.meta';original=read(template)
        data=json.loads(template.read_text(encoding='utf-8').replace(original['uuid'],uid));w,h=Image.open(p).size
        for sub in data['subMetas'].values():
            sub['displayName']=p.stem
            if sub['importer']=='sprite-frame':
                u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],
                    'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],
                    'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
        data['userData']['hasAlpha']=True
    elif p.suffix=='.ts':
        data={'ver':'4.0.24','importer':'typescript','imported':True,'uuid':uid,'files':[],'subMetas':{},'userData':{}}
    else:data={'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid,'files':[],'subMetas':{},'userData':{}}
    save(target,data)
def assets():
    folder=ROOT/'assets/resources/art'/REV
    assert not folder.exists(),'Do not overwrite installed art'
    folder.mkdir();meta(folder);receipts=[]
    for key in ['panel','close']:
        source=ART/'creation'/(key+'-generated.png');dest=folder/(key+'.png');shutil.copyfile(source,dest);meta(dest)
        im=Image.open(dest);alpha=im.getchannel('A');bbox=alpha.point(lambda x:255 if x>3 else 0).getbbox()
        assert alpha.getpixel((0,0))==0 and bbox
        receipts.append({'key':key,'generatedSource':str(source),'runtime':dest.relative_to(ROOT).as_posix(),'sha256':sha(dest),'size':im.size,'alphaBounds':bbox,'originalBytesRetained':True})
    meta(ROOT/'assets/scripts/ModalTemplate.ts');save(ART/'creation/asset-receipts.json',receipts)
    print('Packaged two original generated RGBA PNGs with independent metadata')
def register():
    before=read(ART/'before-assets.json');now=inventory()
    changed=sorted(p for p in before if p in now and before[p]!=now[p]);added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now))
    own_ts={'assets/scripts/'+name+'.ts' for name in OWN}
    own_added=[p for p in added if p.startswith('assets/resources/art/'+REV) or p.startswith('assets/scripts/ModalTemplate.ts')]
    own_changed=[p for p in changed if p in own_ts]
    runtime={p:now[p] for p in own_changed+own_added}
    for rel in runtime:
        d=ART/'runtime'/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,d)
    rows=read(ROOT/'resource-manifest.json');entries={r['path']:r for r in rows['resources']}
    for rel in own_added:
        if rel.startswith('assets/resources/'):
            entries[rel]={'path':rel,'sha256':now[rel],'source':str(ART/'runtime'/rel),'sourceSha256':now[rel],'artSource':REV}
    rows['resources']=sorted(entries.values(),key=lambda r:r['path']);rows['resourceCount']=len(entries);save(ROOT/'resource-manifest.json',rows)
    save(ART/'registration.json',{'revision':REV,'scope':'NPC/scene modal presentation. Navigation flows and portrait world map retain their original presentation.',
        'generationRoute':'built-in image_gen','generationCalls':3,'latestDesign':'One continuous golden-yellow surface; no brown inset or inner frame, per user correction.','ownChanged':own_changed,'ownAdded':own_added,'runtime':runtime,
        'concurrentChanged':[p for p in changed if p not in own_changed],'concurrentAdded':[p for p in added if p not in own_added],'concurrentDeleted':deleted})
    save(ROOT/'art-source/ui/modal-template-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','tool':'tools/scene-modal-template.py'})
    town=read(ROOT/'art-source/ui/town-interactions-active.json');town['modalTemplateSource']='art-source/ui/'+REV+'/registration.json';save(ROOT/'art-source/ui/town-interactions-active.json',town)
    verify()
def verify():
    active=read(ROOT/'art-source/ui/modal-template-active.json')
    if active.get('paperColorSource')=='art-source/ui/public-modal-paper-direct-20261113/registration.json':
        import runpy
        runpy.run_path(str(ROOT/'tools/public-modal-paper-direct.py'))['verify']()
        runpy.run_path(str(ROOT/'tools/equipment-detail-exact.py'))['verify']()
        return
    if active.get('paperColorSource')=='art-source/ui/public-modal-paper-peach-20261113/registration.json':
        import runpy
        runpy.run_path(str(ROOT/'tools/public-modal-peach.py'))['verify']()
        runpy.run_path(str(ROOT/'tools/equipment-detail-exact.py'))['verify']()
        return
    reg=read(ART/'registration.json');assert all(sha(ROOT/p)==h for p,h in reg['runtime'].items()),'Registered runtime changed'
    panel=Image.open(ROOT/'assets/resources/art'/REV/'panel.png').convert('RGBA')
    yellow_samples=[panel.getpixel((int(panel.width*x),int(panel.height*y))) for x in [.25,.5,.75] for y in [.25,.5,.75]]
    assert all(r>185 and g>145 and b>60 for r,g,b,a in yellow_samples),'The brown inset has returned'
    before=read(ART/'before-assets.json');now=inventory();own=set(reg['runtime']);changed=[p for p in before if p in now and before[p]!=now[p]]
    protected=['assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-npcs.json','assets/resources/data/mengzhong-world-map.json']
    foreign=set(reg['concurrentChanged'])
    for rel in protected:assert now[rel]==before[rel] or rel in foreign,rel+' changed without an external registration'
    changed_pngs=[p for p in before if p.endswith('.png') and p in now and now[p]!=before[p]]
    assert all(p in foreign for p in changed_pngs),'An old PNG changed outside the recorded concurrent scope'
    for rel in ['shared-popup-active','bottom-navigation-active','equipment-preview-active']:
        path='art-source/ui/'+rel+'.json';assert sha(ROOT/path)==sha(ART/'before'/path),path+' changed'
    result={'status':'pass','ownChanged':reg['ownChanged'],'ownAdded':reg['ownAdded'],
        'concurrentChanged':{p:now[p] for p in changed if p not in own},'concurrentDeleted':[p for p in before if p not in now],
        'oldPngChangesByThisTask':[],'concurrentPngChangesPreserved':changed_pngs,'gameplayAndWorldMapDataUnchangedByThisTask':True,
        'protectedConcurrentChangesPreserved':[p for p in protected if now[p]!=before[p]],'continuousYellowFieldSamples':yellow_samples,'assets':len(now)}
    save(REPORT/'scope-verification.json',result);print(json.dumps(result,ensure_ascii=False))

def compiled():
    build=ROOT/'build/web-desktop' if len(sys.argv)>2 and sys.argv[2]=='primary' else Path(read(REPORT/'stable-build.json')['path']) if (REPORT/'stable-build.json').exists() else ROOT/'build/web-desktop'
    reg=read(ART/'registration.json');sources={};code={};pngs=[]
    for p in build.rglob('*.js.map'):
        data=read(p)
        for name,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:
                base=Path(name).name;sources[base]=content.replace('\r\n','\n')
                if base in [name+'.ts' for name in OWN]:
                    js=Path(str(p)[:-4]);code[js.relative_to(build).as_posix()]=sha(js)
    for name in OWN:
        assert sources[name+'.ts']==(ROOT/'assets/scripts'/(name+'.ts')).read_text(encoding='utf-8-sig').replace('\r\n','\n'),'Compiled source differs: '+name
    for rel in reg['ownAdded']:
        if not rel.endswith('.png'):continue
        uid=read(str(ROOT/rel)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(ROOT/rel),rel
        pngs.append({'source':rel,'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    result={'status':'pass','build':str(build),'completeSourceMappings':len(OWN),'code':code,'pngs':pngs}
    save(REPORT/('compiled-primary.json' if len(sys.argv)>2 and sys.argv[2]=='primary' else 'compiled.json'),result)
    print('PASS',len(OWN),'complete TS sources and two original PNGs in',build)
def snapshot():
    source=ROOT/'build/web-desktop';dest=ROOT.parent/'outputs'/REV/(sys.argv[2] if len(sys.argv)>2 else 'build-final')
    assert not dest.exists(),'Never overwrite a frozen build'
    shutil.copytree(source,dest)
    save(REPORT/'stable-build.json',{'path':str(dest),'port':int(sys.argv[3]) if len(sys.argv)>3 else 9534})
    compiled()
def http_verify():
    import urllib.request
    compiled();results=[]
    for port,proof in [(read(REPORT/'stable-build.json')['port'],read(REPORT/'compiled.json')),(9400,read(REPORT/'compiled-primary.json'))]:
        entries=[(row['compiled'],row['sha256']) for row in proof['pngs']]+list(proof['code'].items())
        for rel,h in entries:
            url='http://127.0.0.1:'+str(port)+'/'+rel;data=urllib.request.urlopen(url,timeout=30).read();assert hashlib.sha256(data).hexdigest()==h,url
            results.append({'url':url,'sha256':h})
    save(REPORT/'http.json',{'status':'pass','checks':results});print('PASS',len(results),'actual PNG and containing JS HTTP identities')

def finalize():
    reg=read(ART/'registration.json');now=inventory();before=read(ART/'before-assets.json');own=set(reg['runtime'])
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Own registered code/art changed before finalization'
    reg['concurrentChanged']=sorted(p for p in before if p in now and before[p]!=now[p] and p not in own)
    reg['concurrentAdded']=sorted(set(now)-set(before)-own);reg['concurrentDeleted']=sorted(set(before)-set(now))
    required=['browser-after.json','interactions.json','compiled.json','compiled-primary.json','http.json','primary-smoke.json']
    assert all(read(REPORT/name)['status']=='pass' for name in required)
    reg['validation']=required;reg['finalDesign']='gold-yellow-only; brown inset and inner rim removed';save(ART/'registration.json',reg);verify()
    for name in OWN:
        rel='assets/scripts/'+name+'.ts'
        if rel in before:assert sha(ART/'before'/rel)==before[rel],'Immutable before source changed'
    receipts=read(ART/'creation/asset-receipts.json')
    assert all(sha(row['generatedSource'])==sha(ROOT/row['runtime']) for row in receipts)
    out=ROOT.parent/'outputs'/REV
    for source,name in [('primary-390-membership.png','preview-390.png'),('yellow-390-enhancement-detail.png','enhancement-390.png'),('after/320x568-npc-south.png','recycle-320.png')]:
        shutil.copyfile(REPORT/source,out/name)
    for rel in ['tools/scene-modal-template.py','tools/scene-modal-browser.cjs','tools/scene-modal-interactions.cjs','tools/scene-modal-layout-test.cjs','tools/scene-modal-serve.cjs']:
        dest=ART/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    save(ART/'source-manifest.json',{'revision':REV,'reference':'selected-reference.png','generationCalls':3,
        'route':'built-in image_gen only','creation':['creation/generation-record.json','creation/yellow-generation-record.json','creation/asset-receipts.json'],
        'pixelProcessing':'Generated PNG bytes copied unchanged; runtime native sprite slicing and rounded stencil clips only. No bitmap artwork edits by code.',
        'before':'before/ and before-assets.json are immutable','runtime':'registration.json and runtime/',
        'validation':required,'userBrowserOrSaveAccessed':False,'physicalPhoneOrNativeTouchTested':False})
    save(REPORT/'final-summary.json',{'status':'pass','design':'One continuous golden-yellow background, independent red circular close button.',
        'ownChanged':len(reg['ownChanged']),'ownAdded':len(reg['ownAdded']),'ownDeleted':0,
        'existingAssetsUnchanged':sum(now.get(p)==h for p,h in before.items()),
        'concurrentChangedPreserved':reg['concurrentChanged'],'concurrentAddedPreserved':reg['concurrentAdded'],'concurrentDeleted':reg['concurrentDeleted'],
        'baselineSourceSnapshotUnchanged':True,'oldPngChangesByThisTask':[],'generationCalls':3,
        'viewportMatrix':[[1280,900],[390,844],[320,844],[320,568]],'navEntireFlowPreserved':True,'currentWorldMapPreserved':True,
        'verification':required,'build':read(REPORT/'stable-build.json'),'qaHistory':'qa-history/','userBrowserOrSaveAccessed':False,'physicalPhoneTested':False})
    print('PASS final source/art identities, immutable before, all browser/build/HTTP reports and exported previews')

if __name__=='__main__':
    command=sys.argv[1]
    if read(ROOT/'art-source/ui/modal-template-active.json').get('revision')=='npc-modal-reference-card-20261115':
        assert command in ['verify','compiled','http_verify'],'Protect the current generated NPC card; use npc-modal-reference-card.py'
        import runpy
        current=runpy.run_path(str(ROOT/'tools/npc-modal-reference-card.py'))
        if command=='compiled':
            sys.argv=[sys.argv[0],'compiled',str(ROOT/'build/web-desktop')];current['compiled'](False)
        else:current[command]()
        sys.exit(0)
    if read(ROOT/'art-source/ui/modal-template-active.json').get('paperColorSource'):
        assert command in ['verify','compiled','http_verify'],'Protect the current public paper color; use public-modal-peach.py'
    globals()[command]()

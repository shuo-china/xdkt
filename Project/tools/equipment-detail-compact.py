"""Install and verify the selected screenshot's compact, content-sized equipment detail."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys,uuid
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];REV='equipment-detail-compact-autoheight-20261113'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV;OUT=ROOT.parent/'outputs'/REV
DATA='assets/resources/data/equipment-detail-faithful.json';ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
RESOURCE='assets/resources/art/'+REV
FILES=['assets/scripts/EquipmentDetailFaithful.ts','assets/scripts/EquipmentDetailModel.ts',DATA]
ADDED=['assets/scripts/EquipmentDetailLayout.ts','assets/scripts/EquipmentDetailLayout.ts.meta',RESOURCE+'.meta',RESOURCE+'/reference.png',RESOURCE+'/reference.png.meta']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite before';ART.mkdir(parents=True);REPORT.mkdir(parents=True)
    before=inventory();before.pop(ADDED[0],None);save(ART/'before-assets.json',before)
    for rel in FILES+['assets/scripts/ModalTemplate.ts','assets/scripts/PopupManager.ts','assets/scripts/MapSelection.ts','assets/scripts/PopupPresentation.ts','resource-manifest.json','design-qa.md','art-source/ui/equipment-detail-active.json','art-source/ui/modal-template-active.json','tools/equipment-detail-test.cjs']:
        p=ART/'before'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    shutil.copy2(ROOT.parent/'AGENTS.md',ART/'before/AGENTS.md')
    selected=ART/'selected/reference.png';selected.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-feba20d0-25bc-4eb5-aae0-d86fa82a3d9a.png',selected)
def install():
    metadata=runpy.run_path(str(ROOT/'tools/equipment-detail-faithful.py'))['metadata']
    target=ROOT/RESOURCE/'reference.png';target.parent.mkdir(parents=True,exist_ok=True);assert not target.exists()
    shutil.copy2(ART/'selected/reference.png',target);metadata(target.parent,'directory');metadata(target,'image')
    meta=read(ROOT/'assets/scripts/EquipmentDetailModel.ts.meta');meta['uuid']=str(uuid.uuid4());save(ROOT/ADDED[1],meta)
    d=read(ROOT/DATA);d['revision']=REV;d['design']={'width':541,'height':740,'referenceOrigin':[0,0],'maxCanvasWidth':.72,'height':'content'}
    d['textures']['compact']=RESOURCE.removeprefix('assets/resources/')+'/reference/texture'
    rects={'hero-tianlong-compact':[33,20,192,190],'divider':[30,233,482,4],'section-accent':[29,260,11,38],
        'row-left':[26,307,20,50],'row-middle':[200,307,205,50],'row-right':[501,307,14,50],
        'detail-button-left':[130,640,26,84],'detail-button-middle':[175,640,24,84],'detail-button-right':[383,640,27,84]}
    for k,rect in rects.items():d['frames'][k]={'texture':'compact','rect':rect}
    d['portraits']['weapon-tianlong-sword-411-shortchain-r4-a2-20261028']='hero-tianlong-compact'
    # This level is supplied verbatim by the user reference; presentation metadata only, no equip restriction.
    d['displayLevels']={'weapon-tianlong-sword-411-shortchain-r4-a2-20261028':60}
    im=Image.open(target).convert('RGB');left=[];right=[]
    for y in range(0,84,2):
        xs=[x for x in range(280) if (lambda c:c[2]>c[0]*1.15 and c[2]>c[1]*1.05)(im.getpixel((130+x,640+y)))]
        if xs:left.append([min(xs),y]);right.append([max(xs),y])
    d['buttonMask']=left+right[::-1];d['buttonSize']=[280,84];d['buttonInsets']=[26,27]
    save(ROOT/DATA,d);save(ART/'atlas-extraction.json',{'source':'selected/reference.png','sha256':sha(target),'rects':rects,'buttonMask':d['buttonMask'],'generationCalls':0})
def register():
    previous=read(ART/'before/art-source/ui/equipment-detail-active.json');current=read(ACTIVE)
    assert current['revision'] in [previous['revision'],REV],'Protect a later detail revision'
    for rel in FILES+ADDED:
        p=ART/'runtime'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
    reg={'revision':REV,'previous':previous,'runtime':{p:sha(ROOT/p) for p in FILES+ADDED},'selected':'selected/reference.png','selectedSha256':sha(ART/'selected/reference.png'),
        'sharedPaperSource':read(ROOT/'art-source/ui/modal-template-active.json'),'maxCanvasWidth':.72,'hideEmptyAdditional':True,'height':'content, scroll only if viewport constrained',
        'displayLevel60':'User-supplied Tianlong reference, display-only, no gameplay rule','generationCalls':0}
    save(ART/'source.json',reg)
    manifest=read(ROOT/'resource-manifest.json');records={r['path']:r for r in manifest['resources']}
    for rel in [DATA]+ADDED:
        master=ART/'selected/reference.png' if rel==RESOURCE+'/reference.png' else ART/'runtime'/rel
        records[rel]={'path':rel,'sha256':sha(ROOT/rel),'source':master.as_posix(),'sourceSha256':sha(master)}
    manifest['resources']=[records[k] for k in sorted(records)];manifest['resourceCount']=len(records);save(ROOT/'resource-manifest.json',manifest)
    save(ACTIVE,{**current,'revision':REV,'appearanceRevision':REV,'source':'art-source/ui/'+REV+'/source.json','previousSource':previous['source'],'tool':'tools/equipment-detail-compact.py'})
    verify()
def verify():
    if read(ACTIVE)['revision']=='equipment-detail-padding-20261114':
        runpy.run_path(str(ROOT/'tools/equipment-detail-padding.py'))['verify']();return
    reg=read(ART/'source.json');before=read(ART/'before-assets.json');now=inventory();own=set(FILES+ADDED)
    assert read(ACTIVE)['revision']==REV
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    assert sha(ROOT/RESOURCE/'reference.png')==sha(ART/'selected/reference.png')==reg['selectedSha256']
    for rel,h in before.items():
        if rel.endswith('.png'):assert now[rel]==h,'Existing PNG changed: '+rel
    for rel in ['assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts','assets/scripts/PopupPresentation.ts']:
        assert sha(ROOT/rel)==sha(ART/'before'/rel),'Shared shell must remain unchanged: '+rel
    save(REPORT/'scope.json',{'status':'pass','ownChanged':FILES,'ownAdded':ADDED,'ownDeleted':[],
        'otherChangedPreserved':{p:now[p] for p in before if p in now and before[p]!=now[p] and p not in own},
        'concurrentAddedPreserved':[p for p in now if p not in before and p not in own],'concurrentDeleted':[p for p in before if p not in now],
        'allExistingPngsUnchanged':True,'sharedShellUnchanged':True})
    print('PASS selected compact reference, registered sources, all existing PNGs and shared shell unchanged')
def compiled():
    if read(ACTIVE)['revision']=='equipment-detail-padding-20261114':
        runpy.run_path(str(ROOT/'tools/equipment-detail-padding.py'))['compiled']();return
    compiled_current()
def compiled_current():
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',ROOT/'build/web-desktop'));sources={};code={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
        if any(Path(n).name=='EquipmentDetailFaithful.ts' for n in d.get('sources',[])):code[p.with_suffix('').relative_to(build).as_posix()]=sha(p.with_suffix(''))
    checked=[]
    for rel in [p for p in FILES+ADDED if p.endswith('.ts')]+['assets/scripts/ModalTemplate.ts','assets/scripts/MapSelection.ts','assets/scripts/PopupManager.ts','assets/scripts/PopupPresentation.ts','assets/scripts/PopupSkin.ts','assets/scripts/BackpackIconLayout.ts']:
        assert sources[Path(rel).name]==(ROOT/rel).read_text(encoding='utf-8-sig').replace('\r\n','\n'),rel;checked.append(rel)
    natives=[];native_files=[p for p in (build/'assets/resources/native').rglob('*') if p.is_file()]
    gear=read(ROOT/'assets/resources/data/backpack-catalog.json')['items']+read(ROOT/'assets/resources/data/recovery-stones.json')['items']
    pngs=[RESOURCE+'/reference.png','assets/resources/art/equipment-detail-pixel-faithful-20261113/reference-atlas.png','assets/resources/art/scene-modal-template-topheroes-20261113/panel.png','assets/resources/art/scene-modal-template-topheroes-20261113/close.png']+['assets/resources/'+i['texture']+'.png' for i in gear]
    for rel in pngs+['assets/resources/art/equipment-detail-pixel-faithful-20261113/detail-bold.otf']:
        u=read(str(ROOT/rel)+'.meta')['uuid'];matches=[p for p in native_files if p.name.startswith(u) or u in str(p.parent)]
        good=[p for p in matches if sha(p)==sha(ROOT/rel)];assert len(good)==1,rel
        natives.append({'source':rel,'compiled':good[0].relative_to(build).as_posix(),'sha256':sha(good[0])})
    def contains(v,e):return v==e or (isinstance(v,list) and any(contains(x,e) for x in v)) or (isinstance(v,dict) and any(contains(x,e) for x in v.values()))
    jsons=[]
    for rel in [DATA,'assets/resources/data/backpack-catalog.json','assets/resources/data/recovery-stones.json']:
        u=read(str(ROOT/rel)+'.meta')['uuid'];matches=[p for p in (build/'assets/resources/import').rglob(u+'*.json') if contains(read(p),read(ROOT/rel))];assert len(matches)==1,rel
        jsons.append({'source':rel,'compiled':matches[0].relative_to(build).as_posix(),'sha256':sha(matches[0])})
    save(REPORT/('compiled-stable.json' if os.environ.get('PROJECT_BUILD_ROOT') else 'compiled-primary.json'),{'status':'pass','build':str(build),'completeSources':checked,'code':code,'natives':natives,'jsons':jsons})
    print('PASS',len(checked),'complete source mappings,',len(natives),'original PNG/font resources and three complete JsonAssets')
def http_verify():
    if read(ACTIVE)['revision']=='equipment-detail-padding-20261114':
        runpy.run_path(str(ROOT/'tools/equipment-detail-padding.py'))['http_verify']();return
    http_verify_current()
def http_verify_current():
    import urllib.request
    checks=[]
    for port,filename in [(9400,'compiled-primary.json'),(9539,'compiled-stable.json')]:
        d=read(REPORT/filename)
        for rel,h in list(d['code'].items())+[(r['compiled'],r['sha256']) for r in d['natives']+d['jsons']]:
            url='http://127.0.0.1:'+str(port)+'/'+rel;assert hashlib.sha256(urllib.request.urlopen(url,timeout=20).read()).hexdigest()==h,url;checks.append({'url':url,'sha256':h})
    save(REPORT/'http.json',{'status':'pass','checks':checks});print('PASS',len(checks),'HTTP code/native/JSON identities')
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

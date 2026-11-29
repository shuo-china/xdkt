"""Record the selected third detail design and its shared-modal installation."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='equipment-detail-pixel-faithful-20261113'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
DATA='assets/resources/data/equipment-detail-faithful.json'
FILES=['assets/scripts/EquipmentDetailFaithful.ts',DATA]
RESOURCE='assets/resources/art/'+REV
ADDED=[RESOURCE+'.meta',RESOURCE+'/reference-atlas.png',RESOURCE+'/reference-atlas.png.meta',RESOURCE+'/detail-bold.otf',RESOURCE+'/detail-bold.otf.meta']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}

def prepare():
    assert not ART.exists(),'Never overwrite the immutable baseline'
    ART.mkdir(parents=True);REPORT.mkdir(parents=True)
    save(ART/'before-assets.json',inventory())
    for rel in FILES+['resource-manifest.json','design-qa.md','art-source/ui/equipment-detail-active.json',
        'art-source/ui/modal-template-active.json','assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts']:
        source=ROOT/rel
        if source.exists():
            target=ART/'before'/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
    for n in ['displayed-3.png','design-manifest.json','prompts.txt']:
        source=ROOT.parent/'outputs/equipment-detail-three-styles-20261113'/n
        target=ART/'selected'/n;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
    print('Prepared immutable asset, code, active-source and selected-image baseline')

def install():
    metadata=runpy.run_path(str(ROOT/'tools/equipment-detail-faithful.py'))['metadata']
    target=ROOT/RESOURCE/'reference-atlas.png';target.parent.mkdir(parents=True,exist_ok=True)
    source=ART/'selected/displayed-3.png'
    if target.exists():assert sha(target)==sha(source)
    else:shutil.copy2(source,target)
    metadata(target.parent,'directory');metadata(target,'image')
    font=next((ROOT.parent/'Top-Heroes-Original/resources/fonts').rglob('SourceHanSansSC-Bold_*.otf'))
    dest=ROOT/RESOURCE/'detail-bold.otf'
    if dest.exists():assert sha(dest)==sha(font)
    else:shutil.copy2(font,dest)
    master=ART/'references'/font.name;master.parent.mkdir(parents=True,exist_ok=True)
    if not master.exists():shutil.copy2(font,master)
    font_meta=Path(str(dest)+'.meta')
    if not font_meta.exists():
        import uuid
        m=read(ROOT/'assets/resources/art/pickup-original/font.ttf.meta');m['uuid']=str(uuid.uuid4());save(font_meta,m)
    save(ART/'atlas-extraction.json',{'source':'selected/displayed-3.png','sha256':sha(source),'mode':'Original reference PNG bytes; SpriteFrame rectangles only. No generated replacement art.','frameRects':read(ROOT/DATA)['frames'],'fontSource':str(font),'fontSha256':sha(font)})
    print('Installed exact original reference atlas and bold font; no image generation')

def register():
    prior=read(ART/'before/art-source/ui/equipment-detail-active.json')
    current=read(ACTIVE);assert current['revision'] in [prior['revision'],REV],'Protect a later detail revision'
    parent=read(ROOT/prior['source']);receipts=list(parent['receipts'])
    for runtime,master in [(RESOURCE+'/detail-bold.otf','art-source/ui/'+REV+'/references/'+next((ART/'references').glob('*.otf')).name),(RESOURCE+'/reference-atlas.png','art-source/ui/'+REV+'/selected/displayed-3.png')]:
        receipts.append({'runtime':runtime,'master':master,'sha256':sha(ROOT/runtime),'originalBytes':True})
    source={'revision':REV,'parent':prior,'selectedImage':'selected/displayed-3.png','selectedImageSha256':sha(ART/'selected/displayed-3.png'),
        'requestedOverrides':['Remove selected-design title/header and top-right X','Mount content in the existing public modal','Keep the public modal return control','Reproduce the interior in reference-pixel coordinates','Center the detail shell at 84 percent of canvas width rather than stretching it edge to edge','Detail hero illustration follows the selected reference rather than the shared inventory-cell size'],
        'generation':{'builtInCalls':0,'apiCalls':0,'cliCalls':0,'purpose':'Exact original reference SpriteFrame slices; no regenerated replacements'},
        'receipts':receipts,'runtime':{p:sha(ROOT/p) for p in FILES+ADDED},
        'rules':'Render authoritative current attributes; split only validated exceptional receipts; requiredLevel is display-only and missing values stay unconfigured. No catalog, combat or economy change.',
        'modalTemplateSource':read(ROOT/'art-source/ui/modal-template-active.json')['source']}
    save(ART/'source.json',source)
    for rel in FILES+ADDED:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    manifest=read(ROOT/'resource-manifest.json');records={r['path']:r for r in manifest['resources']}
    for rel in [DATA]+ADDED:
        master=ART/'runtime'/rel if rel==DATA else next((ROOT/r['master'] for r in receipts if r['runtime']==rel),None)
        records[rel]={'path':rel,'sha256':sha(ROOT/rel),'source':master.as_posix() if master else None,'sourceSha256':sha(master) if master else None}
    manifest['resources']=[records[k] for k in sorted(records)];manifest['resourceCount']=len(records)
    save(ROOT/'resource-manifest.json',manifest)
    save(ACTIVE,{**current,'revision':REV,'appearanceRevision':REV,'source':'art-source/ui/'+REV+'/source.json','tool':'tools/equipment-detail-exact.py',
        'previousSource':prior['source'],'modalTemplateSource':source['modalTemplateSource']})
    verify()

def verify():
    if read(ACTIVE)['revision'] in ['equipment-detail-compact-autoheight-20261113','equipment-detail-padding-20261114']:
        runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'))['verify']();return
    reg=read(ART/'source.json');before=read(ART/'before-assets.json');now=inventory()
    assert read(ACTIVE)['revision']==REV
    manifest={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    for rel in [DATA]+ADDED:assert manifest[rel]['sha256']==sha(ROOT/rel),'Detail manifest entry changed: '+rel
    for rel,h in reg['runtime'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    for r in reg['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r['runtime']
    own=set(FILES+ADDED);changed=[p for p in before if p in now and before[p]!=now[p]]
    assert all(p in changed for p in FILES),changed
    external=read(ART/'preserved-concurrent-png.json')['files'] if (ART/'preserved-concurrent-png.json').exists() else []
    external_png={r['path']:r['after'] for r in external}
    paper_source=read(ROOT/'art-source/ui/modal-template-active.json').get('paperColorSource')
    paper_runtime=read(ROOT/paper_source)['runtime'] if paper_source=='art-source/ui/public-modal-paper-direct-20261113/registration.json' else {}
    changed_png=[p for p in changed if p.endswith('.png')]
    assert all(external_png.get(p)==now[p] or paper_runtime.get(p)==now[p] for p in changed_png),'An existing PNG changed outside an explicit source receipt'
    for rel in ['assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts']:
        if sha(ROOT/rel)!=sha(ART/'before'/rel):
            paper=read(ROOT/'art-source/ui/modal-template-active.json').get('paperColorSource')
            assert paper in ['art-source/ui/public-modal-paper-peach-20261113/registration.json','art-source/ui/public-modal-paper-direct-20261113/registration.json'] and read(ROOT/paper)['runtime'].get(rel)==sha(ROOT/rel),'Unregistered public modal change: '+rel
    definition=read(ROOT/DATA)
    for key,f in definition['frames'].items():
        texture=ROOT/'assets/resources'/(definition['textures'][f['texture']].removesuffix('/texture')+'.png')
        tw,th=Image.open(texture).size;x,y,w,h=f['rect']
        assert 0<=x<x+w<=tw and 0<=y<y+h<=th,key
    panel=(ROOT/'assets/scripts/EquipmentDetailFaithful.ts').read_text(encoding='utf-8')
    assert "title:''" in panel and '装备详情' not in panel and 'DetailInfoButton' not in panel
    result={'status':'pass','ownChanged':FILES,'ownAdded':ADDED,'ownDeleted':[],
        'concurrentChanged':{p:now[p] for p in changed if p not in own},
        'concurrentAdded':[p for p in now if p not in before and p not in own],
        'concurrentDeleted':[p for p in before if p not in now],
        'existingPngChangesByThisTask':[],'concurrentPngChangesPreserved':external,
        'publicModalFrameGeometryPreserved':True,'publicPaperColorSource':paper_source,'separatelyAuthorizedPaperPngChange':paper_runtime.get('assets/resources/art/scene-modal-template-topheroes-20261113/panel.png')}
    save(REPORT/'scope.json',result);print('PASS selected detail source, source art, public modal, frame bounds and existing PNG identities')

def compiled():
    if read(ACTIVE)['revision'] in ['equipment-detail-compact-autoheight-20261113','equipment-detail-padding-20261114']:
        runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'))['compiled']();return
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')))
    sources={};code={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:
                base=Path(name).name;sources[base]=content.replace('\r\n','\n')
                if base in [Path(f).name for f in FILES if f.endswith('.ts')]+['ModalTemplate.ts','PopupPresentation.ts','PopupSkin.ts','EquipmentViews.ts','EquipmentDetailModel.ts','PopupManager.ts','BackpackIconLayout.ts','MapSelection.ts']:
                    js=Path(str(p)[:-4]);code[js.relative_to(build).as_posix()]=sha(js)
    checked=[]
    for rel in [p for p in FILES if p.endswith('.ts')]+['assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts','assets/scripts/PopupSkin.ts','assets/scripts/EquipmentViews.ts','assets/scripts/EquipmentDetailModel.ts','assets/scripts/PopupManager.ts','assets/scripts/BackpackIconLayout.ts','assets/scripts/MapSelection.ts']:
        assert sources[Path(rel).name]==(ROOT/rel).read_text(encoding='utf-8-sig').replace('\r\n','\n'),rel
        checked.append(rel)
    pngs=[]
    receipt=read(ART/'source.json')['receipts'][-1]
    for rel in [receipt['runtime'],'assets/resources/art/scene-modal-template-topheroes-20261113/panel.png','assets/resources/art/scene-modal-template-topheroes-20261113/close.png']:
        uid=read(str(ROOT/rel)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'*.png'))
        assert len(matches)==1 and sha(matches[0])==sha(ROOT/rel),rel
        pngs.append({'source':rel,'compiled':matches[0].relative_to(build).as_posix(),'sha256':sha(matches[0])})
    def contains(tree,expected):
        if tree==expected:return True
        if isinstance(tree,list):return any(contains(x,expected) for x in tree)
        if isinstance(tree,dict):return any(contains(x,expected) for x in tree.values())
        return False
    jsons=[]
    for rel in [DATA,'assets/resources/data/backpack-catalog.json','assets/resources/data/recovery-stones.json']:
        uid=read(str(ROOT/rel)+'.meta')['uuid'];expected=read(ROOT/rel)
        found=[p for p in (build/'assets/resources/import').rglob(uid+'*.json') if contains(read(p),expected)]
        assert len(found)==1,'Complete JsonAsset differs: '+rel
        jsons.append({'source':rel,'compiled':found[0].relative_to(build).as_posix(),'sha256':sha(found[0])})
    equipment=read(ROOT/'assets/resources/data/backpack-catalog.json')['items']+read(ROOT/'assets/resources/data/recovery-stones.json')['items']
    gear=[]
    for item in equipment:
        rel='assets/resources/'+item['texture']+'.png';uid=read(str(ROOT/rel)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'*.png'))
        assert len(matches)==1 and sha(matches[0])==sha(ROOT/rel),rel
        gear.append({'source':rel,'compiled':matches[0].relative_to(build).as_posix(),'sha256':sha(matches[0])})
    rel=RESOURCE+'/detail-bold.otf';uid=read(str(ROOT/rel)+'.meta')['uuid']
    font_files=[p for p in (build/'assets/resources/native').rglob('*') if p.is_file() and uid in str(p)]
    assert len(font_files)==1 and sha(font_files[0])==sha(ROOT/rel),'Compiled bold font differs'
    font={'source':rel,'compiled':font_files[0].relative_to(build).as_posix(),'sha256':sha(font_files[0])}
    result={'status':'pass','build':str(build),'completeSources':checked,'code':code,'pngs':pngs,'equipmentPngs':gear,'font':font,'jsons':jsons,'detailFrameJsonCompiled':True}
    save(REPORT/('compiled-stable.json' if os.environ.get('PROJECT_BUILD_ROOT') else 'compiled-primary.json'),result)
    print('PASS',len(checked),'complete TS mappings, original atlas/font, 71 equipment PNGs and three full JsonAssets')

def snapshot():
    target=OUT/(sys.argv[2] if len(sys.argv)>2 else 'build-final');assert not target.exists(),'Never overwrite a frozen build'
    shutil.copytree(ROOT/'build/web-desktop',target)
    save(REPORT/'stable-build.json',{'path':str(target),'port':9539})
    os.environ['PROJECT_BUILD_ROOT']=str(target);compiled()

def http_verify():
    if read(ACTIVE)['revision'] in ['equipment-detail-compact-autoheight-20261113','equipment-detail-padding-20261114']:
        runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'))['http_verify']();return
    import urllib.request
    rows=[]
    for port,file in [(9400,'compiled-primary.json'),(read(REPORT/'stable-build.json')['port'],'compiled-stable.json')]:
        proof=read(REPORT/file)
        for rel,h in list(proof['code'].items())+[(r['compiled'],r['sha256']) for r in proof['pngs']+proof['equipmentPngs']+proof['jsons']+[proof['font']]]:
            url='http://127.0.0.1:'+str(port)+'/'+rel
            assert hashlib.sha256(urllib.request.urlopen(url,timeout=20).read()).hexdigest()==h,url
            rows.append({'url':url,'sha256':h})
    save(REPORT/'http.json',{'status':'pass','checks':rows});print('PASS',len(rows),'live code and original PNG HTTP identities')

if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if read(ACTIVE)['revision'] in ['equipment-detail-compact-autoheight-20261113','equipment-detail-padding-20261114']:
        assert cmd in ['verify','compiled','http_verify','scope'],'Protect current compact detail; use equipment-detail-compact.py'
    assert cmd in ['prepare','install','register','verify','compiled','snapshot','http_verify','scope']
    globals()['verify' if cmd=='scope' else cmd]()

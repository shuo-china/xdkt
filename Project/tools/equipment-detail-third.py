"""Record the selected third detail design and its shared-modal installation."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='equipment-detail-third-installed-20261113'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
DATA='assets/resources/data/equipment-detail-faithful.json'
FILES=['assets/scripts/'+n+'.ts' for n in ['EquipmentDetailFaithful','EquipmentDetailModel','PopupManager']]+[DATA]
RESOURCE='assets/resources/art/'+REV
ADDED=[RESOURCE+'.meta',RESOURCE+'/detail-elements.png',RESOURCE+'/detail-elements.png.meta']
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
    source=OUT/'creation/detail-elements-generated.png'
    target=ROOT/RESOURCE/'detail-elements.png';target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists():assert sha(target)==sha(source),'Refuse to replace installed art'
    else:shutil.copy2(source,target)
    metadata=runpy.run_path(str(ROOT/'tools/equipment-detail-faithful.py'))['metadata']
    metadata(target.parent,'directory');metadata(target,'image')
    for name in ['detail-elements-generated.png','detail-elements-prompt.txt','detail-elements-receipt.json']:
        source=OUT/'creation'/name
        if source.exists():
            dest=ART/'creation'/name;dest.parent.mkdir(parents=True,exist_ok=True)
            if dest.exists():assert sha(dest)==sha(source)
            else:shutil.copy2(source,dest)
    print('Installed one generated RGBA material sheet without altering original bytes')

def register():
    prior=read(ART/'before/art-source/ui/equipment-detail-active.json')
    current=read(ACTIVE);assert current['revision'] in [prior['revision'],REV],'Protect a later detail revision'
    parent=read(ROOT/prior['source']);receipts=list(parent['receipts'])
    runtime=RESOURCE+'/detail-elements.png';master='art-source/ui/'+REV+'/creation/detail-elements-generated.png'
    receipts.append({'runtime':runtime,'master':master,'sha256':sha(ROOT/runtime),'originalBytes':True})
    source={'revision':REV,'parent':prior,'selectedImage':'selected/displayed-3.png','selectedImageSha256':sha(ART/'selected/displayed-3.png'),
        'requestedOverrides':['Remove selected-design title/header and top-right X','Mount content in the existing public modal','Keep the public modal return control'],
        'generation':{'builtInCalls':1,'apiCalls':0,'cliCalls':0,'purpose':'Text-free attribute-row background and section accent only'},
        'receipts':receipts,'runtime':{p:sha(ROOT/p) for p in FILES+ADDED},
        'rules':'Render authoritative current attributes; split only validated exceptional receipts; requiredLevel is display-only and missing values stay unconfigured. No catalog, combat or economy change.',
        'modalTemplateSource':read(ROOT/'art-source/ui/modal-template-active.json')['source']}
    save(ART/'source.json',source)
    for rel in FILES+ADDED:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    manifest=read(ROOT/'resource-manifest.json');records={r['path']:r for r in manifest['resources']}
    for rel in [DATA]+ADDED:
        master=ART/'runtime'/rel if rel==DATA else ROOT/source['receipts'][-1]['master'] if rel.endswith('.png') else None
        records[rel]={'path':rel,'sha256':sha(ROOT/rel),'source':master.as_posix() if master else None,'sourceSha256':sha(master) if master else None}
    manifest['resources']=[records[k] for k in sorted(records)];manifest['resourceCount']=len(records)
    save(ROOT/'resource-manifest.json',manifest)
    save(ACTIVE,{**current,'revision':REV,'appearanceRevision':REV,'source':'art-source/ui/'+REV+'/source.json','tool':'tools/equipment-detail-third.py',
        'previousSource':prior['source'],'modalTemplateSource':source['modalTemplateSource']})
    verify()

def verify():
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
    changed_png=[p for p in changed if p.endswith('.png')]
    assert all(external_png.get(p)==now[p] for p in changed_png),'An existing PNG changed outside the explicit concurrent receipt'
    for rel in ['assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts']:
        assert sha(ROOT/rel)==sha(ART/'before'/rel),'Public modal changed: '+rel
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
        'publicModalCodeAndPixelsPreserved':True}
    save(REPORT/'scope.json',result);print('PASS selected detail source, source art, public modal, frame bounds and existing PNG identities')

def compiled():
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')))
    sources={};code={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if content is not None:
                base=Path(name).name;sources[base]=content.replace('\r\n','\n')
                if base in [Path(f).name for f in FILES if f.endswith('.ts')]+['ModalTemplate.ts','PopupPresentation.ts','PopupSkin.ts','EquipmentViews.ts']:
                    js=Path(str(p)[:-4]);code[js.relative_to(build).as_posix()]=sha(js)
    checked=[]
    for rel in FILES[:3]+['assets/scripts/ModalTemplate.ts','assets/scripts/PopupPresentation.ts','assets/scripts/PopupSkin.ts','assets/scripts/EquipmentViews.ts']:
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
    result={'status':'pass','build':str(build),'completeSources':checked,'code':code,'pngs':pngs,'equipmentPngs':gear,'jsons':jsons,'detailFrameJsonCompiled':True}
    save(REPORT/('compiled-stable.json' if os.environ.get('PROJECT_BUILD_ROOT') else 'compiled-primary.json'),result)
    print('PASS seven complete TS mappings, material/public modal PNGs and current frame JSON')

def snapshot():
    target=OUT/'build-final';assert not target.exists(),'Never overwrite a frozen build'
    shutil.copytree(ROOT/'build/web-desktop',target)
    save(REPORT/'stable-build.json',{'path':str(target),'port':9538})
    os.environ['PROJECT_BUILD_ROOT']=str(target);compiled()

def http_verify():
    import urllib.request
    rows=[]
    for port,file in [(9400,'compiled-primary.json'),(read(REPORT/'stable-build.json')['port'],'compiled-stable.json')]:
        proof=read(REPORT/file)
        for rel,h in list(proof['code'].items())+[(r['compiled'],r['sha256']) for r in proof['pngs']+proof['equipmentPngs']+proof['jsons']]:
            url='http://127.0.0.1:'+str(port)+'/'+rel
            assert hashlib.sha256(urllib.request.urlopen(url,timeout=20).read()).hexdigest()==h,url
            rows.append({'url':url,'sha256':h})
    save(REPORT/'http.json',{'status':'pass','checks':rows});print('PASS',len(rows),'live code and original PNG HTTP identities')

if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if ACTIVE.exists() and read(ACTIVE).get('revision')=='equipment-detail-pixel-faithful-20261113':
        assert cmd in ['verify','compiled','http_verify','scope'],'Protect the pixel-faithful detail revision; use equipment-detail-exact.py'
        runpy.run_path(str(ROOT/'tools/equipment-detail-exact.py'))['verify' if cmd=='scope' else cmd]()
        sys.exit(0)
    assert cmd in ['prepare','install','register','verify','compiled','snapshot','http_verify','scope']
    globals()['verify' if cmd=='scope' else cmd]()

"""Character content inside the existing public modal, with only a live LV heading."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='character-detail-public-modal-20261113'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
ACTIVE=ROOT/'art-source/ui/character-panel-active.json'
DATA='assets/resources/data/character-detail-public.json'
RESOURCE='assets/resources/art/'+REV
FILES=['assets/scripts/'+n+'.ts' for n in ['CharacterPanelFaithful','PopupSkin','PopupManager']]
ADDED=[DATA,DATA+'.meta',RESOURCE+'.meta',RESOURCE+'/stat-icons.png',RESOURCE+'/stat-icons.png.meta']
PROTECTED=['assets/scripts/'+n+'.ts' for n in ['CharacterStats','CharacterAttributes','EquipmentViews','ReferencePopup','BottomNavigation','Battle','PopupPresentation','ModalTemplate','EconomyStore','WarriorProgression','ProjectUIState']]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def install():
    assert (ART/'before-assets.json').exists(),'Capture the immutable baseline first'
    metadata=runpy.run_path(str(ROOT/'tools/equipment-detail-faithful.py'))['metadata']
    source=OUT/'creation/stat-icons-generated.png';target=ROOT/RESOURCE/'stat-icons.png'
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists():assert sha(target)==sha(source),'Do not overwrite another installed asset'
    else:shutil.copy2(source,target)
    assert Image.open(target).mode=='RGBA'
    metadata(target.parent,'directory');metadata(target,'image')
    for name in ['stat-icons-generated.png','stat-icons-prompt.txt','stat-icons-receipt.json','public-modal-mock-prompt.txt']:
        dest=ART/'creation'/name;dest.parent.mkdir(parents=True,exist_ok=True)
        if dest.exists():assert sha(dest)==sha(OUT/'creation'/name)
        else:shutil.copy2(OUT/'creation'/name,dest)
    definition={'revision':REV,'frames':{'scene':{'texture':'scene','rect':[24,345,804,513]}}}
    for row in read(OUT/'creation/stat-icons-receipt.json')['icons']:
        definition['frames'][row['key']]={'texture':'icons','rect':row['recommendedCropRect']}
    if (ROOT/DATA).exists():assert read(ROOT/DATA)['revision']==REV and DATA not in read(ART/'before-assets.json')
    save(ROOT/DATA,definition);metadata(ROOT/DATA,'json')
    dest=ART/'selected/revised-design.png';dest.parent.mkdir(parents=True,exist_ok=True)
    if dest.exists():assert sha(dest)==sha(OUT/'revised-design.png')
    else:shutil.copy2(OUT/'revised-design.png',dest)
    print('PASS: one raw transparent icon sheet; retained original scene; shared public frame unchanged')

def register():
    prior=read(ART/'before/art-source/ui/character-panel-active.json');active=read(ACTIVE)
    assert active.get('appearanceRevision') in [prior.get('appearanceRevision'),REV],'Protect a later appearance revision'
    baseline=read(ART/'before-assets.json')
    for rel in PROTECTED:
        dest=ART/'before'/rel
        if not dest.exists():
            assert sha(ROOT/rel)==baseline[rel],'Cannot reconstruct a changed original source'
            dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    runtime={p:sha(ROOT/p) for p in FILES+ADDED}
    source={'revision':REV,'selectedImage':'selected/revised-design.png','selectedSha256':sha(ART/'selected/revised-design.png'),
        'parent':prior,'runtimeSourceSha256':{p:runtime[p] for p in FILES},'runtime':runtime,
        'protected':{p:sha(ART/'before'/p) for p in PROTECTED},
        'concurrentPreserved':{p:sha(ROOT/p) for p in PROTECTED if p=='assets/scripts/ModalTemplate.ts' and sha(ROOT/p)!=sha(ART/'before'/p)},
        'generation':{'builtInCalls':2,'cliCalls':0,'apiCalls':0,'purpose':'One revised public-modal concept, one transparent 8-icon sheet; existing generated courtyard reused'},
        'receipts':[{'runtime':RESOURCE+'/stat-icons.png','master':'art-source/ui/'+REV+'/creation/stat-icons-generated.png','sha256':sha(ROOT/RESOURCE/'stat-icons.png'),'originalBytes':True}],
        'dataPolicy':'Visible identity is LV only; no character title/class. All level/experience/8 values come from existing CharacterStats. Avatar is the existing CharacterPreview bound to current actual hero, outfit, weapon and back accessory. Existing combat, economy, saves, item data and bottom navigation are unchanged.'}
    source['receipts']=read(ROOT/prior['appearanceSource'])['receipts']+source['receipts']
    source['publicModalSource']=read(ROOT/'art-source/ui/modal-template-active.json')
    source['publicModalSha256']=sha(ROOT/'assets/scripts/ModalTemplate.ts')
    source['requestedOverrides']=['Use the existing shared public modal','Remove 人物 and 战士 headings; show real LV only','Reduce interior artwork size and retain legible 14px minimum text']
    source['geometryRevision']='character-detail-public-narrow-auto-20261113'
    source['geometry']={'maximumWidthFraction':.76,'previousWidthFractions':[.84,.72],'height':'70 + rendered content height + 40, capped by viewport assembly including the common close control','minimumTextCssPx':14,'adjustmentBefore':'adjustments/narrow-auto-before','latestOverride':'User asked to widen slightly after the 72% preview; use 76% and retain automatic height'}
    shared=['assets/resources/art/character-detail-first-installed-20261113/character-clean.png','assets/resources/art/scene-modal-template-topheroes-20261113/panel.png','assets/resources/art/scene-modal-template-topheroes-20261113/close.png']
    source['sharedOriginalAssets']={p:baseline[p] for rel in shared for p in [rel,rel+'.meta']}
    save(ART/'source.json',source)
    for rel,h in source['concurrentPreserved'].items():
        dest=ART/'concurrent'/h/rel;dest.parent.mkdir(parents=True,exist_ok=True)
        if not dest.exists():shutil.copy2(ROOT/rel,dest)
    for rel in FILES+ADDED:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    save(ACTIVE,{**prior,'appearanceRevision':REV,'appearanceSource':'art-source/ui/'+REV+'/source.json','appearanceTool':'tools/character-detail-public.py'})
    manifest=read(ROOT/'resource-manifest.json');records={r['path']:r for r in manifest['resources']}
    for rel in ADDED:
        entry={'path':rel,'sha256':sha(ROOT/rel),'source':None,'sourceSha256':None}
        if rel.endswith('.png'):entry.update(source=str(ART/'creation/stat-icons-generated.png').replace('\\','/'),sourceSha256=entry['sha256'])
        records[rel]=entry
    manifest['resources']=[records[p] for p in sorted(records)];manifest['resourceCount']=len(records)
    manifest['characterPublicModalSource']='art-source/ui/'+REV+'/source.json';save(ROOT/'resource-manifest.json',manifest)
    verify()

def verify():
    source=read(ART/'source.json');active=read(ACTIVE)
    assert active['appearanceRevision']==REV and active['source']==source['parent']['source'],'Keep the existing rules authority'
    assert sha(ART/'selected/revised-design.png')==source['selectedSha256']
    for rel,h in source['runtime'].items():assert sha(ROOT/rel)==sha(ART/'runtime'/rel)==h,rel
    for rel,h in source['protected'].items():assert sha(ROOT/rel)==source.get('concurrentPreserved',{}).get(rel,h),'Protected behavior changed: '+rel
    for r in source['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256']
    for rel,h in source.get('sharedOriginalAssets',{}).items():assert sha(ROOT/rel)==h,'Shared scene/frame bytes changed: '+rel
    baseline=read(ART/'before-assets.json');current={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed=[p for p in baseline if current.get(p)!=baseline[p]]
    added=[p for p in current if p not in baseline]
    other=[p for p in changed+added if p not in FILES+ADDED]
    scope={'baseline':len(baseline),'current':len(current),'changed':changed,'added':added,'deleted':[p for p in baseline if p not in current],'otherConcurrentChanges':other}
    assert not scope['deleted'],'Runtime deletion is not part of this task'
    save(REPORT/'scope.json',scope)
    print('PASS: selected design + exact runtime/provenance; protected rules/nav/avatar code; own changes',len([p for p in changed if p in FILES]),'added',len([p for p in added if p in ADDED]),'concurrent',len(other))

def compiled():
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')))
    source=read(ART/'source.json');contents={};jsons={};pngs={}
    for p in (build/'assets').rglob('*.js.map'):
        data=read(p)
        for path,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:contents[path.replace('\\','/')]=content.replace('\r\n','\n')
    checked=[]
    for rel in FILES+PROTECTED:
        values=[v for k,v in contents.items() if k.endswith('/'+rel) or k==rel]
        assert values and all(v==(ROOT/rel).read_text(encoding='utf-8').replace('\r\n','\n') for v in values),'Compiled source mismatch: '+rel
        checked.append(rel)
    png=ROOT/RESOURCE/'stat-icons.png';uid=read(str(png)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'.png'))
    assert matches and all(sha(p)==sha(png) for p in matches)
    urls={RESOURCE+'/stat-icons.png':['/'+p.relative_to(build).as_posix() for p in matches]}
    for rel in ['assets/resources/art/character-detail-first-installed-20261113/character-clean.png','assets/resources/art/scene-modal-template-topheroes-20261113/panel.png','assets/resources/art/scene-modal-template-topheroes-20261113/close.png']:
        png=ROOT/rel;uid=read(str(png)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'.png'))
        assert matches and all(sha(p)==sha(png) for p in matches),'Shared compiled image mismatch: '+rel
        urls[rel]=['/'+p.relative_to(build).as_posix() for p in matches]
    equipment=read(ROOT/'assets/resources/data/backpack-catalog.json')['items']+read(ROOT/'assets/resources/data/recovery-stones.json')['items']
    for item in equipment:
        rel='assets/resources/'+item['texture']+'.png';png=ROOT/rel
        uid=read(str(png)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'.png'))
        assert matches and all(sha(p)==sha(png) for p in matches),'Compiled equipment image mismatch: '+rel
        urls[rel]=['/'+p.relative_to(build).as_posix() for p in matches]
    def contains(value,expected):
        if value==expected:return True
        if isinstance(value,list):return any(contains(v,expected) for v in value)
        if isinstance(value,dict):return any(contains(v,expected) for v in value.values())
        return False
    for rel in [DATA,'assets/resources/data/character-detail-first.json','assets/resources/data/backpack-catalog.json','assets/resources/data/character-panel-faithful.json','assets/resources/data/character-stats-compact.json']:
        uid=read(str(ROOT/rel)+'.meta')['uuid'];matches=list((build/'assets').rglob(uid+'.json'))
        assert matches,'Missing compiled JSON: '+rel
        expected=read(ROOT/rel)
        for p in matches:assert contains(read(p),expected),'Compiled JSON mismatch: '+rel
        urls[rel]=['/'+p.relative_to(build).as_posix() for p in matches]
    proof={'build':str(build),'pngSha256':sha(png),'completeSourceMaps':checked,'compiledResources':urls}
    save(REPORT/('compiled-primary.json' if build==ROOT/'build/web-desktop' else 'compiled-stable.json'),proof)
    print('PASS: complete compiled source maps',len(checked),'raw new PNG +',len(equipment),'equipment PNG and 5 complete JSON assets')

def snapshot():
    target=OUT/os.environ.get('CHARACTER_BUILD_NAME','build-final');assert not target.exists(),'Never overwrite the frozen build'
    shutil.copytree(ROOT/'build/web-desktop',target)
    save(REPORT/'stable-build.json',{'path':str(target),'port':9573})
    os.environ['PROJECT_BUILD_ROOT']=str(target);compiled()

def http_verify():
    import urllib.request
    rows=[]
    for port,proofname in [(9400,'compiled-primary.json'),(9573,'compiled-stable.json')]:
        proof=read(REPORT/proofname);build=Path(proof['build'])
        for rel,paths in proof['compiledResources'].items():
            for path in paths:
                body=urllib.request.urlopen('http://127.0.0.1:'+str(port)+path).read()
                assert hashlib.sha256(body).hexdigest()==sha(build/path.lstrip('/')),(port,rel)
                rows.append({'port':port,'resource':rel,'url':path,'sha256':hashlib.sha256(body).hexdigest()})
    save(REPORT/'http-validation.json',rows);print('PASS:',len(rows),'actual HTTP asset responses match frozen builds')

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()

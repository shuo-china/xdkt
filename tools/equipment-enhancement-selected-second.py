"""Receipts for displayed option 2; never replace concurrent runtime or old PNGs."""
from pathlib import Path
import hashlib,json,shutil,sys,urllib.request
ROOT=Path(__file__).resolve().parents[1]
REV='equipment-enhancement-selected-second-20261115'
ART=ROOT/'art-source/ui'/REV; REPORT=ROOT/'reports'/REV
OWN=['assets/scripts/EquipmentEnhancementPanel.ts','assets/scripts/EquipmentEnhancementAssets.ts']
ASSET='assets/resources/art/'+REV
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def record():
    assert not (ART/'registration.json').exists(),'Never overwrite an accepted registration'
    own=OWN+[ASSET+'.meta']+[p.relative_to(ROOT).as_posix() for p in (ROOT/ASSET).glob('*') if p.is_file()]
    for rel in own:
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dst)
    prior=read(ART/'before/art-source/ui/equipment-enhancement-active.json')
    save(ART/'registration.json',{'revision':REV,'selectedDesign':{'displayedOrder':2,'file':'selected-displayed-2.png','sha256':sha(ART/'selected-displayed-2.png')},
      'previousSource':prior,'runtime':{p:sha(ROOT/p) for p in own},'generationCalls':0,'apiCalls':0,'cliCalls':0,
      'sharedModal':{'sha256':sha(ROOT/'assets/scripts/ModalTemplate.ts'),'source':read(ROOT/'art-source/ui/modal-template-active.json'),'unchangedByThisTask':True},
      'assetUse':'Original selected PNG copied byte-for-byte; native SpriteFrame control strips and masked arrow/diamonds only. No baked text, item or full-screen image is used.',
      'behavior':'Two live equipment icons and before/after levels/attributes, quoted probability/costs, actual balance, original success/failure transactions and unlimited progression.',
      'intentionalDifferences':['Latest public modal retained as explicitly requested, including current card art and detached close','Original current game equipment icons remain unchanged','Blue/green comparison frames indicate current/next state, not a change in item tier','Responsive body text and action target fit supported viewport sizes']})
    active=read(ROOT/'art-source/ui/equipment-enhancement-active.json')
    active.update(detailRevision=REV,detailSource='art-source/ui/'+REV+'/registration.json')
    save(ROOT/'art-source/ui/equipment-enhancement-active.json',active)
    verify()
def verify():
    before=read(ART/'before-assets.json');now=inventory();reg=read(ART/'registration.json')
    assert all(now.get(p)==h for p,h in reg['runtime'].items()),'Registered runtime changed'
    assert sha(ROOT/'assets/scripts/ModalTemplate.ts')==reg['sharedModal']['sha256'],'Public modal changed; recheck current source'
    for p in OWN:assert sha(ART/'before'/p)==before[p]
    png=[p for p in before if p.endswith('.png')]
    assert all(now.get(p)==before[p] for p in png),'Existing PNG changed or removed'
    for p in ['assets/scripts/EquipmentEnhancementRules.ts','assets/scripts/EquipmentEnhancementModel.ts','assets/scripts/EconomyStore.ts','assets/resources/data/economy-config.json','assets/resources/data/backpack-catalog.json']:
        assert now[p]==before[p],'Protected contract changed: '+p
    delta={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now));assert not removed
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{p:d for p,d in delta.items() if p in OWN},'ownAdded':[p for p in added if p.startswith(ASSET)],
      'ownRemoved':[],'concurrentChangedPreservedNotCertified':{p:d for p,d in delta.items() if p not in OWN},'concurrentAddedPreservedNotCertified':[p for p in added if not p.startswith(ASSET)],
      'oldPNGCount':len(png),'allOldPNGUnchanged':True,'sharedModalAndEconomyUnchanged':True})
    print('PASS registered runtime, current public modal, gameplay contracts and '+str(len(png))+' old PNGs')
def compiled(build):
    sources={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[n.replace('\\','/').split('/')[-1]]=c.replace('\r\n','\n')
    ts={};later_ts={}
    required=set(Path(p).name for p in OWN)|{'ModalTemplate.ts','PopupManager.ts','PopupSkin.ts','EquipmentEnhancementModel.ts','EquipmentEnhancementRules.ts','EquipmentDetailModel.ts','EconomyStore.ts','ProjectUIState.ts','CharacterAttributes.ts','BackpackIconLayout.ts'}
    for p in (ROOT/'assets/scripts').glob('*.ts'):
        actual=sources.get(p.name);assert actual is not None,'Missing complete TS: '+p.name
        if actual!=p.read_text('utf-8-sig').replace('\r\n','\n'):
            assert p.name not in required,'Stale required full TS: '+p.name
            later_ts[p.relative_to(ROOT).as_posix()]={'current':sha(p),'compiled':hashlib.sha256(actual.encode()).hexdigest()}
        ts[p.relative_to(ROOT).as_posix()]=hashlib.sha256(actual.encode()).hexdigest()
    def contains(v,e):return v==e or isinstance(v,list) and any(contains(x,e) for x in v) or isinstance(v,dict) and any(contains(x,e) for x in v.values())
    data={};later_data=[];paths=['index.html','assets/main/index.js','assets/main/index.js.map']
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        u=read(str(p)+'.meta')['uuid'];rel='assets/resources/import/'+u[:2]+'/'+u+'.json'
        if not contains(read(build/rel),read(p)):
            assert p.name not in ['economy-config.json','backpack-catalog.json','equipment-enhancement-art.json','recovery-stones.json'],'Stale required full JSON: '+str(p)
            later_data.append(p.relative_to(ROOT).as_posix())
        data[p.relative_to(ROOT).as_posix()]=sha(p);paths.append(rel)
    images=list((ROOT/ASSET).glob('*.png'))+[ROOT/'assets/resources/art/equipment-enhancement-panel/controls.png',ROOT/'assets/resources/art/equipment-enhancement-panel/grid.png',ROOT/'assets/resources/art/popup-skin.png',ROOT/'assets/resources/art/npc-modal-reference-card-20261115/card.png',ROOT/'assets/resources/art/npc-modal-reference-card-20261115/card-corners.png',ROOT/'assets/resources/art/npc-modal-approved-20261114/approved.png']
    catalog=read(ROOT/'assets/resources/data/backpack-catalog.json')['items']
    images += [ROOT/'assets/resources'/(i['texture']+'.png') for i in catalog if i['id'] in ['necklace-tianlong-necklace-8x-20261103','weapon-wood-sword-192-width2-20261028','outfit-cloth-male-items-8x-20261030']]
    png={}
    for p in images:
        u=read(str(p)+'.meta')['uuid'];rel='assets/resources/native/'+u[:2]+'/'+u+'.png'
        assert sha(build/rel)==sha(p),'Stale native PNG: '+str(p)
        png[rel]=sha(p);paths.append(rel)
    result={'status':'pass','build':str(build),'completeTS':ts,'completeJSONCurrentSourceIdentities':data,'nativePNG':png,'laterConcurrentFullTSDifferencesNotCertified':later_ts,'laterConcurrentJSONDifferencesNotCertified':later_data,'httpFiles':{p:sha(build/p) for p in paths}}
    save(REPORT/('compiled-'+build.name+'.json'),result)
    print('PASS required full sources/data; inspected '+str(len(ts))+' full TS, '+str(len(data))+' full JSON and '+str(len(png))+' exact PNGs; '+str(len(later_ts))+' later unrelated TS / '+str(len(later_data))+' JSON changes preserved, not certified')
    return result
def freeze():
    build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop';compiled(build);source=inventory()
    files={p.relative_to(build).as_posix():sha(p) for p in build.rglob('*') if p.is_file()}
    target=ART/(sys.argv[3] if len(sys.argv)>3 else 'build-accepted-complete');assert not target.exists(),'Never overwrite frozen builds'
    shutil.copytree(build,target)
    assert inventory()==source,'Concurrent source change during freeze'
    assert files=={p.relative_to(build).as_posix():sha(p) for p in build.rglob('*') if p.is_file()},'Shared build changed during freeze'
    assert files=={p.relative_to(target).as_posix():sha(p) for p in target.rglob('*') if p.is_file()},'Frozen copy incomplete'
    save(REPORT/'freeze-complete.json',{'status':'pass','root':str(target),'files':files,'source':source})
    compiled(target);print('PASS frozen '+str(len(files))+' files, source and shared build stable during copy')
def http_verify(build,origin):
    d=compiled(build);results={}
    for rel,h in d['httpFiles'].items():
        with urllib.request.urlopen(origin+'/'+rel,timeout=30) as r:actual=hashlib.sha256(r.read()).hexdigest()
        assert actual==h,'HTTP identity mismatch: '+rel
        results[rel]=actual
    save(REPORT/('http-'+origin.rsplit(':',1)[-1]+'.json'),{'status':'pass','origin':origin,'build':str(build),'files':results})
    print('PASS '+str(len(results))+' HTTP identities: '+origin)
if __name__=='__main__':
    command=sys.argv[1]
    if command=='record':record()
    elif command=='verify':verify()
    elif command=='freeze':freeze()
    elif command=='compiled':compiled(Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop')
    elif command=='http_verify':http_verify(Path(sys.argv[2]),sys.argv[3])
    else:raise SystemExit('Unknown command')

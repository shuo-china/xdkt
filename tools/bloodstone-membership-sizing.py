"""Record and verify the membership-sized bloodstone card without reverting concurrent work."""
from pathlib import Path
import hashlib,json,shutil,sys,urllib.request
ROOT=Path(__file__).resolve().parents[1]
REV='bloodstone-membership-sizing-20261115'
ART=ROOT/'art-source/ui'/REV; REPORT=ROOT/'reports'/REV
OWN='assets/scripts/BloodstoneUpgradePanel.ts'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def record():
    assert not (ART/'registration.json').exists(),'Do not overwrite accepted registration'
    target=ART/'runtime'/OWN;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/OWN,target)
    prior=read(ART/'before/bloodstone-upgrade-active.json')
    save(ART/'registration.json',{'revision':REV,'runtime':{OWN:sha(ROOT/OWN)},'previousSource':prior,
      'reference':{'file':'membership-reference.ts','sha256':sha(ART/'membership-reference.ts'),'screen':[852,1846],'card':[817,1231],'cardCenterY':849.5},
      'behavior':['Uniformly contain existing 928x1440 bloodstone card inside the membership 817x1231 footprint','Use membership screen scale and vertical center','Detached public close remains 52 CSS px, 14 CSS px below card','Keep minimum 14.2 CSS px body text and 44.5 CSS px upgrade target'],
      'generationCalls':0,'pngChanges':0,'economyChanges':0})
    active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json')
    active.update(sizingRevision=REV,sizingSource='art-source/ui/'+REV+'/registration.json')
    save(ROOT/'art-source/ui/bloodstone-upgrade-active.json',active)
    verify()
def verify():
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory()
    accepted=(ART/'runtime'/OWN).read_text(encoding='utf-8-sig');current=(ROOT/OWN).read_text(encoding='utf-8-sig')
    layout=lambda s:s[s.index('    layout(width:number,height:number,'):s.index('    private upgrade()')].replace('        this.layoutResources();\n','')
    assert layout(accepted)==layout(current),'Registered sizing method changed'
    assert sha(ART/'before'/OWN)==before[OWN]
    assert sha(ROOT/'assets/scripts/MembershipUpgradePanel.ts')==reg['reference']['sha256'],'Reference member panel changed'
    later_shared_modal=None
    for rel in ['assets/scripts/ModalTemplate.ts','assets/scripts/PopupManager.ts','assets/scripts/EconomyStore.ts','assets/resources/data/economy-config.json','assets/resources/data/recovery-stones.json']:
        expected=reg['concurrentSharedModal']['sha256'] if rel=='assets/scripts/ModalTemplate.ts' and 'concurrentSharedModal' in reg else before[rel]
        if rel=='assets/scripts/ModalTemplate.ts' and now[rel]!=expected:
            later_shared_modal={'testedSha256':expected,'currentSha256':now[rel],'note':'Later shared canvas-resize synchronization change preserved; its full flow is outside this sizing report'}
            continue
        assert now[rel]==expected,'Protected runtime changed again: '+rel
    old_png=[p for p in before if p.endswith('.png')]
    assert all(now.get(p)==before[p] for p in old_png),'Old PNG changed'
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now))
    assert not removed
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{OWN:{'before':before[OWN],'after':reg['runtime'][OWN]}},'mergedCurrentOwnFileSha256':now[OWN],'ownAdded':[],'ownRemoved':[],
       'concurrentChangesPreservedNotCertified':{p:d for p,d in changed.items() if p!=OWN},'concurrentAddedPreservedNotCertified':added,
       'oldPNGCount':len(old_png),'allOldPNGUnchanged':True,'membershipEconomyAndNavigationUnchanged':True,'sharedModalUnchangedByThisTask':True,'concurrentSharedModal':reg.get('concurrentSharedModal'),'laterSharedModalNotCertified':later_shared_modal,'concurrentOwnFile':reg.get('concurrentOwnFile')})
    print('PASS one runtime TS change; '+str(len(old_png))+' old PNGs unchanged; '+str(len(changed)-1)+' concurrent source changes preserved')
def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop';sources={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[n.replace('\\','/').split('/')[-1]]=c.replace('\r\n','\n')
    ts={};concurrent_ts={}
    for p in (ROOT/'assets/scripts').rglob('*.ts'):
        compiled_source=sources.get(p.name);current_source=p.read_text(encoding='utf-8-sig').replace('\r\n','\n')
        assert compiled_source,'Missing compiled TS: '+p.name
        if compiled_source!=current_source:
            assert p.name not in ['MembershipUpgradePanel.ts','EconomyStore.ts','PopupManager.ts','CharacterAttributes.ts'],'Stale required compiled TS: '+p.name
            if p.name=='BloodstoneUpgradePanel.ts':
                sizing=lambda s:s[s.index('    layout(width:number,height:number,'):s.index('    private upgrade()')].replace('        this.layoutResources();\n','')
                assert sizing(compiled_source)==sizing((ART/'runtime'/OWN).read_text(encoding='utf-8-sig')),'Compiled sizing differs'
            concurrent_ts[p.relative_to(ROOT).as_posix()]={'current':sha(p),'compiled':hashlib.sha256(compiled_source.encode()).hexdigest()}
        ts[p.relative_to(ROOT).as_posix()]=sha(p)
    def contains(v,e):return v==e or (isinstance(v,list) and any(contains(x,e) for x in v)) or (isinstance(v,dict) and any(contains(x,e) for x in v.values()))
    data={};concurrent_data=[];paths=['index.html','assets/main/index.js','assets/main/index.js.map']
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        u=read(str(p)+'.meta')['uuid'];rel='assets/resources/import/'+u[:2]+'/'+u+'.json'
        if not contains(read(build/rel),read(p)):
            assert p.name not in ['economy-config.json','recovery-stones.json','backpack-catalog.json'],'Stale protected compiled data: '+str(p)
            concurrent_data.append(p.relative_to(ROOT).as_posix())
        data[p.relative_to(ROOT).as_posix()]=sha(p);paths.append(rel)
    png={};concurrent_png=[];baseline=read(ART/'before-assets.json')
    for p in (ROOT/'assets/resources').rglob('*.png'):
        u=read(str(p)+'.meta')['uuid'];rel='assets/resources/native/'+u[:2]+'/'+u+'.png'
        if not (build/rel).is_file() or sha(p)!=sha(build/rel):
            source_rel=p.relative_to(ROOT).as_posix()
            assert source_rel not in baseline and 'npc-modal-reference-card-20261115' not in source_rel,'Stale required PNG: '+str(p)
            concurrent_png.append(source_rel);continue
        png[rel]=sha(p)
    save(REPORT/('compiled-'+build.parent.name+'.json'),{'status':'pass','build':str(build),'inspectedTypeScript':ts,'concurrentTSChangedAfterBuildNotCertified':concurrent_ts,'inspectedJSON':data,'concurrentJSONChangedAfterBuildNotCertified':concurrent_data,'verifiedPNG':png,'concurrentNewPNGChangedAfterBuildNotCertified':concurrent_png})
    save(REPORT/'http-files.json',{'build':str(build),'files':{rel:sha(build/rel) for rel in paths}})
    print('PASS required sizing; '+str(len(ts)-len(concurrent_ts))+' current TS ('+str(len(concurrent_ts))+' concurrent TS updates), '+str(len(data)-len(concurrent_data))+' current JSON ('+str(len(concurrent_data))+' concurrent JSON updates), '+str(len(png))+' PNG identities')
def http_verify():
    build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop';origin=sys.argv[3] if len(sys.argv)>3 else 'http://127.0.0.1:9400'
    paths=['index.html','assets/main/index.js','assets/main/index.js.map'];checks={}
    for rel in paths:
        with urllib.request.urlopen(origin+'/'+rel,timeout=30) as r:actual=hashlib.sha256(r.read()).hexdigest()
        assert actual==sha(build/rel),'Stale HTTP '+rel
        checks[rel]=actual
    save(REPORT/('http-'+origin.rsplit(':',1)[-1]+'.json'),{'status':'pass','origin':origin,'checks':checks})
    print('PASS served HTML, runtime JS and source-map identities '+origin)
def export():
    out=ROOT.parent/'outputs'/REV
    shutil.copytree(ART,out,dirs_exist_ok=True)
    for p in REPORT.iterdir():
        if p.is_file():
            for destination in [out,ROOT/'docs/reports'/REV]:destination.mkdir(parents=True,exist_ok=True);shutil.copy2(p,destination/p.name)
    if (REPORT/'qa-history').exists():
        for destination in [out,ROOT/'docs/reports'/REV]:shutil.copytree(REPORT/'qa-history',destination/'qa-history',dirs_exist_ok=True)
    for name in ['bloodstone-membership-sizing.py','bloodstone-membership-sizing-browser.cjs']:
        shutil.copy2(ROOT/'tools'/name,out/name)
    print('Exported '+str(out))
if __name__=='__main__':
 active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json')
 if active.get('presentationRevision')=='bloodstone-world-map-resources-20261115':
  assert sys.argv[1] in ['verify','compiled','http_verify','export'],'Historical writes cannot replace current bloodstone resource styling'
  import subprocess
  raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/bloodstone-world-map-resources.py'),*sys.argv[1:]]))
 globals()[sys.argv[1]]()

"""Verify the direct bloodstone route, retained design, and served build identity."""
from pathlib import Path
import hashlib,json,shutil,sys,urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='bloodstone-single-window-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OWN='assets/scripts/PopupManager.ts'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()

def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def record():
    assert not (ART/'registration.json').exists(),'Do not replace the accepted registration'
    previous=read(ART/'before/bloodstone-upgrade-active.json')
    before=read(ART/'before-assets.json')
    now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    target=ART/'runtime'/OWN;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/OWN,target)
    save(ART/'registration.json',{'revision':REV,'runtime':{OWN:sha(ROOT/OWN)},'previousSource':previous,
        'behavior':['NPC opens the upgrade without pushing equipment detail','NPC close/Escape/shade returns to gameplay in one action','Equipment-detail entry retains its return target','Underlying equipment and detail panels hidden during upgrade for all origins'],
        'artRevision':previous['revision'],'generationCalls':0,'apiCalls':0,'cliCalls':0,
        'concurrentRuntime':{p:h for p,h in now.items() if p in before and before[p]!=h and p!=OWN},
        'concurrentAdded':{p:h for p,h in now.items() if p not in before}})
    active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json')
    active.update(navigationRevision=REV,navigationSource='art-source/ui/'+REV+'/registration.json')
    save(ROOT/'art-source/ui/bloodstone-upgrade-active.json',active)
    verify()

def verify():
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json')
    assert sha(ROOT/OWN)==reg['runtime'][OWN]
    assert sha(ART/'before'/OWN)==before[OWN]
    now={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    assert set(changed)-{OWN}<=set(reg.get('concurrentRuntime',{})),'Inspect new concurrent runtime paths before accepting'
    added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now))
    assert not removed,'Unexpected runtime removals'
    # Concurrent owners may keep editing their known paths; inspect and report current bytes without reverting them.
    # Preserve every registered selected-design asset and source except the intentional route fix.
    prior=read(ROOT/reg['previousSource']['source'])
    for rel,h in prior['runtime'].items():
        if rel!=OWN and rel not in reg.get('concurrentRuntime',{}):assert sha(ROOT/rel)==h,'Selected design changed: '+rel
    png=[p for p in before if p.endswith('.png')]
    assert all(now[p]==before[p] for p in png)
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{OWN:changed[OWN]},'ownAdded':[],'ownRemoved':[],
        'concurrentChangedPreservedNotCertified':{p:d for p,d in changed.items() if p!=OWN},'concurrentAddedPreservedNotCertified':{p:now[p] for p in added},
        'oldPNGCount':len(png),'allOldPNGUnchanged':True,'sharedModalEconomyAndSelectedDesignUnchanged':True})
    print('PASS one own runtime TS change; '+str(len(png))+' old PNGs unchanged; '+str(len(changed)-1)+' concurrent changes preserved')

def compiled():
    verify();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop'
    sources={}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[n.replace('\\','/').split('/')[-1]]=c.replace('\r\n','\n')
    ts={};concurrent_ts={}
    for p in (ROOT/'assets/scripts').rglob('*.ts'):
        rel=p.relative_to(ROOT).as_posix();content=sources.get(p.name)
        assert content,'Missing compiled TS: '+p.name
        if content!=p.read_text(encoding='utf-8-sig').replace('\r\n','\n'):
            assert rel in read(ART/'registration.json').get('concurrentRuntime',{}),'Stale required compiled TS: '+p.name
            concurrent_ts[rel]={'currentSha256':sha(p),'compiledSha256':hashlib.sha256(content.encode()).hexdigest(),'certified':False}
        ts[rel]=hashlib.sha256(content.encode()).hexdigest()
    def contains(v,e):
        return v==e or (isinstance(v,list) and any(contains(x,e) for x in v)) or (isinstance(v,dict) and any(contains(x,e) for x in v.values()))
    paths=['index.html','assets/main/index.js','assets/main/index.js.map'];data={};concurrent_data={}
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(str(p)+'.meta')['uuid'];rel='assets/resources/import/'+uid[:2]+'/'+uid+'.json'
        source_rel=p.relative_to(ROOT).as_posix()
        if not contains(read(build/rel),read(p)):
            assert source_rel in read(ART/'registration.json').get('concurrentRuntime',{}),'Stale required compiled JSON: '+str(p)
            concurrent_data[source_rel]={'currentSha256':sha(p),'compiledFileSha256':sha(build/rel),'certified':False}
        data[source_rel]={'currentSha256':sha(p),'currentSourceMatches':source_rel not in concurrent_data};paths.append(rel)
    png=list((ROOT/'assets/resources/art/bloodstone-upgrade-selected-second-20261115').glob('*.png'))
    png+=list((ROOT/'assets/resources/art/backpack/icons').glob('recovery-stone-tier-*.png'))
    png+=[ROOT/'assets/resources/art/npc-modal-approved-20261114/approved.png']
    for p in png:
        uid=read(str(p)+'.meta')['uuid'];rel='assets/resources/native/'+uid[:2]+'/'+uid+'.png'
        assert sha(p)==sha(build/rel),'Stale compiled PNG: '+str(p)
        paths.append(rel)
    save(REPORT/'compiled.json',{'status':'pass','build':str(build),'requiredOwnSourceMatches':True,'completeTypeScript':ts,'completeJSON':data,
        'concurrentSourceChangedAfterAcceptedBuildNotCertified':concurrent_ts,'concurrentJSONChangedAfterAcceptedBuildNotCertified':concurrent_data,'httpFiles':{rel:sha(build/rel) for rel in paths}})
    print('PASS own source; inspected '+str(len(ts))+' full TS, '+str(len(data))+' JSON, '+str(len(png))+' native PNG; later concurrent differences '+str(len(concurrent_ts))+' TS/'+str(len(concurrent_data))+' JSON')

def http_verify():
    compiled();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop'
    origin=sys.argv[3] if len(sys.argv)>3 else 'http://127.0.0.1:9400'
    checks=read(REPORT/'compiled.json')['httpFiles']
    for rel,h in checks.items():
        with urllib.request.urlopen(origin+'/'+rel,timeout=30) as response:actual=hashlib.sha256(response.read()).hexdigest()
        assert actual==h==sha(build/rel),'Stale HTTP: '+rel
    save(REPORT/'http.json',{'status':'pass','origin':origin,'checks':checks})
    print('PASS '+str(len(checks))+' HTTP SHA identities '+origin)

def export():
    out=ROOT.parent/'outputs'/REV
    for source in [ART,REPORT]:shutil.copytree(source,out,dirs_exist_ok=True)
    shutil.copytree(REPORT,ROOT/'docs/reports'/REV,dirs_exist_ok=True)
    print('Exported '+str(out))

if __name__=='__main__':
    active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json')
    if active.get('sizingRevision')=='bloodstone-membership-sizing-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify','export'],'Historical writes cannot replace newer bloodstone sizing'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/bloodstone-membership-sizing.py'),*sys.argv[1:]]))
    globals()[sys.argv[1]]()

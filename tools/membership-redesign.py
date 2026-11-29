"""Keep immutable baselines and verify the membership presentation change."""
from pathlib import Path
import hashlib, json, shutil, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='membership-redesign-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MembershipUpgradePanel.ts','assets/scripts/PopupManager.ts','assets/scripts/PopupSkin.ts']
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Never overwrite the before snapshot'
    save(ART/'before-assets.json',inventory())
    for rel in OWN+['art-source/ui/membership-upgrade-active.json']:
        dest=ART/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    print('Saved immutable baseline')
def record():
    prior=read(ART/'before/art-source/ui/membership-upgrade-active.json')
    for rel in OWN:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':{p:sha(ROOT/p) for p in OWN},
        'generationCalls':0,'newImages':0,'resourceStyle':'ResourceSummary.resourceHeading/resourceAmount, same purple frame and currency sprites as WorldMapTravelModal',
        'scope':'Membership presentation only: tier card, comparison table, shared cost summary, blue action. Existing EconomyStore transactions, configuration and save keys retained.'})
    save(ROOT/'art-source/ui/membership-upgrade-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','previousSource':prior})
    verify()
def verify():
    before=read(ART/'before-assets.json');now=inventory();reg=read(ART/'registration.json')
    assert all(now[p]==h for p,h in reg['runtime'].items())
    for rel in OWN:assert sha(ART/'before'/rel)==before[rel]
    delta={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    assert not [p for p in delta if p.endswith('.png')],'No PNG changes authorized by this task'
    save(REPORT/'scope.json',{'status':'pass','ownChanged':{p:d for p,d in delta.items() if p in OWN},
        'concurrentChangedPreservedNotCertified':{p:d for p,d in delta.items() if p not in OWN},
        'added':sorted(set(now)-set(before)),'removed':sorted(set(before)-set(now)),'baselineFiles':len(before),
        'economyAndMapJsonUnchanged':all(now.get(p)==h for p,h in before.items() if p.endswith('.json'))})
    print('PASS source scope, original images, economy and map data')
def compiled():
    verify();build=ROOT/'build/web-desktop';sources={}
    for path in (build/'assets').rglob('*.js.map'):
        data=read(path)
        for name,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:sources[name.replace('\\','/').split('/')[-1]]=content
    results={}
    for path in (ROOT/'assets/scripts').rglob('*.ts'):
        rel=path.relative_to(ROOT).as_posix();content=path.read_text(encoding='utf-8-sig')
        assert sources.get(path.name,'').replace('\r\n','\n')==content.replace('\r\n','\n'), 'Stale build: '+rel
        results[rel]=sha(path)
    def contains(value,expected):
        if value==expected:return True
        if isinstance(value,list):return any(contains(x,expected) for x in value)
        if isinstance(value,dict):return any(contains(x,expected) for x in value.values())
        return False
    imports={p.name:p for p in (build/'assets/resources/import').rglob('*.json')};data={}
    for path in (ROOT/'assets/resources/data').rglob('*.json'):
        uuid=read(Path(str(path)+'.meta'))['uuid'];compiled=imports.get(uuid+'.json')
        assert compiled and contains(read(compiled),read(path)), 'Stale data: '+str(path)
        data[path.relative_to(ROOT).as_posix()]=sha(path)
    save(REPORT/'compiled.json',{'status':'pass','fullSourceMatches':results,'completeJsonMatches':data})
    print('PASS '+str(len(results))+' complete source-map sources and '+str(len(data))+' complete JSON resources')
def http():
    build=ROOT/'build/web-desktop';checks={}
    for rel in ['index.html','assets/main/index.js','assets/main/index.js.map']:
        with urllib.request.urlopen('http://127.0.0.1:9400/'+rel) as response:content=response.read()
        assert hashlib.sha256(content).hexdigest()==sha(build/rel)
        checks[rel]=sha(build/rel)
    save(REPORT/'http.json',{'status':'pass','origin':'http://127.0.0.1:9400','sha256':checks})
    print('PASS primary HTTP build identity')
def export():
    for source in [ART,REPORT]:
        if source.exists():shutil.copytree(source,OUT,dirs_exist_ok=True)
    doc=ROOT/'docs'/(REV+'.txt')
    if doc.exists():shutil.copyfile(doc,OUT/doc.name)
    print('Exported evidence to '+str(OUT))
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/membership-upgrade-active.json')
    if active['revision']=='membership-first-faithful-20261115':
        command=sys.argv[1]
        if command not in ('verify','compiled','http'):raise SystemExit('The selected first-design revision is newer; historical writers cannot replace it.')
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/membership-first-faithful.py'),command]))
    globals()[sys.argv[1]]()

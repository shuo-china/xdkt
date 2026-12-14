"""Verify the resource pickup size without reinstalling historical assets."""
from pathlib import Path
import concurrent.futures, hashlib, json, sys, urllib.request

ROOT=Path(__file__).resolve().parents[1]
REV='pickup-currencies-legends-original-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
save=lambda p,d:Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def verify():
    d=read(ART/'source.json')
    for rel,h in d['runtimeSha256'].items():assert sha(ROOT/rel)==h,rel
    for row in d['receipts']:assert sha(ROOT/row['runtime'])==row['sha256'],row
    ref=read(ART/'reference.json')
    for row in ref['sources']:assert sha(Path(row['path']))==row['sha256'],row['path']
    icons=read(ref['sources'][0]['path'])
    assert any(o['type']=='RectTransform' and o['data'].get('m_SizeDelta')=={'x':61.0,'y':61.0} for o in icons)
    canvas=read(ref['sources'][1]['path'])
    assert any(o['data'].get('m_ReferenceResolution')=={'x':1080.0,'y':1920.0} for o in canvas)
    print('PASS registered source, original PNG bytes, Lets Go Legends 61-unit icon and 1080-wide canvas')

def compiled(build):
    found=set()
    for p in build.rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            name=Path(name).name
            if name in ['PickupFeed.ts','PickupFeedModel.ts']:
                assert content.replace('\r\n','\n')==(ROOT/'assets/scripts'/name).read_text(encoding='utf-8-sig').replace('\r\n','\n'),name
                found.add(name)
    assert len(found)==2
    for row in read(ART/'source.json')['receipts']:
        uid=read(str(ROOT/row['runtime'])+'.meta')['uuid']
        paths=list((build/'assets/resources/native').rglob(uid+'.png'))
        assert len(paths)==1 and sha(paths[0])==row['sha256'],row
    print('PASS two complete compiled TS sources and three original PNGs:',build)

def http_verify(base):
    def fetch(rel):
        with urllib.request.urlopen(base.rstrip('/')+'/'+rel,timeout=30) as r:return r.read()
    main=json.loads(fetch('assets/main/index.js.map'))
    found=set()
    for name,content in zip(main.get('sources',[]),main.get('sourcesContent',[])):
        name=Path(name).name
        if name in ['PickupFeed.ts','PickupFeedModel.ts']:
            assert content.replace('\r\n','\n')==(ROOT/'assets/scripts'/name).read_text(encoding='utf-8-sig').replace('\r\n','\n'),name
            found.add(name)
    assert len(found)==2
    built=read(REPORT/'compiled.json')
    rows=[]
    for n,row in built['pngs'].items():
        assert hashlib.sha256(fetch(row['native'])).hexdigest()==row['sha256'],n
        rows.append(row['native'])
    assert fetch('index.html') and fetch('assets/main/index.js')
    save(REPORT/('http-'+('primary' if ':9400' in base else 'frozen')+'.json'),{'status':'pass','base':base,'fullTS':sorted(found),'pngs':rows,'indexAndJs':True})
    print('PASS HTTP HTML/JS, two full TS and three original PNGs:',base)

def scope():
    before=read(ART/'before-assets.json')
    files=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        now=dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),files))
    own='assets/scripts/PickupFeed.ts'
    added=read(ART/'source.json')['ownAdded']
    assert all(p not in before and p in now for p in added)
    result={'ownChanged':[own],'ownAdded':added,'ownDeleted':[],
            'concurrentChanged':[p for p in before if p in now and before[p]!=now[p] and p!=own],
            'concurrentAdded':sorted(set(now)-set(before)-set(added)),'concurrentDeleted':sorted(set(before)-set(now)),
            'unchangedPngs':sum(p.endswith('.png') and now.get(p)==h for p,h in before.items()),
            'scopeNote':'Other chats are actively changing assets and builds. These paths are preserved; this report does not certify their full flows.'}
    assert before[own]!=now[own]
    save(REPORT/'scope.json',result)
    print('PASS own scope: one existing TS; concurrent changed/added/deleted:',*[len(result[k]) for k in ['concurrentChanged','concurrentAdded','concurrentDeleted']])

if __name__=='__main__':
    if read(ROOT/'art-source/ui/pickup-feed-active.json').get('version')=='pickup-icons-plus10-20261115':
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/pickup-icons-plus10.py'),*sys.argv[1:]]))
    command=sys.argv[1]
    if command=='verify':verify()
    elif command=='compiled':compiled(Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop')
    elif command=='http_verify':http_verify(sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:9400')
    elif command=='scope':scope()
    else:raise SystemExit('verify | compiled [build] | http_verify [URL] | scope')

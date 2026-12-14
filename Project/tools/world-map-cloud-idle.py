"""Record and verify the empty-selection world map and original generated cloud PNG."""
from pathlib import Path
import hashlib, importlib.util, json, shutil, sys

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-cloud-idle-20261113'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
OUT=ROOT.parent/'outputs'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/resources/data/mengzhong-world-map.json']
RESOURCE='assets/resources/art/'+REV
ADDED=[RESOURCE+'.meta',RESOURCE+'/clouds.png',RESOURCE+'/clouds.png.meta']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def register():
    assert not (ART/'registration.json').exists(),'Never overwrite a registered revision'
    runtime={p:sha(ROOT/p) for p in OWN+ADDED}
    for rel in runtime:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    prior=read(ART/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':prior,'runtime':runtime,'ownChanged':OWN,'ownAdded':ADDED,
        'generationCalls':1,'generationRoute':'built-in image_gen','pixelProcessing':'none; original RGBA PNG; native Cocos sprites only',
        'scope':'No automatic selection; panel hidden until a visible region is selected; clear on empty tap/reopen; lower cloud bank. Existing layout, region order, destinations, disabled travel and gameplay preserved.'})
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel in [OWN[1]]+ADDED:
        row={'path':rel,'sha256':runtime[rel],'source':str(ART/'runtime'/rel),'sourceSha256':runtime[rel],'artSource':REV}
        if rel in rows:row['previousSource']=rows[rel]
        rows[rel]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows)
    save(ROOT/'resource-manifest.json',manifest)
    save(ROOT/'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','tool':'tools/world-map-cloud-idle.py','previousSource':prior})
    verify()
def record():
    reg=read(ART/'registration.json')
    for rel in OWN:
        reg['runtime'][rel]=sha(ROOT/rel);shutil.copyfile(ROOT/rel,ART/'runtime'/rel)
    reg['pixelProcessing']='none; original RGBA PNG; native Cocos sprites only'
    save(ART/'registration.json',reg);verify()
def verify():
    reg=read(ART/'registration.json');now=inventory();before=read(ART/'before-assets.json')
    assert all(now[p]==h for p,h in reg['runtime'].items()),'Registered world-map files changed'
    old=read(ART/'before'/OWN[1]);current=read(ROOT/OWN[1])
    expected=json.loads(json.dumps(old));expected['revision']=REV
    expected['appearance']['defaultSelection']=None;expected['appearance']['bottomClouds']='art/'+REV+'/clouds'
    assert expected==current,'Existing map art, geometry, names, order or travel configuration changed'
    receipt=read(ART/'creation/receipt.json')
    assert sha(ART/'creation/clouds.png')==sha(ROOT/(RESOURCE+'/clouds.png'))==receipt['sha256']
    assert all(sha(ART/'before'/p)==before[p] for p in OWN),'Immutable baseline changed'
    own=set(reg['runtime']);delta={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    foreign={p:v for p,v in delta.items() if p not in own}
    removed=sorted(set(before)-set(now))
    assert all(p in now for p in ADDED),'Registered new runtime resource missing'
    manifest={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    assert all(manifest[p]['sha256']==reg['runtime'][p] for p in [OWN[1]]+ADDED)
    save(REPORT/'verification.json',{'status':'pass','ownChanged':{p:v for p,v in delta.items() if p in own},'ownAdded':ADDED,'ownRemoved':[],
        'concurrentChangedPreservedNotCertified':foreign,'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before)-set(ADDED)),
        'concurrentRemovedNotByThisTask':removed,'baselineFiles':len(before),'originalCloudPng':receipt,
        'existingWorldArtGeometryRegionsAndGameplayUnchanged':True})
    print('PASS two world-map source/data edits, three resource/meta additions; concurrent changes recorded and preserved')
def compiled():
    spec=importlib.util.spec_from_file_location('portrait_base',ROOT/'tools/world-map-portrait.py')
    base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
    base.REV=REV;base.ART=ART;base.REPORT=REPORT;base.OUT=OUT;base.verify=verify;base.compiled()
    name='compiled-primary.json' if len(sys.argv)>2 and sys.argv[2]=='primary' else 'compiled.json'
    doc=read(REPORT/name);build=Path(doc['build']);catalog=read(ROOT/OWN[1]);dependencies=[]
    for resource in [catalog['texture']]+[catalog['appearance'][key] for key in ['atlas','selectedPlaque','portraitUi','portraitControls']]:
        rel='assets/resources/'+resource+'.png';uid=read(str(ROOT/rel)+'.meta')['uuid']
        files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(ROOT/rel),rel
        dependencies.append({'source':rel,'compiled':files[0].relative_to(build).as_posix(),'sha256':sha(files[0])})
    doc['preservedWorldArtDependencies']=dependencies;save(REPORT/name,doc)
def snapshot():
    verify();source=ROOT/'build/web-desktop';dest=OUT/(sys.argv[2] if len(sys.argv)>2 else 'build-final')
    assert not dest.exists(),'Never overwrite a QA build'
    hashes={p.relative_to(source).as_posix():sha(p) for p in source.rglob('*') if p.is_file()}
    shutil.copytree(source,dest)
    # The shared primary may be rebuilt immediately after the copy. Check the
    # frozen candidate against the captured hashes, without rereading mutable files.
    assert all(sha(dest/p)==h for p,h in hashes.items()),'Source changed while copying; keep candidate as history'
    assert {p.relative_to(dest).as_posix() for p in dest.rglob('*') if p.is_file()}==set(hashes)
    save(REPORT/(dest.name+'-files.json'),hashes)
    save(REPORT/'stable-build.json',{'path':str(dest),'files':len(hashes),'port':{'build-accepted':9579,'build-polished':9578,'build-release':9577,'build-verified':9576}.get(dest.name,9575)})
    compiled()
def http_verify():
    import urllib.request
    rows=[]
    for name in ['compiled.json','compiled-primary.json']:
        doc=read(REPORT/name);port=read(REPORT/'stable-build.json')['port'] if name=='compiled.json' else 9400
        for row in doc['pngs']+doc.get('preservedWorldArtDependencies',[])+[doc['catalog']]+doc['code']:
            url='http://127.0.0.1:'+str(port)+'/'+row['compiled']
            with urllib.request.urlopen(url) as response:data=response.read();assert response.status==200
            assert hashlib.sha256(data).hexdigest()==row['sha256'],url
            rows.append({'url':url,'sha256':row['sha256']})
    save(REPORT/'http.json',{'status':'pass','rows':rows});print('PASS compiled cloud/catalog/complete JS HTTP identity on isolated and primary origins')
if __name__=='__main__':
    active=read(ROOT/'art-source/ui/world-map-portrait-active.json')
    if active.get('revision')=='world-map-forest-identity-20261115':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical writes cannot restore the Woma portal in the forest'
        import subprocess
        raise SystemExit(subprocess.call([sys.executable,str(ROOT/'tools/world-map-forest-identity.py')]+sys.argv[1:]))
    if active.get('revision') in ['world-map-proportional-footer-20261115','world-map-region-preview-20261115','world-map-footer-rim-match-20261115','world-map-individual-previews-20261115']:
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-proportional-footer.py')]+sys.argv[1:],check=True)
    elif active.get('revision')=='world-map-cloud-header-20261114':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-cloud-header.py')]+sys.argv[1:],check=True)
    else:globals()[sys.argv[1]]()

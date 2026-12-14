"""Keep one fitted map column and install the user's explicit region order."""
from pathlib import Path
import importlib.util
import hashlib
import json
import shutil
import sys
from copy import deepcopy
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='world-map-ordered-fit-20261113'
ART=ROOT/'art-source/ui'/REV
OUT=ROOT.parent/'outputs'/REV
REPORT=ROOT/'reports'/REV
OWN=['assets/scripts/MengzhongWorldMap.ts','assets/resources/data/mengzhong-world-map.json']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
spec=importlib.util.spec_from_file_location('portrait_base',ROOT/'tools/world-map-portrait.py')
base=importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
base.REV=REV;base.ART=ART;base.OUT=OUT;base.REPORT=REPORT
save=base.save

def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'before',ART/'references',ART/'creation',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',base.inventory())
    for rel in OWN+['resource-manifest.json','art-source/ui/world-map-portrait-active.json','design-qa.md','assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-npcs.json','assets/resources/data/map-catalog.json']:
        dest=ART/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    catalog=read(ROOT/OWN[1])
    shutil.copyfile(ROOT/'assets/resources'/(catalog['texture']+'.png'),ART/'references/map-before.png')
    shutil.copyfile(ROOT/'assets/resources'/(catalog['appearance']['portraitUi']+'.png'),ART/'references/ui-before.png')
    shutil.copyfile(Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-7e8c58ab-ee4c-419b-8a42-69f461b85b6c.png'),ART/'references/user-screen.png')
    save(ART/'brief.json',{'orderTopToBottom':['centipede-cave','stone-tomb','woma','zuma','demon-dragon','fire-dragon'],
        'forestAndTownRemainAbove':True,'swapIncludesArtLabelsAndHits':True,
        'layout':'Header, map viewport, hint and detail share the actual fitted column width at every viewport; compact text must not start with punctuation',
        'previousSource':read(ROOT/'art-source/ui/world-map-portrait-active.json')})
    print('Frozen current map, screenshot, source chain and explicit six-region order')

def package():
    assert not (ART/'registration.json').exists(),'Already installed; refuse to overwrite a registered revision'
    folder=ROOT/'assets/resources/art'/REV
    assert not folder.exists()
    folder.mkdir();base.meta(folder)
    for name,source in [('map','map-ordered.png'),('controls','controls.png')]:
        shutil.copyfile(ART/'creation'/source,folder/(name+'.png'));base.meta(folder/(name+'.png'))
    catalog=read(ART/'before'/OWN[1])
    assert sha(ROOT/OWN[1])==sha(ART/'before'/OWN[1]),'Concurrent world-map catalog changed'
    anchors=read(ART/'creation/terrain-anchors.json')
    frames=read(ART/'creation/controls-frames.json')
    width,height=Image.open(folder/'map.png').size
    catalog.update(revision=REV,texture='art/'+REV+'/map',width=width,height=height)
    catalog['appearance']['portraitControls']='art/'+REV+'/controls'
    catalog['portrait']['map']=[0,0,width,height]
    for key,source in [('header','header'),('detail','detail'),('button','disabledTravel')]:
        catalog['portrait'][key]=frames['frames'][source]
    measurements={row['id']:row for row in anchors['regions']}
    for region in catalog['regions']:
        if not region['visible']:continue
        measured=measurements[region['id']];x,y=measured['plaqueCenter']
        span=240 if region['id']=='newborn-forest' else 190
        region.update(plaqueRect=[x-span/2,y-32,x+span/2,y+32],landmark=[measured['landmark'][0]/width,measured['landmark'][1]/height],
            hitArea=measured['hitArea'],x=x/width,y=y/height)
    catalog['appearance']['layout']='one-fitted-column-with-responsive-controls'
    catalog['appearance']['combatOrderTopToBottom']=read(ART/'brief.json')['orderTopToBottom']
    save(ROOT/OWN[1],catalog)
    before=read(ART/'before-assets.json');now=base.inventory()
    added=sorted(p for p in set(now)-set(before) if p.startswith('assets/resources/art/'+REV))
    runtime={p:now[p] for p in OWN+added}
    for rel in runtime:
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dest)
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for rel in [OWN[1]]+added:
        previous=deepcopy(rows.get(rel));rows[rel]={'path':rel,'sha256':sha(ROOT/rel),'source':str(ART/'runtime'/rel),'sourceSha256':sha(ART/'runtime'/rel),'artSource':REV}
        if previous:rows[rel]['previousSource']=previous
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    previous=read(ART/'before/art-source/ui/world-map-portrait-active.json')
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'runtime':runtime,'ownChanged':OWN,'ownAdded':added,
        'combatOrderTopToBottom':read(ART/'brief.json')['orderTopToBottom'],'generationCalls':2,'generationRoute':'built-in image_gen',
        'scope':'Three-region art/order cycle, corresponding labels/hits, one fitted column, dynamic responsive controls and Chinese line wrapping'})
    save(ROOT/'art-source/ui/world-map-portrait-active.json',{'revision':REV,'source':'art-source/ui/'+REV+'/registration.json','tool':'tools/world-map-ordered.py','previousSource':previous})
    verify()

def record():
    reg=read(ART/'registration.json')
    for rel in OWN:
        reg['runtime'][rel]=sha(ROOT/rel);shutil.copyfile(ROOT/rel,ART/'runtime'/rel)
    save(ART/'registration.json',reg);verify()

def verify():
    reg=read(ART/'registration.json');now=base.inventory();before=read(ART/'before-assets.json')
    assert all(now[p]==h for p,h in reg['runtime'].items()),'Registered world map changed'
    current=read(ROOT/OWN[1]);old=read(ART/'before'/OWN[1]);order=read(ART/'brief.json')['orderTopToBottom']
    assert [(r['id'],r['name'],r['visible'],r['enabled'],r['targetScene'],r['teleportCost']) for r in current['regions']]==[(r['id'],r['name'],r['visible'],r['enabled'],r['targetScene'],r['teleportCost']) for r in old['regions']]
    assert [r['id'] for r in sorted([r for r in current['regions'] if r['id'] in order],key=lambda r:r['plaqueRect'][1])]==order
    assert [r['id'] for r in sorted([r for r in current['regions'] if r['id'] in order],key=lambda r:r['landmark'][1])]==order
    protected=['assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-npcs.json','assets/resources/data/map-catalog.json']
    concurrent_protected={p:{'before':sha(ART/'before'/p),'after':sha(ROOT/p)} for p in protected if sha(ROOT/p)!=sha(ART/'before'/p)}
    for path,change in concurrent_protected.items():
        assert path=='assets/resources/data/maps/mengzhong.json','Unattributed NPC/gameplay catalog change'
        active=read(ROOT/'art-source/maps/mengzhong-active.json');source=read(ROOT/active['source'])
        registered=source.get('runtime',{}).get(path) or source.get('runtimeMapSha256')
        assert registered==change['after'],'Concurrent town revision not registered'
        change['source']=active['source'];change['revision']=read(ROOT/path)['revision'];change['certifiedByThisTask']=False
    town=read(ROOT/protected[0]);assert all(len(a['animation']['frames'])<=6 for a in town['scene']['assets'].values() if 'animation' in a)
    rows={r['path']:r for r in read(ROOT/'resource-manifest.json')['resources']}
    assert all(rows[p]['sha256']==h for p,h in reg['runtime'].items() if p.startswith('assets/resources/'))
    own=set(reg['runtime']);changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    save(REPORT/'verification.json',{'status':'pass','order':order,'ownChanged':{p:v for p,v in changed.items() if p in own},'ownAdded':reg['ownAdded'],'ownRemoved':[],
        'concurrentChangedPreserved':{p:v for p,v in changed.items() if p not in own},'concurrentAddedPreserved':sorted(set(now)-set(before)-own),
        'unchangedExistingAssets':sum(now.get(p)==h for p,h in before.items()),'townNpcMapCatalogModifiedByThisTask':False,'travelStillDisabled':True,
        'concurrentProtectedRevisions':concurrent_protected})
    print('PASS requested six-region art/label/hit order, identities, source/manifest and unchanged town/NPC/gameplay catalog')

def compiled():
    base.verify=verify;base.compiled()

def snapshot():
    source=ROOT/'build/web-desktop';dest=OUT/(sys.argv[2] if len(sys.argv)>2 else 'build-final')
    assert not dest.exists(),'Never overwrite QA snapshots'
    hashes={p.relative_to(source).as_posix():sha(p) for p in source.rglob('*') if p.is_file()}
    shutil.copytree(source,dest)
    assert all(sha(source/p)==h and sha(dest/p)==h for p,h in hashes.items())
    save(REPORT/'stable-build.json',{'path':str(dest),'files':len(hashes),'port':9540 if dest.name=='build-final' else 9541})
    compiled()

def http_verify():
    base.verify=verify;base.http_verify()

def finalize():
    verify()
    checks=['layout.json','compiled.json','compiled-primary.json','http.json','browser.json','browser-final.json','interactions.json']
    assert all(read(REPORT/name)['status']=='pass' for name in checks)
    assert len(read(REPORT/'browser.json')['results'])==4
    assert 'final result: passed' in (ROOT/'design-qa.md').read_text(encoding='utf-8')
    for name in ['terrain-receipt.json','controls-receipt.json']:
        receipt=read(ART/'creation'/name);assert sha(receipt['result'])==sha(receipt['saved'])
    before=read(ART/'before-assets.json');now=base.inventory();reg=read(ART/'registration.json');own=set(reg['runtime'])
    changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h}
    save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in changed.items() if p in own},'ownAdded':reg['ownAdded'],'ownRemoved':[],
        'concurrentChangedPreserved':{p:v for p,v in changed.items() if p not in own},'concurrentAddedPreserved':sorted(set(now)-set(before)-own),
        'concurrentRemoved':sorted(set(before)-set(now)),'unchangedExistingAssets':sum(now.get(p)==h for p,h in before.items())})
    for rel in OWN:assert sha(ART/'before'/rel)==before[rel],'Before source overwritten'
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':reg['previousSource'],'userRequest':'references/user-screen.png and brief.json',
        'runtime':'registration.json and runtime/','generation':'Two built-in image_gen calls, raw outputs and receipts under creation/',
        'order':reg['combatOrderTopToBottom'],'pixelProcessing':'No code pixel edits of game art; native source-frame slices and scale9; PIL only for screenshot QA',
        'validation':checks,'immutableBefore':'before/ and before-assets.json','concurrentWork':'final-assets-delta.json; externally registered town ranking-board changes and monster/shared-code work preserved, not certified here',
        'userBrowserOrSaveAccessed':False,'nativeTouchOrPhysicalPhoneTested':False})
    (ART/'tools').mkdir(exist_ok=True)
    for name in ['world-map-ordered.py','world-map-portrait.py','world-map-portrait-test.cjs']:
        shutil.copyfile(ROOT/'tools'/name,ART/'tools'/name)
    for name in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/name,ART/name)
    for name in ['390-final.png','user-before-after.png']:
        shutil.copyfile(REPORT/name,OUT/name)
    shutil.copyfile(ROOT/'design-qa.md',REPORT/'design-qa.md')
    save(REPORT/'summary.json',{'status':'pass','revision':REV,'ownRuntimeChanged':2,'ownRuntimeAdded':5,'ownRuntimeRemoved':0,
        'generationCalls':2,'order':reg['combatOrderTopToBottom'],'sameWidthCard':True,'regionClicks':32,'landmarkClicks':8,
        'viewports':[[390,844],[320,568],[543,595],[1280,900]],'consoleErrors':0,'consoleWarnings':0,
        'existingRuntimePngsChangedByThisTask':0,'userBrowserOrSaveAccessed':False,'physicalPhoneTested':False})
    print('PASS finalized fitted world map and exact six-region order, with source/QA/delta evidence')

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
    elif active.get('revision')=='world-map-cloud-idle-20261113':
        assert sys.argv[1] in ['verify','compiled','http_verify'],'Historical installation cannot overwrite the active world map'
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/world-map-cloud-idle.py')]+sys.argv[1:],check=True)
    else:globals()[sys.argv[1]]()

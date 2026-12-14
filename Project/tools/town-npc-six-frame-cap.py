"""Cap every town NPC loop at six timeline entries without modifying artwork."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures
ROOT=Path(__file__).resolve().parents[1];REV='town-npc-six-frame-cap-20261113';PREV='town-original-art-animated-npcs-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def prepare():
    assert not ART.exists(),'Before must never be overwritten'
    for p in [ART/'before',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    for rel in [MAP,ACTIVE,'resource-manifest.json']:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    save(ART/'before-assets.json',inventory());assert read(ROOT/MAP)['revision']==PREV
    print('froze current map, source registry and asset identities')
def install():
    assert not (ART/'registration.json').exists(),'Already installed'
    for rel in [MAP,ACTIVE]:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent town update'
    old=read(ART/'before'/MAP);m=deepcopy(old);rows=[]
    for aid,a in m['scene']['assets'].items():
        an=a.get('animation')
        if not an:continue
        before=deepcopy(an['frames']);frames=an['frames']
        # Identical rest poses at either side of the loop boundary are one cyclic hold.
        if len(frames)>6 and (frames[0]['x'],frames[0]['y'])==(frames[-1]['x'],frames[-1]['y']):
            frames[0]['durationMs']+=frames[-1]['durationMs'];frames.pop()
        assert 1<=len(frames)<=6,(aid,len(frames));assert sum(f['durationMs'] for f in before)==sum(f['durationMs'] for f in frames)
        assert {(f['x'],f['y']) for f in before}=={(f['x'],f['y']) for f in frames}
        rows.append({'assetId':aid,'before':before,'after':deepcopy(frames),'uniquePoses':len({(f['x'],f['y']) for f in frames}),'durationMs':sum(f['durationMs'] for f in frames)})
    assert len(rows)==7;assert sum(r['before']!=r['after'] for r in rows)==1
    m.update(revision=REV,npcAnimationRevision=REV);save(ROOT/MAP,m);save(OUT/'map.json',m);save(ART/'frame-timings.json',rows)
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,previousSource=previous,tool='tools/town-npc-six-frame-cap.py');save(ROOT/ACTIVE,active)
    runtime=ART/'runtime'/MAP;runtime.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/MAP,runtime)
    manifest=read(ROOT/'resource-manifest.json');row=next(r for r in manifest['resources'] if r['path']==MAP);oldrow=deepcopy(row);row.clear();row.update(path=MAP,sha256=sha(ROOT/MAP),source=str(runtime),sourceSha256=sha(runtime),artSource=REV,previousSource=oldrow);save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'editorRevision':'town-building-axis-fix-20261113','runtimeMapSha256':sha(ROOT/MAP),'runtime':{MAP:sha(ROOT/MAP)},'maxFrames':6,'newGenerationCalls':0,'scope':'Merge duplicate cyclic rest hold on smith only; all seven NPC timelines <=6; PNG art, world, placement, collision and services unchanged'})
    verify()
def verify():
    if read(ROOT/ACTIVE).get('revision') in ('town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-portal-center.py'),'verify'],check=True);return
    old=read(ART/'before'/MAP);m=read(ROOT/MAP);reg=read(ART/'registration.json');assert sha(ROOT/MAP)==reg['runtimeMapSha256'] and m==read(OUT/'map.json')
    expected=deepcopy(old);expected.update(revision=REV,npcAnimationRevision=REV)
    for row in read(ART/'frame-timings.json'):expected['scene']['assets'][row['assetId']]['animation']['frames']=row['after']
    assert m==expected,'Unexpected change beyond approved frame cap'
    counts={k:len(a['animation']['frames']) for k,a in m['scene']['assets'].items() if 'animation' in a};assert len(counts)==7 and all(1<=n<=6 for n in counts.values())
    before=read(ART/'before-assets.json');now=inventory();own=[p for p in before if p in now and before[p]!=now[p]];foreign=[p for p in own if p!=MAP];assert not set(before)-set(now)
    pngs={p:h for p,h in before.items() if p.endswith('.png') and ('/mengzhong-original-art/' in p or '/mengzhong-editor-approved/' in p)};assert all(now[p]==h for p,h in pngs.items())
    for p in [MAP]:assert sha(ART/'before'/p)==before[p]
    save(REPORT/'verification.json',{'status':'pass','counts':counts,'changedRuntimeFiles':[MAP],'retainedTownPngs':len(pngs),'allTownArtByteIdentical':True,'worldAndPropsAndCollisionIdentical':True,'totalCycleLengthsIdentical':True,'uniquePosesIdentical':True,'concurrentForeignChangesPreserved':foreign});print('PASS six-frame cap:',counts)
def compiled():
    if read(ROOT/ACTIVE).get('revision') in ('town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-portal-center.py'),'compiled'],check=True);return
    verify();m=read(ROOT/MAP);build=ROOT/'build/web-desktop';uid=read(ROOT/(MAP+'.meta'))['uuid'];ps=list((build/'assets/resources').rglob(uid+'.json'))
    def contains(o,w):return o==w or (isinstance(o,dict) and any(contains(v,w) for v in o.values())) or (isinstance(o,list) and any(contains(v,w) for v in o))
    assert len(ps)==1 and contains(read(ps[0]),m),'Compiled map mismatch'
    textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if 'animation' in a}
    for t in textures:
        p=ROOT/'assets/resources'/(t+'.png');uid=read(str(p)+'.meta')['uuid'];found=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(found)==1 and sha(found[0])==sha(p),t
    save(REPORT/'compiled.json',{'status':'pass','mapFrameCountsVerified':True,'scenePngs':len(textures),'sourcePath':str(ps[0].relative_to(build))});print('PASS compiled map and',len(textures),'unchanged scene PNGs')
def snapshot():
    src=ROOT/'build/web-desktop';dst=OUT/'build-final';assert not dst.exists()
    before={p.relative_to(src).as_posix():sha(p) for p in src.rglob('*') if p.is_file()};assert 'index.html' in before;shutil.copytree(src,dst);assert all(sha(src/p)==h and sha(dst/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'path':str(dst),'port':9524});print('stable complete build',len(before),'files')

# The current accepted town supersedes historical runtime installers.

# Latest road floor artwork extends and preserves the accepted greenery scene.
if __name__ == '__main__':
    import sys as _road_sys, subprocess as _road_sub, json as _road_json
    from pathlib import Path as _RoadPath
    _road_root = _RoadPath(__file__).resolve().parents[1]
    _road_active = _road_json.loads((_road_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _road_active.get('revision') == 'town-road-ground-dressing-20261115':
        _road_cmd = _road_sys.argv[1] if len(_road_sys.argv)>1 else 'verify'
        if _road_cmd in ('verify','compiled','http_verify','scope','installed'):
            _road_cmd = 'verify' if _road_cmd in ('scope','installed') else _road_cmd
            _road_sys.exit(_road_sub.call([_road_sys.executable,'-X','utf8',str(_road_root/'tools/town-road-dressing.py'),_road_cmd]))
        raise SystemExit('Historical town writing disabled: preserve town-road-ground-dressing-20261115; use current source workflow.')

if __name__ == '__main__':
    import sys as _town_sys, subprocess as _town_sub
    from pathlib import Path as _TownPath
    import json as _town_json
    _town_root = _TownPath(__file__).resolve().parents[1]
    _town_active = _town_json.loads((_town_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _town_active.get('revision') == 'town-greenery-decoration-20261115':
        _town_cmd = _town_sys.argv[1] if len(_town_sys.argv)>1 else 'verify'
        if _town_cmd in ('verify','compiled','http_verify','scope','installed'):
            _town_cmd = 'verify' if _town_cmd in ('scope','installed') else _town_cmd
            _town_sys.exit(_town_sub.call([_town_sys.executable,'-X','utf8',str(_town_root/'tools/town-decoration.py'),_town_cmd]))
        raise SystemExit('Historical town writing is disabled: preserve town-greenery-decoration-20261115; use the current authoring workflow.')

if __name__=='__main__':globals()[sys.argv[1]]()

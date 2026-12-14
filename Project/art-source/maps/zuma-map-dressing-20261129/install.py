"""Install the checked Zuma layer and rebake only its combat minimap."""
import importlib.util
import json
from pathlib import Path
import os

from PIL import ImageEnhance

from compose import HERE, PROJECT, PARENT, RES, OUTPUT, read, sha, write


def replace_json(path, data, expected):
    old = path.read_bytes()
    if old != expected:
        raise ValueError('Concurrent change: ' + str(path))
    text = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    if b'\r\n' in old:
        text = text.replace('\n','\r\n')
    replace(path,text.encode(),old)


def replace(path, value, expected):
    if path.read_bytes() != expected:
        raise ValueError('Concurrent change: ' + str(path))
    if value != expected:
        staging = path.with_name(path.name+'.'+HERE.name+'.tmp')
        staging.write_bytes(value)
        os.replace(staging,path)


def main():
    live = RES/'data/maps/woma-temple.json'
    baseline = HERE/'before/woma-temple.json'
    original = read(baseline)
    candidate = read(OUTPUT/'candidate.json')
    nav = read(OUTPUT/'native-navigation.json')
    assert nav['passed'] and read(OUTPUT/'navigation/nav-report.json')['status']=='pass'
    bundle=read(OUTPUT/'map-bundle.json')
    assert bundle['material_map']['sha256']==sha(OUTPUT/'collision-materials.png')
    assert candidate['collisionGrid']==original['collisionGrid']
    prior = read(HERE/'registration.json') if (HERE/'registration.json').is_file() else {}
    assert sha(live) in (sha(baseline), prior.get('mapSha256')) or read(live)==candidate
    assert candidate['scene']['registrySha256']==sha(HERE/'dressing.json')
    spec=importlib.util.spec_from_file_location('minimap_baker',PROJECT/'tools/bake-combat-minimaps.py')
    baker=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(baker)
    minimap=RES/'art/combat-minimap/woma-temple.png'
    master=baker.SOURCE/minimap.name
    im=baker.bake_scene(candidate['scene'],candidate['width'],candidate['height'])
    baked=OUTPUT/'minimap.png'
    ImageEnhance.Color(im).enhance(.72).save(baked)
    for p in (minimap,master):
        assert sha(p) in (sha(HERE/'before'/minimap.name),sha(baked),prior.get('combatMinimap',{}).get('sha256')), p
    for a in candidate['scene']['assets'].values():
        assert sha(RES/(a['texture']+'.png'))==a['sha256'],a['texture']
    live_bytes=live.read_bytes()
    if read(live)!=candidate:
        replace_json(live,candidate,live_bytes)
    for p in (minimap,master):
        replace(p,baked.read_bytes(),p.read_bytes())
    manifest=PROJECT/'resource-manifest.json'
    old=manifest.read_bytes()
    content=json.loads(old)
    entries={e['path']:e for e in content['resources']}
    for p in (live,minimap):
        entry=entries[p.relative_to(PROJECT).as_posix()]
        entry['sha256']=sha(p)
        entry['sourceSha256']=sha(Path(entry['source']))
    replace_json(manifest,content,old)
    receipt=baker.SOURCE/'source.json'
    old=receipt.read_bytes()
    content=json.loads(old)
    content['inputs']['womaTemple']['sha256']=sha(live)
    item=next(v for v in content['receipts'] if v['runtime']==minimap.relative_to(PROJECT).as_posix())
    item['sha256']=sha(minimap)
    replace_json(receipt,content,old)
    source=(HERE/'registration.json').relative_to(PROJECT).as_posix()
    for name in ('zuma-temple-active.json','woma-temple-active.json'):
        p=HERE.parent/name
        old=p.read_bytes()
        meta=json.loads(old)
        assert meta['revision'] in (PARENT.name,HERE.name)
        if meta['revision']==PARENT.name:
            meta.update(previousSource=meta['source'],parentRevision=PARENT.name,revision=HERE.name,
                        sourceRevision=HERE.name,source=source,placementSource=source,decorationRevision=HERE.name,
                        tool=(HERE/'compose.py').relative_to(PROJECT).as_posix())
            replace_json(p,meta,old)
    layer=read(HERE/'dressing.json')
    refs=['woma-forest-temple','centipede-cave','demon-dragon-wasteland','plague-land']
    record=dict(revision=HERE.name,parent=PARENT.name,mapId=candidate['id'],map=live.relative_to(PROJECT).as_posix(),
                beforeMapSha256=sha(baseline),mapSha256=sha(live),
                art_source='existing',references=[f'assets/resources/data/maps/{n}.json' for n in refs],
                originalPlacements=len(original['scene']['props']),addedPlacements=len(layer['props']),
                totalPlacements=len(candidate['scene']['props']),propsOnExistingSolidBases=len(layer['solidBases']),
                changedCollisionCells=0,
                floorChunks=len(candidate['scene']['floorChunks']),originalLayout=original['scene']['sourceMapId'],
                artReceipts={k:v for k,v in candidate['scene']['assets'].items() if k in {p['assetId'] for p in layer['props']}},
                placements='dressing.json',placementsSha256=sha(HERE/'dressing.json'),
                combatMinimap={'runtime':item['runtime'],'source':item['master'],'sha256':item['sha256']},
                coverage=read(OUTPUT/'coverage.json'),nativeNavigation=nav)
    write(HERE/'registration.json',record)
    print('Installed',record['totalPlacements'],'props, map SHA',sha(live),'minimap SHA',sha(minimap))


if __name__=='__main__':
    main()

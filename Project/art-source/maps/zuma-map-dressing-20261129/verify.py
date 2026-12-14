"""Read-only checks shared by the current and historical Zuma authoring tools."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from urllib.request import urlopen

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[2]
RES=PROJECT/'assets/resources'


def read(p):
    return json.loads(p.read_bytes())


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=('verify','scope','compiled','http_verify'),default='verify',nargs='?')
    action=parser.parse_args().action
    reg=read(HERE/'registration.json')
    source=PROJECT/reg['map']
    m=read(source)
    before=read(HERE/'before/woma-temple.json')
    scene=m['scene']
    layer=read(HERE/'dressing.json')
    assert digest(HERE/'dressing.json')==scene['registrySha256']==reg['placementsSha256']
    assert m['revision']==reg['revision'] and m['id']==reg['mapId']
    assert scene['props']==before['scene']['props']+layer['props']
    for key in ('floorChunks','scaleBasis','sourceWidth','sourceHeight','displayScale','background'):
        assert scene[key]==before['scene'][key],key
    for key in ('width','height','heroSpawn','collisionGrid','obstacles'):
        assert m[key]==before[key],key
    for key,a in scene['assets'].items():
        assert digest(RES/(a['texture']+'.png'))==a['sha256'],key
    mini=reg['combatMinimap']
    assert digest(PROJECT/mini['source'])==digest(PROJECT/mini['runtime'])==mini['sha256']
    if action in ('compiled','http_verify'):
        published=PROJECT/'build/mobile-web'
        release=read(published/'current.json')['release']
        build=published/release
        uid=read(source.with_suffix('.json.meta'))['uuid']
        file,=(build/'assets/resources/import'/uid[:2]).glob(uid+'.*.json')
        assert read(file)[5][0][2]==m,'compiled map'
        uid=read((PROJECT/mini['runtime']).with_suffix('.png.meta'))['uuid']
        texture,=(build/'assets/resources/native'/uid[:2]).glob(uid+'.*.webp')
        stage=PROJECT/'temp/mobile-web-project/assets/resources/art/combat-minimap/woma-temple.webp'
        assert digest(texture)==digest(stage),'compiled minimap'
        if action=='http_verify':
            origin=os.environ.get('ZUMA_QA_URL','http://127.0.0.1:9400').rstrip('/')
            for asset in (file,texture):
                url=origin+'/v/'+release+'/'+asset.relative_to(build).as_posix()
                with urlopen(url,timeout=15) as response:
                    assert response.read()==asset.read_bytes(),url
    print('PASS',action,m['name'],len(scene['props']),'placements')


if __name__=='__main__':
    main()

"""Verify the active player map and its actual HTTP content routes."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from PIL import Image

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[2]
OUT=PROJECT.parent/"outputs"/HERE.name
RES=PROJECT/"assets/resources"
def read(p):return json.loads(p.read_text("utf-8-sig"))
release=read(PROJECT/"build/mobile-web/current.json")["release"]
root=PROJECT/"build/mobile-web"/release
routes=read(root/"content-routes.json")
scene=read(HERE/"installed-map.json")
reachable={c["texture"] for c in scene["scene"]["floorChunks"]}
reachable.update(a.get("animation",a)["texture"] for a in scene["scene"]["assets"].values())
jobs=[]
def entry(source,bundle,kind,suffix):
    uid=read(source.with_suffix(source.suffix+".meta"))["uuid"]
    matches=list((root/"assets"/bundle/kind/uid[:2]).glob(uid+".*."+suffix))
    assert len(matches)==1,(source,matches)
    path=matches[0];relative=path.relative_to(root).as_posix()
    url="http://127.0.0.1:9400/v/0000000000000000/"+routes["overrides"].get(relative,relative)
    jobs.append((relative,path,url))
    return path
for key in sorted(reachable|{"art/mengzhong-frontier-waystone"}):
    source=RES/(key+".png")
    bundle="map-mengzhong" if key in reachable else "resources"
    compiled=entry(source,bundle,"native","webp")
    with Image.open(source) as a,Image.open(compiled) as b:assert a.size==b.size
    staged=PROJECT/"temp/mobile-web-project/assets"/bundle/(key+".webp")
    assert compiled.read_bytes()==staged.read_bytes(),key
for key in ["data/maps/mengzhong","data/mengzhong-npcs"]:
    source=RES/(key+".json")
    compiled=entry(source,"resources","import","json")
    assert read(compiled)[5][0][2]==read(source)
assert read(RES/"data/maps/mengzhong.json")==scene
def http(job):
    name,path,url=job
    with urlopen(url,timeout=30) as r:data=r.read()
    assert data==path.read_bytes(),name
    return [name,hashlib.sha256(data).hexdigest()]
with ThreadPoolExecutor(max_workers=6) as pool: checks=dict(pool.map(http,jobs))
assert release==read(PROJECT/"build/mobile-web/current.json")["release"]
(OUT/"published.json").write_text(json.dumps(dict(release=release,files=checks),indent=2),encoding="utf8")
print('PASS player',release,len(checks),'matching active HTTP files')

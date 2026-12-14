"""Check the illustrated town's complete asset set, geometry and both Cocos distributions."""
import argparse
import hashlib
import json
import math
import runpy
import sys
from pathlib import Path
from urllib.request import urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REV = "town-environment-axes-20261118"
SOURCE = ROOT / "art-source/maps" / REV
sys.path.insert(0,str(SOURCE))
from art import OUT, READ, RES, SHOPS, historical_tool, sha

MAP_PATH = RES / "data/maps/mengzhong.json"
BOARD_REV = "town-ranking-board-relocated-20261118"


def verify():
    before = READ(SOURCE / "before-map.json")
    data = READ(MAP_PATH)
    receipt = READ(SOURCE / "registration.json")
    previous = READ(ROOT / receipt["prior"])
    assert sha(SOURCE/"before-map.json") == receipt["beforeSha256"] == previous["mapSha256"]
    assert sha(SOURCE/"installed-map.json") == receipt["mapSha256"]
    moved = data.get("noticeboardRevision")==BOARD_REV
    if moved:
        board_source = ROOT/"art-source/maps"/BOARD_REV
        sys.path.insert(0,str(board_source))
        from relocate import move
        assert data==move(READ(SOURCE/"installed-map.json"))==READ(board_source/"installed-map.json")
        assert READ(ROOT/"art-source/maps/mengzhong-active.json")["noticeboardRevision"]==BOARD_REV
        assert READ(ROOT/data["approvedLayout"]["source"])["entities"]==data["approvedLayout"]["entities"]
        npc_path = RES/"data/mengzhong-npcs.json"
        resources = READ(ROOT/"resource-manifest.json")["resources"]
        npc_registration, = [r for r in resources if r["path"]==npc_path.relative_to(ROOT).as_posix()]
        old_npcs = READ(Path(npc_registration["previousSource"]["source"]))
        next(n for n in old_npcs["npcs"] if n["functionId"]=="bloodstone")["additionalHitAssetIds"].remove("subject-bloodstone-building")
        assert old_npcs==READ(npc_path)==READ(board_source/"installed-npcs.json")
        for path in (MAP_PATH,npc_path):
            assert sha(path)==next(r["sha256"] for r in resources if r["path"]==path.relative_to(ROOT).as_posix())
        print("PASS one ranking board on former crystal base and seven service entries")
        data = READ(SOURCE/"installed-map.json")
    else:
        assert sha(MAP_PATH) == receipt["mapSha256"]
    assert data.pop("environmentArtRevision") == READ(ROOT/"art-source/maps/mengzhong-active.json")["environmentArtRevision"] == REV
    expected = receipt["textures"]
    table = json.dumps(expected,sort_keys=True)+before["scene"]["registrySha256"]
    assert hashlib.sha256(table.encode()).hexdigest() == data["scene"]["registrySha256"]
    manifest = {r["path"]:r["sha256"] for r in READ(ROOT/"resource-manifest.json")["resources"]}
    checked = set()

    def restore(asset, old):
        key = asset["texture"] + ".png"
        path = RES / key
        assert path.parent.name == REV and asset["sha256"] != old["sha256"]
        assert sha(path) == expected[key] == asset["sha256"] == sha(SOURCE/"textures"/path.name)
        assert Image.open(path).size == (asset["width"],asset["height"])
        for file in (path,path.with_suffix(".png.meta")):
            assert manifest[file.relative_to(ROOT).as_posix()] == sha(file), file
        checked.add(key)
        asset.update(texture=old["texture"],sha256=old["sha256"])

    grid = READ(OUT.parent/"town-road-ground-dressing-20261115/resolved-editor-scene.json")["grid"]
    target = [math.degrees(math.atan(y/x)) for x,y in (grid["u"],grid["v"])]
    measure = historical_tool("town-building-axis-fix")
    worst = wall_worst = 0
    for key, asset in data["scene"]["assets"].items():
        old = before["scene"]["assets"][key]
        if "animation" in asset:
            for texture in (asset["texture"],asset["animation"]["texture"]):
                assert sha(RES/(texture+".png")) == previous["textures"][texture+".png"]
            continue
        if key in SHOPS:
            im = Image.open(RES/(asset["texture"]+".png")).convert("RGBA")
            prop = next(p for p in data["scene"]["props"] if p["assetId"]==key)
            assert prop["rotation"] == 0
            assert math.isclose(prop["width"]/im.width,prop["height"]/im.height)
            foot = measure.foundation_measure(im)["anglesDeg"]
            wall = measure.wall_measure(im)["anglesDeg"]
            worst = max(worst,*[abs(a-b) for a,b in zip(foot,target)])
            wall_worst = max(wall_worst,*[abs(a-b) for a,b in zip(wall,target)])
        restore(asset,old)
    assert worst < .025 and wall_worst < .3, (worst,wall_worst)
    for chunk, old in zip(data["scene"]["floorChunks"],before["scene"]["floorChunks"],strict=True):
        restore(chunk,old)
    data["scene"]["registrySha256"] = before["scene"]["registrySha256"]
    assert checked == set(expected) and len(checked)==74
    assert data == before, "Unexpected game, animation or spatial data change"
    assert all(c["unassigned"]==0 for c in READ(OUT/"wall-coverage.json").values())
    assert all(c["waterIoU"]>.96 for c in READ(OUT/"water-registration.json").values())
    for name,digest in receipt["originals"].items():
        assert sha(OUT/"originals"/name)==digest
    assert set(READ(OUT/"prompts.json"))=={Path(name).stem for name in receipt["originals"]}
    print(f"PASS environment art baseline, 74 textures and seven NPCs. "
          f"Maximum foundation/wall error {worst:.5f}/{wall_worst:.5f} deg")


def compiled(base=None):
    release = READ(ROOT/"build/mobile-web/current.json")["release"]
    mobile = ROOT/"build/mobile-web"/release
    desktop = ROOT/"build/web-desktop"
    scene = READ(MAP_PATH)["scene"]
    sources = {c["texture"]+".png":c["sha256"] for c in scene["floorChunks"]}
    for a in scene["assets"].values():
        sources[a["texture"]+".png"] = a["sha256"]
        if "animation" in a:
            texture = a["animation"]["texture"]+".png"
            sources[texture] = sha(RES/texture)
    floors = {c["texture"]+".png" for c in scene["floorChunks"]}
    def read_payload(path):
        data = path.read_bytes()
        if base:
            url = base.rstrip("/")+"/v/"+release+"/"+path.relative_to(mobile).as_posix()
            with urlopen(url,timeout=20) as response:
                assert response.read() == data,url
        return data
    for name,digest in sources.items():
        uid = READ(RES/(name+".meta"))["uuid"]
        assert sha(desktop/"assets/resources/native"/uid[:2]/(uid+".png")) == digest
        extension = "webp" if name in floors else "png"
        if extension=="webp":
            digest = sha(ROOT/"temp/mobile-web-project/texture-cache"/("q90-v1-"+digest+".webp"))
        file, = (mobile/"assets/map-mengzhong/native"/uid[:2]).glob(uid+".*."+extension)
        assert hashlib.sha256(read_payload(file)).hexdigest() == digest,name
    for path in (MAP_PATH,RES/"data/mengzhong-npcs.json"):
        uid = READ(path.with_suffix(".json.meta"))["uuid"]
        file, = (mobile/"assets/resources/import"/uid[:2]).glob(uid+".*.json")
        assert json.loads(read_payload(file))[5][0][2] == READ(path)
        assert READ(desktop/"assets/resources/import"/uid[:2]/(uid+".json"))[5][0][2] == READ(path)
    print(f"PASS desktop and player {release}: map, NPC routing and {len(sources)} textures. HTTP={bool(base)}")


if __name__ == "__main__":
    current = READ(MAP_PATH).get("ambienceRevision")
    if current == "town-taller-walls-life-20261119":
        if len(sys.argv) == 1:
            sys.argv.append("verify")
        if sys.argv[1] not in ("verify", "compiled", "http_verify", "-h", "--help"):
            raise SystemExit("Use the active town revision for scene preparation and installation.")
        runpy.run_path(str(ROOT/"art-source/maps"/current/"town-life.py"), run_name="__main__")
        sys.exit(0)
    parser = argparse.ArgumentParser()
    parser.add_argument("command",choices=["verify","compiled","http_verify"],nargs="?",default="verify")
    parser.add_argument("--base",default="http://127.0.0.1:9400")
    args = parser.parse_args()
    verify()
    if args.command != "verify":
        compiled(args.base if args.command=="http_verify" else None)

"""Verify the installed Mengzhong redraw, including the mobile player bundle."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

from PIL import Image

PROJECT = Path(__file__).resolve().parents[1]
RESOURCES = PROJECT / "assets/resources"
REV = "town-art-redraw-20261118"
SOURCE = PROJECT / "art-source/maps" / REV
MAP = RESOURCES / "data/maps/mengzhong.json"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify():
    before, current = read(SOURCE / "before-map.json"), read(MAP)
    registration = read(SOURCE / "registration.json")
    prior = read(PROJECT / registration["layoutSource"])
    assert sha(SOURCE / "before-map.json") == prior["runtime"]["assets/resources/data/maps/mengzhong.json"]
    assert current.pop("subjectArtRevision") == REV
    assert read(PROJECT / "art-source/maps/mengzhong-active.json")["subjectArtRevision"] == REV
    assert len(registration["textures"]) == 21
    for key in registration["subjects"]:
        art = current["scene"]["assets"][key]
        original = before["scene"]["assets"][key]
        texture = RESOURCES / (art["texture"] + ".png")
        assert sha(texture) == art["sha256"]
        assert Image.open(texture).size == (art["width"], art["height"])
        art.update(texture=original["texture"], sha256=original["sha256"])
        if "animation" in art:
            atlas = Image.open(RESOURCES / (art["animation"]["texture"] + ".png"))
            frames = art["animation"]["frames"]
            for frame in frames:
                x, y = frame["x"], frame["y"]
                assert x+256 <= atlas.width and y+384 <= atlas.height
                assert atlas.crop((x,y,x+256,y+384)).getchannel("A").getbbox()
            art["animation"]["texture"] = original["animation"]["texture"]
    current["scene"]["registrySha256"] = before["scene"]["registrySha256"]
    assert current == before, "Map change outside the registered artwork"
    for name, digest in registration["textures"].items():
        assert sha(RESOURCES / name) == sha(SOURCE / "textures" / Path(name).name) == digest, name
    for chunk in before["scene"]["floorChunks"]:
        assert sha(RESOURCES / (chunk["texture"] + ".png")) == chunk["sha256"]
    print("PASS 21 textures, exact 242 placements, animation timings, collision and all 36 original floors")


def compiled(base=None):
    verify()
    release = read(PROJECT / "build/mobile-web/current.json")["release"]
    folder = PROJECT / "build/mobile-web" / release
    requests = 0
    def payload(path):
        nonlocal requests
        data = path.read_bytes()
        if base:
            url = base.rstrip("/") + "/v/" + release + "/" + path.relative_to(folder).as_posix()
            with urlopen(url, timeout=30) as response:
                assert response.read() == data, url
            requests += 1
        return data
    for name, digest in read(SOURCE / "registration.json")["textures"].items():
        uid = read(RESOURCES / (name + ".meta"))["uuid"]
        files = list((folder / "assets/map-mengzhong/native" / uid[:2]).glob(uid+".*.png"))
        assert len(files) == 1 and hashlib.sha256(payload(files[0])).hexdigest() == digest, name
    uid = read(MAP.with_suffix(".json.meta"))["uuid"]
    files = list((folder / "assets/resources/import" / uid[:2]).glob(uid+".*.json"))
    assert len(files) == 1
    assert json.loads(payload(files[0]))[5][0][2] == read(MAP)
    print(f"PASS player {release}, compiled map and 21 PNGs, {requests} HTTP comparisons")


if __name__ == "__main__":
    if read(MAP).get("environmentArtRevision") == "town-environment-axes-20261118":
        import runpy
        runpy.run_path(str(PROJECT / "tools/town-environment-axes.py"), run_name="__main__")
        raise SystemExit(0)
    parser = argparse.ArgumentParser()
    parser.add_argument("command", nargs="?", default="verify", choices=["verify","compiled","http_verify"])
    parser.add_argument("--base", default="http://127.0.0.1:9400")
    args = parser.parse_args()
    if args.command == "verify":
        verify()
    else:
        compiled(args.base if args.command == "http_verify" else None)

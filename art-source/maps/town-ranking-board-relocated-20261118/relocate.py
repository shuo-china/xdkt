"""Relocate the existing ranking board onto the crystal's ground contact."""
import hashlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PREVIOUS = HERE.parent/"town-environment-axes-20261118"
MAP_PATH = ROOT/"assets/resources/data/maps/mengzhong.json"
NPC_PATH = ROOT/"assets/resources/data/mengzhong-npcs.json"
NOTICE = "town-noticeboard"
CRYSTAL = "subject-bloodstone-building"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path, value):
    data = (json.dumps(value,ensure_ascii=False,indent=2)+"\n").encode()
    temporary = path.with_suffix(path.suffix+".tmp")
    temporary.write_bytes(data)
    temporary.replace(path)


def move(data):
    scene = data["scene"]
    scene["props"] = [p for p in scene["props"] if p["assetId"]!=CRYSTAL]
    del scene["assets"][CRYSTAL]
    board, = [p for p in scene["props"] if p["assetId"]==NOTICE]
    blocks = data["landscape"]["blockers"]
    crystal, = [b for b in blocks if b["id"]=="bloodstone-building"]
    base, = [b for b in blocks if b["id"]=="noticeboard-base"]
    blocks.remove(crystal)
    cx,cy = crystal["center"]
    # Feet measured in the 515 x 768 illustrated sprite, from its top left.
    legs = ((94,681),(424,506))
    scale = board["scale"]
    left = cx-(legs[0][0]+legs[1][0])*scale/2
    top = cy-(legs[0][1]+legs[1][1])*scale/2
    board.update(x=left+board["width"]/2,y=top+board["height"],depth=cy)
    before_board_cells = read(HERE.parent/"town-noticeboard-balanced-large-20261113/processing-receipt.json")["newBlockedCells"]
    for name,(x,y) in zip(("a","b"),legs):
        base[name] = [left+x*scale,top+y*scale]
    data["landscape"]["blockers"] = blocks

    layout = data["approvedLayout"]
    entry, = [e for e in layout["entities"] if e["id"]=="bloodstone-building"]
    entry.update(id="noticeboard",label="排行榜公告板",group="ranking")
    board["gridFootprint"] = dict(col=entry["col"],row=entry["row"],columns=3,rows=3,wholeSpriteCentered=False)
    layout["source"] = (HERE/"layout.json").relative_to(ROOT).as_posix()
    layout["sha256"] = sha(HERE/"layout.json")

    # Both vacated regions are on open lawn. Release exactly the cells occupied by the two
    # removed footprints, retaining all other terrain, perimeter and decoration collisions.
    old_cells = {tuple(cell) for cell in before_board_cells}
    grid = data["collisionGrid"]
    cell_w = scene["sourceWidth"]/grid["columns"]
    cell_h = scene["sourceHeight"]/grid["rows"]
    ax,ay = base["a"]
    dx,dy = base["b"][0]-ax,base["b"][1]-ay
    for r,row in enumerate(grid["passable"]):
        updated = list(row)
        y = (r+.5)*cell_h
        for c,old in enumerate(row):
            x = (c+.5)*cell_w
            if (r,c) in old_cells or math.hypot(x-cx,y-cy)<=crystal["radius"]+12:
                assert old=="0"
                updated[c]="1"
            t = max(0,min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)))
            if math.hypot(x-ax-t*dx,y-ay-t*dy)<=base["radius"]+14:
                updated[c]="0"
        grid["passable"][r]="".join(updated)
    data["noticeboardRevision"] = HERE.name
    scene["registrySha256"] = hashlib.sha256(json.dumps(scene["assets"],sort_keys=True).encode()).hexdigest()
    return data


def install():
    prior = read(PREVIOUS/"installed-map.json")
    assert read(MAP_PATH)==prior
    npc = read(NPC_PATH)
    west, = [n for n in npc["npcs"] if n["functionId"]=="bloodstone"]
    west["additionalHitAssetIds"].remove(CRYSTAL)
    assert west["additionalHitAssetIds"]==["cottage-east"]
    old_layout = prior["approvedLayout"]
    placements = [dict(e) for e in old_layout["entities"]]
    next(e for e in placements if e["id"]=="bloodstone-building").update(id="noticeboard",label="排行榜公告板",group="ranking")
    save(HERE/"layout.json",dict(previousSource=old_layout["source"],previousSha256=old_layout["sha256"],entities=placements))
    current = move(prior)
    assert current["approvedLayout"]["entities"]==placements
    manifest_path = ROOT/"resource-manifest.json"
    manifest = read(manifest_path)
    for path,source,updated in ((MAP_PATH,HERE/"installed-map.json",current),(NPC_PATH,HERE/"installed-npcs.json",npc)):
        rel = path.relative_to(ROOT).as_posix()
        index, = [i for i,row in enumerate(manifest["resources"]) if row["path"]==rel]
        old = manifest["resources"][index]
        assert old["sha256"]==sha(path)
        save(source,updated)
        save(path,updated)
        manifest["resources"][index] = dict(path=rel,source=source.as_posix(),sha256=sha(path),
                sourceSha256=sha(source),artSource=HERE.name,previousSource=old)
    save(manifest_path,manifest)
    active_path = ROOT/"art-source/maps/mengzhong-active.json"
    active = read(active_path)
    active.update(noticeboardRevision=HERE.name,noticeboardSource=(HERE/"layout.json").relative_to(ROOT).as_posix())
    save(active_path,active)


if __name__=="__main__":
    install()

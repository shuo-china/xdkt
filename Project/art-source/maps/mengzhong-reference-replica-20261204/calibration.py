"""Source artwork is registered by reference pixels, measured to the game actor, with one uniform scale."""
from pathlib import Path
import hashlib
import json

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
OLD = HERE.parent / "mengzhong-front-square-20261204"
REV = HERE.name
OUT = PROJECT.parent / "outputs" / REV
TEXTURES = HERE / "textures"
DEST = RES / "maps" / REV
MAP = RES / "data/maps/mengzhong.json"
SERVICES = RES / "data/mengzhong-npcs.json"
DESIGN = HERE / "design.png"
WORLD = 124.8
PPU = 64
EXTENT = WORLD * PPU
SCALE = 2.6
CENTER = (627, 616)
SPAWN = {"x": 0, "y": -1.6}
RADIUS = 3.8
ORIGIN = (1818,1840)
TEXTURES.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True, parents=True)

def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))

def save(path, data):
    raw = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if not path.exists() or path.read_bytes()!=raw:
        tmp=path.with_suffix(path.suffix+".writing")
        tmp.write_bytes(raw)
        tmp.replace(path)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def source(x,y):
    return [round(EXTENT/2+(x-CENTER[0])*SCALE,5),round(EXTENT/2+(y-CENTER[1])*SCALE,5)]

def world(x,y):
    return {"x":round((x-CENTER[0])*SCALE/PPU,6),"y":round((CENTER[1]-y)*SCALE/PPU,6)}

# Each foot is a physical mark at a working counter, independent of the four people in the painting.
# name, service ID, NPC editor ID, NPC texture ID, building editor ID, doorway asset, foot, customer approach, figure height
PEOPLE = [
    ("smith","north","smith-npc","subject-smith-npc","smith-building","subject-smith-building",(315,778),(360,811),44),
    ("bloodstone","west","bloodstone-npc","subject-bloodstone-npc","cottage-east","cottage-east",(941,321),(881,348),41),
    ("vip","east","vip-npc","subject-vip-npc","cottage-west","cottage-west",(409,296),(367,314),43),
    ("bestiary","bestiary","recycle-npc","subject-recycle-npc","merchant-building","subject-merchant-building",(892,938),(933,953),41),
    ("tailor","tailor","tailor-visitor","tailor-visitor","tailor-building","tailor-building",(868,779),(914,810),41),
    ("jeweller","jeweller","gemshop-npc","gemshop-npc","gemshop-building","gemshop-building",(949,567),(900,598),40),
    ("weapons","weapons","weapon-seller-npc","weapon-seller-npc","weapon-shop","weapon-storefront",(303,570),(347,603),42),
]

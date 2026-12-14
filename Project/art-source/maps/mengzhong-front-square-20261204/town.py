"""Authored layout in world units. X runs east and V runs south on the screen."""
from dataclasses import dataclass
from pathlib import Path
import hashlib
import importlib.util
import json
import math

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / "assets/resources"
REV = HERE.name
OLD = HERE.parent / "mengzhong-doorsteps-20261204"
OUT = PROJECT.parent / "outputs" / REV
TEXTURES = HERE / "textures"
DEST = RES / "maps" / REV
MAP = RES / "data/maps/mengzhong.json"
SERVICES = RES / "data/mengzhong-npcs.json"
WORLD = 124.8
PPU = 64
EXTENT = WORLD * PPU
FLOOR_SIZE = 6144
WALL = 33.5
PLAZA = 5.25
STREET = 2.35
RING = 29.75
SPAWN = {"x": 0, "y": -3.2}


@dataclass(frozen=True)
class Shop:
    editor: str
    asset: str
    service: str
    npc: str
    label: str
    x: float
    v: float
    width: float
    counter: float


# The counter is the horizontal service position as a fraction of the facade width.
SHOPS = (
    Shop("weapon-shop", "weapon-storefront", "weapons", "weapon-seller-npc", "武器店", -14.5,-4.3, 9.2, .20),
    Shop("gemshop-building", "gemshop-building", "jeweller", "gemshop-npc", "首饰店", 14.5,-4.3, 8.8, -.17),
    Shop("smith-building", "subject-smith-building", "north", "smith-npc", "强化铁匠铺", -14.5,10.6, 10.0, -.085),
    Shop("tailor-building", "tailor-building", "tailor", "tailor-visitor", "服装店", 14.5,10.6, 9.0, .20),
    Shop("cottage-west", "cottage-west", "east", "vip-npc", "会员庭院", -16.6,-20.0, 12.5, -.16),
    Shop("cottage-east", "cottage-east", "west", "bloodstone-npc", "血石工坊", 16.6,-20.0, 12.2, -.16),
    Shop("merchant-building", "subject-merchant-building", "bestiary", "recycle-npc", "图鉴商人小院", 16.6,24.5, 11.6, -.18),
)

# (id, left, top, right, bottom, front entrance x)
YARDS = (
    ("vip-yard",-25.6,-29.1,-7.6,-15.8,-16.6),
    ("bloodstone-yard",7.6,-29.1,25.6,-15.8,16.6),
    ("bestiary-yard",7.6,16.8,25.6,28.25,16.6),
)
# Floor spurs have rounded junctions. Each connects to an avenue or the ring.
PATHS = (
    ((-16.6,-19.9),(-16.6,-14.1),(-23.7,-14.1),(-23.7,0)),
    ((16.6,-19.9),(16.6,-14.1),(23.7,-14.1),(23.7,0)),
    ((-14.5,10.8),(-14.5,12.2),(0,12.2)),
    ((14.5,10.8),(14.5,12.2),(0,12.2)),
    ((16.6,24.5),(16.6,29.75)),
)
PONDS = (("pond-main","existing",-18.8,21.5,12.5),("pond-small","south",-10.2,25.5,6.3))
LANTERNS = ((-3.40,-6.65),(3.40,-6.65),(-3.40,6.70),(3.40,6.70))


def read(p):
    return Path(p).read_text(encoding="utf-8-sig")


def load(p):
    return json.loads(read(p))


def save(p, value):
    p = Path(p)
    raw = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if p.exists() and p.read_bytes() == raw:
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    temporary = p.with_suffix(p.suffix + ".writing")
    temporary.write_bytes(raw)
    temporary.replace(p)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def legacy_module(name, p):
    spec = importlib.util.spec_from_file_location(name, p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def source(x, v):
    return [round(EXTENT/2 + x*PPU, 5), round(EXTENT/2 + v*PPU, 5)]


def game(x, v):
    return {"x": round(x, 5), "y": round(-v, 5)}


def distance_segment(x, y, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    t = ((x-a[0])*dx + (y-a[1])*dy) / (dx*dx + dy*dy)
    t = min(1, max(0, t))
    return math.hypot(x-a[0]-t*dx, y-a[1]-t*dy)

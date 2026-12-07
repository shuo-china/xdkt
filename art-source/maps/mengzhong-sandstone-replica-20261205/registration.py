"""Geometry measured in the 1254-pixel approved sandstone design."""

from dataclasses import replace
from pathlib import Path
import sys

import cv2
import numpy as np
from scipy import ndimage

HERE = Path(__file__).resolve().parent
LEGACY = HERE.parent / "mengzhong-reference-replica-20261204"
sys.path.insert(0, str(LEGACY))
from silhouettes import make, pieces as legacy_pieces  # noqa: E402

WORLD = 149.76
PPU = 64
EXTENT = WORLD * PPU
SCALE = 3.12
CENTER = (627, 616)
CELLS = 600


def source(x, y):
    return [round(EXTENT / 2 + (x - CENTER[0]) * SCALE, 5),
            round(EXTENT / 2 + (y - CENTER[1]) * SCALE, 5)]


def world(x, y):
    return {"x": round((x - CENTER[0]) * SCALE / PPU, 6),
            "y": round((CENTER[1] - y) * SCALE / PPU, 6)}


def move_piece(piece, sx, sy, dx, dy):
    def move(points):
        return [(round(x * sx + dx), round(y * sy + dy)) for x, y in points]
    return replace(piece, points=move(piece.points), holes=tuple(move(h) for h in piece.holes),
                   depth=round(piece.depth * sy + dy))


def architecture():
    transforms = {
        "weapon-storefront": (.95, .92, -32, 16),
        "gemshop-building": (.95, .91, 85, 19),
        "subject-smith-building": (.95, .96, -15, 31),
        "tailor-building": (.95, .93, 84, 56),
        "subject-merchant-building": (.93, .89, 62, 110),
        "south-residence": (.86, .87, 120, 136),
        "laundry-line": (1, 1, 0, 0),
        "cottage-west": (.84, .84, 49, 31),
        "cottage-east": (.90, .90, 98, 19),
    }
    selected = []
    for p in legacy_pieces():
        key = p.key
        if key in transforms:
            selected.append(move_piece(p, *transforms[key]))
        elif key.startswith("vip-") or key in ("courtyard-blossom", "north-yard-greenery"):
            selected.append(move_piece(p, *transforms["cottage-west"]))
        elif key.startswith("workshop-") and p.role != "tree":
            selected.append(move_piece(p, *transforms["cottage-east"]))
        elif key.startswith("tower-") or key in ("north-gate", "south-gate"):
            selected.append(p)
        elif key.startswith(("north-wall-", "south-wall-")):
            selected.append(p)

    selected.append(make("outdoor-anvil", "workshop-detail", 796,
        "347 769 374 769 382 774 378 781 371 784 373 792 370 796 349 798 345 794 348 785 344 779",
        edge=2))
    for side, (left, right) in {"west": (55, 83), "east": (1170, 1198)}.items():
        for i, (top, bottom) in enumerate(((97, 313), (313, 510), (510, 676), (676, 870), (870, 1083))):
            pts = f"{left} {top} {right} {top} {right} {bottom} {left} {bottom}"
            selected.append(make(f"{side}-wall-{i}", "city-wall", bottom - 1, pts, edge=2))
    return selected


# The trunk seat, and the smallest silhouette window which contains the crown.
TREES = [
    ("courtyard-west-tree", 212, 222, 193, 174, 245, 228),
    ("courtyard-north-tree", 247, 268, 224, 201, 282, 277),
    ("courtyard-east-tree", 471, 242, 447, 191, 497, 245),
    ("courtyard-side-tree", 177, 353, 151, 297, 200, 359),
    ("courtyard-front-left-tree", 278, 377, 248, 346, 302, 383),
    ("courtyard-front-right-tree", 416, 378, 392, 341, 445, 385),
    ("inn-north-tree", 1060, 231, 1032, 178, 1088, 240),
    ("inn-east-tree", 1068, 352, 1037, 295, 1100, 360),
    ("pond-north-tree", 149, 741, 126, 690, 175, 748),
    ("pond-west-tree", 176, 881, 140, 822, 208, 888),
    ("pond-south-tree", 178, 972, 147, 923, 199, 977),
    ("residence-north-tree", 1015, 883, 979, 814, 1048, 889),
    ("residence-east-tree", 1072, 1009, 1044, 948, 1104, 1015),
]


def blockers(rgb):
    features = []

    def rect(name, x, y, right, bottom):
        features.append((name, [(x, y), (right, y), (right, bottom), (x, bottom)]))

    for key, x, y, r, b in (
        ("north-gate", 563, 91, 689, 128), ("south-gate", 552, 1112, 701, 1154),
        ("weapon-shop", 212, 495, 369, 533), ("gemshop-building", 889, 489, 1031, 531),
        ("smith-building", 203, 729, 398, 769), ("tailor-building", 865, 730, 1049, 771),
        ("cottage-west", 280, 239, 451, 269), ("vip-wing", 209, 306, 323, 340),
        ("cottage-east", 850, 264, 1001, 292), ("workshop-wing", 774, 243, 832, 269),
        ("merchant-building", 763, 892, 1033, 933), ("south-residence", 758, 1000, 891, 1035),
        ("vip-left", 206, 258, 215, 358), ("vip-right", 477, 249, 487, 362),
        ("vip-fence-left", 207, 349, 341, 365), ("vip-fence-right", 379, 349, 487, 366),
        ("inn-left", 766, 254, 774, 351), ("inn-right", 1001, 267, 1011, 352),
        ("inn-front-left", 767, 350, 827, 355), ("inn-front-right", 873, 350, 1010, 355),
        ("inn-table-west", 844, 317, 860, 322), ("inn-table-east", 913, 313, 929, 320),
        ("inn-cookware", 953, 294, 987, 323), ("anvil-base", 351, 787, 376, 795),
        ("laundry-west", 947, 1030, 955, 1037), ("laundry-east", 1021, 1029, 1029, 1037),
    ):
        rect(key, x, y, r, b)
    for key, x, y, *_ in TREES:
        rect(key, x - 4, y - 7, x + 4, y + 1)
    mask_rgb = np.ascontiguousarray(rgb[884:1036, 227:480])
    h, s, _ = np.moveaxis(cv2.cvtColor(mask_rgb, cv2.COLOR_RGB2HSV), 2, 0)
    water = np.uint8((h > 46) & (h < 112) & (s > 50)) * 255
    expanded = cv2.morphologyEx(water, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8))
    outline = max(cv2.findContours(expanded, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0],
                  key=cv2.contourArea)
    pond = (cv2.approxPolyDP(outline, 2.4, True).reshape(-1, 2) + [227, 884]).tolist()
    features.append(("pond-main", pond))
    return features


def collision(features):
    used = np.zeros((CELLS, CELLS), np.uint8)
    step = EXTENT / CELLS

    def project(poly):
        return np.rint((np.array([source(*p) for p in poly]) / step - .5) * 256).astype(np.int32)

    # Both side stone walls are continuous. The gate doors still have visible closed leaves.
    cv2.fillPoly(used, [project([(83, 102), (1170, 102), (1170, 1100), (83, 1100)])], 1, shift=8)
    for _, polygon in features:
        cv2.fillPoly(used, [project(polygon)], 0, shift=8)
    rr, cc = np.mgrid[-4:5, -4:5]
    cell = WORLD / CELLS
    kernel = np.hypot(np.maximum(abs(rr) - .5, 0) * cell,
                      np.maximum(abs(cc) - .5, 0) * cell) < .54
    sampled = np.zeros_like(kernel)
    sampled[4, 4] = True
    for angle in np.arange(8) * np.pi / 4:
        dr, dc = np.rint(.54 / cell * np.array([np.sin(angle), np.cos(angle)])).astype(int)
        sampled[4 + dr, 4 + dc] = True
    sealed = 0
    for _ in range(8):
        stray = np.zeros_like(used, dtype=bool)
        for footprint in (kernel, sampled):
            legal = ndimage.binary_erosion(used, footprint)
            labels, _ = ndimage.label(legal)
            root = labels[CELLS // 2, CELLS // 2]
            assert root > 0
            stray |= legal & (labels != root)
        if not stray.any():
            break
        assert stray.sum() < 48, f"Disconnected standing area: {stray.sum()} cells"
        sealed += int(stray.sum())
        used[stray] = 0
    else:
        raise ValueError("Collision cleanup failed to settle")
    return {
        "columns": CELLS, "rows": CELLS, "originX": -WORLD / 2, "originY": WORLD / 2,
        "cellWidth": cell, "cellHeight": cell,
        "passable": ["".join("1" if v else "0" for v in row) for row in used],
    }, sealed

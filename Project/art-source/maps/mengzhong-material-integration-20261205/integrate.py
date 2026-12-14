"""Replace Mengzhong's painted ground with native materials and harmonize its scenery."""

from pathlib import Path
import hashlib
import json
import sys

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
OUT = PROJECT.parent / "outputs" / HERE.name
PREVIOUS = HERE.parent / "mengzhong-sandstone-replica-20261205"
RES = PROJECT / "assets" / "resources"
REVISION = HERE.name
TEXTURES = HERE / "textures"
REFERENCE_SIZE = 1254
PANEL_SCALE = 3
FLOOR_SIZE = 1024

sys.path.insert(0, str(PREVIOUS))
from assemble import matte_slice, register  # noqa: E402


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    stage = path.with_suffix(path.suffix + ".writing")
    stage.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    stage.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def image(path, mode="RGB"):
    with Image.open(path) as value:
        return np.array(value.convert(mode))


def grade(pixels):
    """A shared light/stone/wood response for visible ground detail and transparent scenery."""
    hsv = cv2.cvtColor(np.ascontiguousarray(pixels), cv2.COLOR_RGB2HSV).astype(np.float32)
    hue, saturation, value = np.moveaxis(hsv, 2, 0)
    green = np.clip(1 - abs(hue - 39) / 17, 0, 1) * np.clip((saturation - 65) / 80, 0, 1)
    warm = np.clip(1 - abs(hue - 22) / 29, 0, 1) * (1 - green)
    hue += green * 8
    saturation *= 1 - green * .40 - warm * .29
    value *= 1 - green * .19 - warm * .095
    return cv2.cvtColor(np.uint8(np.clip(hsv, 0, 255)), cv2.COLOR_HSV2RGB)


def atlas_materials():
    atlas = image(HERE / "originals" / "terrain.png")
    cy, cx = np.asarray(atlas.shape[:2]) // 2
    grass = cv2.resize(atlas[12:cy-12, 12:cx-12], (256, 256), interpolation=cv2.INTER_AREA)
    grass = np.uint8(np.clip(grass.astype(np.int16) + [0, 4, 0], 0, 255))
    grass = np.concatenate((grass, grass[:, ::-1]), axis=1)
    grass = np.concatenate((grass, grass[::-1]), axis=0)
    # One actual period per row of the generated staggered paver plate. The horizontal margins
    # meet on a join in the even rows and through the centre of a paving stone in odd rows.
    stone = cv2.resize(atlas[:cy, cx:], (256, 286), interpolation=cv2.INTER_AREA)
    recessed = stone.astype(np.float32) - cv2.GaussianBlur(stone, (0, 0), 2.6)
    stone = np.uint8(np.clip(stone + recessed * .35 + [5, 4, 2], 0, 255))
    # The first band in the edging panel is a row of equal-length cap blocks.
    edge_strip = atlas[cy+1:cy+79, 1:cx]
    edge = cv2.resize(edge_strip, (435, 34), interpolation=cv2.INTER_AREA)
    dust = cv2.resize(atlas[cy + 12:-12, cx + 12:-12], (348, 348), interpolation=cv2.INTER_AREA)
    return grass, stone, edge, dust


def base_masks(design):
    h, s, v = np.moveaxis(cv2.cvtColor(design, cv2.COLOR_RGB2HSV), 2, 0)
    coverage = cv2.imread(str(PREVIOUS / "object-coverage.png"), cv2.IMREAD_GRAYSCALE)
    # Restrict open pavement to material connected to the street network, plus the original ring.
    # Green pixels between yards and pathways stay separate even where the shapes meet obliquely.
    paved = np.uint8((h >= 8) & (h <= 29) & (s > 29) & (v > 128) & (coverage < 127))
    paved = cv2.morphologyEx(paved, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    _, labels, _, _ = cv2.connectedComponentsWithStats(paved)
    region = np.zeros_like(paved)
    paved_seats = [(627,611),(627,17),(627,1230),(844,328),
                    (113,162),(1141,162),(102,989),(1155,989)]
    for x, y in paved_seats:
        nearby = labels[y-3:y+4,x-3:x+4].ravel()
        present = np.bincount(nearby)
        if len(present) > 1:
            key = int(np.argmax(present[1:])) + 1
            region[labels == key] = 255
    region[(coverage > 0) & (h >= 10) & (h <= 27) & (v > 151)] = 0
    # These four approved forecourt areas contain restoration patches from the painted
    # character removal. They are in the same stone course regardless of old RGB variation.
    for l,t,r,b in ((379,502,432,567),(820,503,872,568),(399,745,447,806),(816,745,864,807)):
        region[t:b,l:r] = 255
    # The original courses split the main street from the four forecourts. Their measured
    # contours are data; the fill and individual paver joins come from the painted atlas.
    horizontal = np.zeros_like(region)
    vertical = np.zeros_like(region)
    for x0, x1, y in ((81,448,578),(81,448,651),(805,1172,578),(805,1172,651),
                       (461,590,445),(664,790,445),(461,590,800),(664,790,800)):
        cv2.line(horizontal,(x0,y),(x1,y),255,11,cv2.LINE_AA)
    for x,y0,y1 in ((597,130,437),(656,130,437),(597,806,1060),(656,806,1060),
                    (456,454,572),(797,454,572),(456,658,791),(797,658,791)):
        cv2.line(vertical,(x,y0),(x,y1),255,11,cv2.LINE_AA)
    for x, y in ((595,442),(657,442),(595,802),(657,802),(457,446),(797,446),(457,799),(797,799),
                 (456,577),(797,577),(456,652),(797,652)):
        cv2.circle(horizontal, (x, y), 6, 255, -1, cv2.LINE_AA)
    return (cv2.GaussianBlur(region, (5, 5), .66), horizontal, vertical)


FOUNDATIONS = [
    (290, 530, 154), (957, 530, 146), (302, 768, 182), (955, 771, 181),
    (363, 266, 168), (263, 338, 108), (914, 280, 143), (883, 348, 218),
    (890, 931, 254), (831, 1034, 133), (629, 123, 127), (628, 1173, 142),
    (351, 792, 23),
]


def shade_and_wear(rx, ry):
    height, width = np.broadcast_shapes(rx.shape, ry.shape)
    shade = np.zeros((height, width), np.float32)
    for x, y, w in FOUNDATIONS:
        if x + w/2 + 12 < rx.min() or x - w/2 - 12 > rx.max() or y + 24 < ry.min() or y - 18 > ry.max():
            continue
        # Low shallow shadows close to the footing. Add a weak continuation at the ends
        # of the foundation so the cast area follows the sill with no black halo.
        dx = np.maximum(abs(rx - x - 4) - w * .42, 0)
        dy = ry - y - 2
        contact = np.exp(-((dx / 10) ** 2 + (dy / 6.0) ** 2)) * .19
        soft = np.exp(-((dx / 14) ** 2 + (dy / 13.5) ** 2)) * .07
        shade = np.maximum(shade, contact + soft)
    # Broad, shallow marks keep an even stone readability from tile to tile.
    wear = .035 + .018 * (np.sin(rx * .072) + np.cos(ry * .091))
    return shade, np.clip(wear, 0, .10)


def repeat(source, x, y):
    return source[np.mod(y, source.shape[0]), np.mod(x, source.shape[1])]


def edge_course(source, axis, across, rows):
    centers = np.asarray(rows)
    nearest = centers[np.argmin(abs(across[...,None] - centers), axis=-1)]
    oriented = np.rint((across - nearest) * (8/3) + source.shape[0] / 2).astype(np.int32)
    return source[oriented.clip(0, source.shape[0]-1), axis % source.shape[1]]


def ground(data, masks, materials):
    chunks = data["scene"]["floorChunks"]
    grass, stone, border, dust = materials
    yy, xx = np.mgrid[:FLOOR_SIZE, :FLOOR_SIZE]
    extent = data["scene"]["sourceWidth"]
    mask, h_border, v_border = masks
    repeated_keys = set()
    for tile in chunks:
        old_path = tile["texture"]
        key = old_path.split("/")[-1]
        dest = TEXTURES / (key + ".png")
        if key not in repeated_keys:
            if key.endswith("-meadow"):
                pixels = repeat(grass, xx, yy)
            else:
                col, row = (int(n) for n in key.split("-")[-2:])
                X, Y = xx + col*FLOOR_SIZE, yy + row*FLOOR_SIZE
                rx = (X * extent / 8192 - extent/2) / 3.12 + 627
                ry = (Y * extent / 8192 - extent/2) / 3.12 + 616
                in_frame = (rx >= 0) & (rx < REFERENCE_SIZE) & (ry >= 0) & (ry < REFERENCE_SIZE)
                mx, my = rx.astype(np.float32), ry.astype(np.float32)
                fetch = lambda p: cv2.remap(p, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
                paved = fetch(mask).astype(np.float32) / 255
                mh = fetch(h_border).astype(np.float32) / 255
                mv = fetch(v_border).astype(np.float32) / 255
                previous = image(RES / (old_path + ".png"))
                grade_base = grade(previous)
                hsv = cv2.cvtColor(previous, cv2.COLOR_RGB2HSV)
                # Limit grass material replacement to actual grass. Preserve the spots of
                # flowers, stepping stones, attachments, and their authored occlusion.
                hue, saturation, value = np.moveaxis(hsv,2,0)
                green = np.clip((hue.astype(np.float32) - 24) / 7, 0, 1) * np.clip((76 - hue.astype(np.float32))/13,0,1)
                green *= np.clip((saturation.astype(np.float32) - 57)/52,0,1)
                green *= np.clip((value.astype(np.float32) - 68)/55,0,1)
                ground_grass = repeat(grass, X, Y).astype(np.float32)
                old_light = cv2.GaussianBlur(value, (0,0), 6).astype(np.float32)
                grass_gain = np.clip(1 + (old_light - 180) / 350, .65, 1.11)[...,None]
                blend = (green * .86)[...,None]
                pixels = grade_base * (1 - blend) + ground_grass * grass_gain * blend
                mineral = repeat(stone, X, Y).astype(np.float32)
                contact, wear = shade_and_wear(rx, ry)
                local_ground = repeat(dust, X, Y).astype(np.float32)
                mineral = (mineral * (1 - wear[...,None]) + local_ground * wear[...,None])
                mineral *= (1 - contact[...,None])
                road_alpha = paved[..., None] * .98
                pixels = pixels * (1 - road_alpha) + mineral * road_alpha
                for alpha, course in ((mh, edge_course(border,X,ry,(445,578,651,800))),
                                      (mv, edge_course(border,Y,rx,(456,597,656,797)))):
                    a = alpha[...,None] * .94
                    pixels = pixels * (1 - a) + course * (1 - contact[...,None] * .83) * a
                # The outskirts use the identical turf brush when the authored plane ends.
                pixels = np.where(in_frame[...,None], pixels, ground_grass)
            Image.fromarray(np.uint8(np.clip(pixels, 0, 255))).save(dest,compress_level=4)
            repeated_keys.add(key)
        tile["texture"] = f"maps/{REVISION}/{key}"
        tile["sha256"] = sha(dest)
    return len(repeated_keys)

def scenery(data):
    art = image(PREVIOUS / "registered-master.png")
    source = cv2.resize(art, (REFERENCE_SIZE, REFERENCE_SIZE), interpolation=cv2.INTER_AREA)
    graded = grade(art)
    target_boxes = read(PREVIOUS / "references" / "atlas-boxes.json")
    layers = {p["key"]: p["box"] for p in read(PREVIOUS / "layers.json")}
    reports = {}
    for name, registry in (("shops","shops"), ("compounds","buildings")):
        sheet = image(HERE / "originals" / (name + ".png"))
        reports[name] = []
        for i, box in enumerate(target_boxes[registry]):
            l,t,r,b = box
            retouched, fit, warp = register(source[t:b,l:r], matte_slice(sheet,i), box)
            tile = graded[t*PANEL_SCALE:b*PANEL_SCALE,l*PANEL_SCALE:r*PANEL_SCALE]
            # Tie the four sheets to one paint response without losing the authored wood
            # joins, slate breakup, and field-scale silhouettes.
            soft = cv2.GaussianBlur(retouched, (0,0), 11).astype(np.float32)
            tone = cv2.GaussianBlur(tile, (0,0), 11).astype(np.float32)
            developed = retouched + .24*np.clip(tone-soft, -24, 24)
            yy,xx=np.mgrid[:tile.shape[0],:tile.shape[1]]
            margin = np.minimum.reduce([xx,yy,tile.shape[1]-1-xx,tile.shape[0]-1-yy])
            a = .91*np.clip(margin/12,0,1)[...,None]
            tile[:] = np.uint8(np.clip(tile*(1-a)+developed*a,0,255))
            reports[name].append({"piece":i, "ecc":fit, "warp":warp, "referenceBox":box})
    for prop in data["scene"]["props"]:
        key = prop["assetId"]
        if prop["role"] == "npc":
            continue
        asset = data["scene"]["assets"][key]
        base = image(RES/(asset["texture"]+".png"),"RGBA")
        if prop["role"] == "pond":
            # Keep water's blue-green depth while grading its shore and leaves.
            lighter = grade(base[:,:,:3])
            hue = cv2.cvtColor(np.ascontiguousarray(base[:,:,:3]), cv2.COLOR_RGB2HSV)[:,:,0]
            base[:,:,:3] = np.where((hue>56)[...,None],base[:,:,:3],lighter)
        else:
            l,t,w,h = layers[key]
            base[:,:,:3] = graded[t*PANEL_SCALE:(t+h)*PANEL_SCALE,l*PANEL_SCALE:(l+w)*PANEL_SCALE]
        path = TEXTURES / (key + ".png")
        Image.fromarray(base).save(path,compress_level=4)
        asset.update(texture=f"maps/{REVISION}/{key}", sha256=sha(path))
    write(HERE/"registration-fit.json",reports)


def assemble():
    cv2.setNumThreads(3)
    baseline = read(HERE/"baseline-map.json")
    before_geometry = json.dumps([baseline["collisionGrid"], baseline["scene"]["props"], baseline["approvedLayout"]])
    ground_count = ground(baseline,base_masks(image(PREVIOUS/"design.png")),atlas_materials())
    scenery(baseline)
    after_geometry = json.dumps([baseline["collisionGrid"], baseline["scene"]["props"], baseline["approvedLayout"]])
    assert before_geometry == after_geometry
    s=baseline["scene"]
    s["terrainSourceRevision"] = REVISION
    s["registrySha256"] = hashlib.sha256(json.dumps([s["props"],s["floorChunks"],s["assets"]],sort_keys=True).encode()).hexdigest()
    baseline.update(revision=REVISION,referenceReplicaRevision=REVISION,groundArtRevision=REVISION)
    write(HERE/"installed-map.json",baseline)
    print(f"{ground_count} native ground textures; geometry, collision and NPC placements identical.")


if __name__ == "__main__":
    assemble()

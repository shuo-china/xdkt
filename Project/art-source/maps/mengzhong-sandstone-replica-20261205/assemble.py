"""Register the repainted asset plates, build occluding sprites, and stage the native town."""

import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from registration import HERE, LEGACY, WORLD, EXTENT, SCALE, CENTER, TREES
from registration import architecture, blockers, collision, source, world

PROJECT = HERE.parents[2]
OUT = PROJECT.parent / "outputs" / HERE.name
TEXTURES = HERE / "textures"
RESOLUTION = 3
SIZE = 1254
REVISION = HERE.name


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rgb(path):
    return np.asarray(Image.open(path).convert("RGB"))


def resize(pixels, size, interpolation=cv2.INTER_CUBIC):
    return cv2.resize(pixels, size, interpolation=interpolation)


def clean_actors(design):
    """The painted people and their contact shadows never enter the environment art."""
    clean = design.copy()
    bounds = ((379, 502, 432, 567), (820, 503, 872, 568),
              (399, 745, 447, 806), (816, 745, 864, 807))
    for l, t, r, b in bounds:
        # Borrow the same level, shaded masonry from just inside the square.
        w, h = r - l, b - t
        donor = design[603:603 + h, 519:519 + w].astype(np.float32)
        region = clean[t:b, l:r].astype(np.float32)
        yy, xx = np.mgrid[:h, :w]
        margin = np.minimum.reduce((xx, w - 1 - xx, yy, h - 1 - yy))
        feather = cv2.GaussianBlur(np.clip((margin - 1) / 8, 0, 1).astype(np.float32), (7, 7), 1.2)[..., None]
        rim = margin <= 2
        donor += np.clip(np.median((region - donor)[rim], axis=0), -24, 24)
        clean[t:b, l:r] = np.uint8(np.clip(donor * feather + region * (1 - feather), 0, 255))
    return clean, bounds


def matte_slice(sheet, index):
    """Find the edges of the art panel inside its near-neutral sheet background."""
    y0, y1 = index // 2 * (sheet.shape[0] // 2), (index // 2 + 1) * (sheet.shape[0] // 2)
    x0, x1 = index % 2 * (sheet.shape[1] // 2), (index % 2 + 1) * (sheet.shape[1] // 2)
    panel = sheet[y0:y1, x0:x1]
    neutral = np.median(panel[:, :7].reshape(-1, 3), axis=0)
    present = np.max(np.abs(panel.astype(np.float32) - neutral), axis=2) > 36
    rows = np.flatnonzero(present.sum(axis=1) >= 6)
    cols = np.flatnonzero(present.sum(axis=0) >= 6)
    if len(rows) < 10 or len(cols) < 10:
        raise ValueError(f"Reference sheet panel {index} is empty")
    return panel[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]


def register(master, original, bounds):
    l, t, r, b = bounds
    w, h = r - l, b - t
    pixel = resize(original, (w, h), cv2.INTER_AREA)
    grayscale = lambda image: cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    matrix = np.eye(2, 3, dtype=np.float32)
    metric = None
    try:
        metric, estimate = cv2.findTransformECC(grayscale(master), grayscale(pixel), matrix.copy(),
            cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 100, 1.e-5))
        if metric > .66 and np.max(np.abs(estimate[:, :2] - matrix[:, :2])) < .10 and np.max(abs(estimate[:, 2])) < 12:
            matrix = estimate
    except cv2.error:
        pass
    size = (w * RESOLUTION, h * RESOLUTION)
    matrix[:, 2] *= RESOLUTION
    final = cv2.warpAffine(resize(original, size), matrix, size,
        flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT_101)
    return final, None if metric is None else round(float(metric), 5), matrix.tolist()


def fuse(high, master, raw, box, strength, feather=6):
    l, t, r, b = box
    ref = master[t:b, l:r]
    fresh, fit, warp = register(ref, raw, box)
    rect = high[t * RESOLUTION:b * RESOLUTION, l * RESOLUTION:r * RESOLUTION]
    # Shift broad color drift back toward the approved palette while retaining new painted details.
    low = cv2.GaussianBlur(fresh, (0, 0), RESOLUTION * 3).astype(np.float32)
    guide = cv2.GaussianBlur(rect, (0, 0), RESOLUTION * 3).astype(np.float32)
    adjust = np.clip(guide - low, -24, 24)
    patch = np.clip(fresh + adjust * .57, 0, 255)
    h, w = rect.shape[:2]
    yy, xx = np.mgrid[:h, :w]
    margin = np.minimum.reduce((yy, xx, h - 1 - yy, w - 1 - xx))
    alpha = (np.clip(margin / (RESOLUTION * feather), 0, 1) * strength)[..., None]
    rect[:] = np.uint8(np.rint(rect * (1 - alpha) + patch * alpha))
    return {"box": list(box), "nativePanel": list(raw.shape[:2][::-1]), "ecc": fit, "warp": warp}


def transfer_strip(high, material, bounds, horizontal):
    l, t, r, b = bounds
    crop = high[t * RESOLUTION:b * RESOLUTION, l * RESOLUTION:r * RESOLUTION]
    h, w = crop.shape[:2]
    if horizontal:
        run = resize(material, (264 * RESOLUTION, h))
        pattern = np.concatenate((run, run[:, ::-1]), axis=1)
        repeated = np.tile(pattern, (1, w // pattern.shape[1] + 1, 1))[:, :w]
    else:
        run = resize(material, (w, 250 * RESOLUTION))
        pattern = np.concatenate((run, run[::-1]), axis=0)
        repeated = np.tile(pattern, (h // pattern.shape[0] + 1, 1, 1))[:h]
    # The masonry courses and their shadows already exist on the approved map. Add the
    # newly painted surface detail without shifting the cap silhouette or the wall foot.
    fine = repeated.astype(np.float32) - cv2.GaussianBlur(repeated, (0, 0), 5.5)
    yy, xx = np.mgrid[:h, :w]
    fade = np.clip(np.minimum.reduce((yy, xx, h - 1 - yy, w - 1 - xx)) / 9, 0, 1)[..., None]
    crop[:] = np.uint8(np.clip(crop + fine * fade * .64, 0, 255))


def master_art():
    approved = rgb(HERE / "design.png")
    clean, removed = clean_actors(approved)
    # Use source registration, not a global sharpen filter. The later draft controls extents.
    detail_guide = rgb(HERE / "references" / "sharp-fallback.png")
    base = clean.copy()
    for l, t, r, b in ((145, 149, 1130, 396), (149, 405, 1110, 562), (153, 662, 1110, 811),
                         (202, 831, 1107, 1053), (541, 14, 708, 132), (543, 1054, 708, 1182)):
        patch = detail_guide[t:b, l:r]
        old = base[t:b, l:r]
        agree = (np.max(abs(old.astype(np.int16) - patch.astype(np.int16)), axis=2) < 19).astype(np.float32)
        k = cv2.GaussianBlur(cv2.erode(agree, np.ones((3, 3), np.uint8)), (5, 5), .8)[..., None] * .56
        old[:] = np.uint8(np.rint(old * (1 - k) + patch * k))
    for l, t, r, b in removed:
        base[t:b, l:r] = clean[t:b, l:r]
    high = resize(base, (SIZE * RESOLUTION, SIZE * RESOLUTION))
    rectangles = read(HERE / "references" / "atlas-boxes.json")
    reports = {}
    for kind, strength in (("shops", .92), ("buildings", .91), ("gates-landscape", .90)):
        sheet = rgb(HERE / "originals" / (kind + ".png"))
        reports[kind] = [fuse(high, base, matte_slice(sheet, i), box, strength)
                         for i, box in enumerate(rectangles[kind])]

    # Keep the approved wall/road edging runs. Transfer corresponding source-strip detail to
    # two inner sections directly; use the repeated painted paver surface at low contrast inside the road.
    masonry = rgb(HERE / "originals" / "masonry.png")
    reports["masonry"] = [fuse(high, base, matte_slice(masonry, 0), rectangles["masonry"][0], .42, feather=13)]
    for boundary in ((102, 68, 550, 100), (702, 68, 1155, 100),
                     (90, 1105, 545, 1146), (708, 1105, 1168, 1146)):
        transfer_strip(high, matte_slice(masonry, 2), boundary, True)
    for boundary in ((57, 111, 79, 1074), (1172, 111, 1196, 1074)):
        transfer_strip(high, matte_slice(masonry, 3), boundary, False)
    pavers = matte_slice(masonry, 0)
    pavers = resize(pavers, (304 * RESOLUTION, 71 * RESOLUTION))
    residual = pavers.astype(np.float32) - cv2.GaussianBlur(pavers, (0, 0), 4.3)
    for l, t, r, b in ((83, 589, 446, 644), (807, 589, 1170, 644), (467, 456, 787, 791),
                         (604, 137, 649, 435), (603, 811, 650, 1059), (603, 1189, 650, 1254)):
        sub = high[t * RESOLUTION:b * RESOLUTION, l * RESOLUTION:r * RESOLUTION]
        h, w = sub.shape[:2]
        repeated = np.tile(residual, (h // residual.shape[0] + 1, w // residual.shape[1] + 1, 1))[:h, :w]
        yy, xx = np.mgrid[:h, :w]
        edge = np.clip(np.minimum.reduce((yy, xx, h - 1 - yy, w - 1 - xx)) / 24, 0, 1)[..., None]
        sub[:] = np.uint8(np.clip(sub + repeated * edge * .27, 0, 255))
    corner_plate = HERE / "originals" / "corners-trees.png"
    if corner_plate.is_file():
        corners = rgb(corner_plate)
        reports["corners-trees"] = [fuse(high, base, matte_slice(corners, i), box, .86, feather=5)
            for i, box in enumerate(((39,35,118,122), (25,1063,99,1174),
                                    (139,820,205,887), (1038,295,1101,367)))]
        for i, box in ((0, (1139, 35, 1218, 122)), (1, (1156, 1063, 1230, 1174))):
            reports["corners-trees"].append(fuse(high, base, matte_slice(corners, i)[:, ::-1], box, .79))
    # The four removal regions are outside the shop silhouettes. Match the apron even after
    # plate registration, including an accidental cropped sliver at the left of the jewelry panel.
    for l, t, r, b in removed:
        inset = high[t * RESOLUTION:b * RESOLUTION, l * RESOLUTION:r * RESOLUTION]
        restored = resize(clean[t:b, l:r], (inset.shape[1], inset.shape[0]))
        yy, xx = np.mgrid[:inset.shape[0], :inset.shape[1]]
        edge = np.clip(np.minimum.reduce((yy, xx, inset.shape[0] - 1 - yy, inset.shape[1] - 1 - xx)) / 6, 0, 1)
        inset[:] = np.uint8(np.rint(inset * (1 - edge[..., None]) + restored * edge[..., None]))
    for x, y in ((866, 550), (859, 790)):
        # Clear the last oblique contact-shadow pixels without touching a storefront or step.
        crop = high[(y - 9) * RESOLUTION:(y + 10) * RESOLUTION,
                    (x - 9) * RESOLUTION:(x + 10) * RESOLUTION]
        hole = np.zeros(crop.shape[:2], np.uint8)
        cv2.ellipse(hole, (9 * RESOLUTION, 9 * RESOLUTION), (7 * RESOLUTION, 6 * RESOLUTION),
                    0, 0, 360, 255, -1)
        crop[:] = cv2.inpaint(crop.copy(), hole, 5, cv2.INPAINT_TELEA)
    edge_strip = matte_slice(masonry, 1)
    edging = edge_strip[round(edge_strip.shape[0] * .30):round(edge_strip.shape[0] * .60)]
    for l, r in ((81, 445), (808, 1171)):
        for t, b in ((573, 585), (645, 658)):
            transfer_strip(high, edging, (l, t, r, b), True)
    save(HERE / "art-registration.json", reports)
    Image.fromarray(high).save(HERE / "registered-master.png", compress_level=4)
    return approved, high


def point_mask(pixels, points, holes=(), margin=4):
    xy = np.int32(points)
    l, t = map(int, np.maximum(xy.min(0) - margin - 4, 0))
    r, b = map(int, np.minimum(xy.max(0) + margin + 5, [SIZE, SIZE]))
    if r <= l or b <= t:
        raise ValueError("Empty foreground extent")
    seed = np.zeros((b - t, r - l), np.uint8)
    cv2.fillPoly(seed, [xy - [l, t]], 255)
    for hole in holes:
        cv2.fillPoly(seed, [np.int32(hole) - [l, t]], 0)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (margin * 2 + 1, margin * 2 + 1))
    inner = cv2.erode(seed, kernel, borderType=cv2.BORDER_CONSTANT, borderValue=0) > 0
    outer = cv2.dilate(seed, kernel) > 0
    graph = np.where(outer, cv2.GC_PR_BGD, cv2.GC_BGD).astype(np.uint8)
    graph[seed > 0] = cv2.GC_PR_FGD
    graph[inner] = cv2.GC_FGD
    if inner.any() and (~outer).any():
        cv2.grabCut(pixels[t:b, l:r].copy(), graph, None,
                    np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64), 2, cv2.GC_INIT_WITH_MASK)
        seed = np.uint8(graph & 1) * 255
    return (l, t, r, b), seed


def scenery(high):
    low = resize(high, (SIZE, SIZE), cv2.INTER_AREA)
    objects = [(piece.key, piece.role, piece.depth, piece.points, piece.holes, piece.edge, piece.editor)
               for piece in architecture()]
    for key, x, y, l, t, r, b in TREES:
        w, h = r - l, b - t
        outline = [(x - w * .26, t + h * .06), (x + w * .24, t + h * .06),
            (r - w * .09, t + h * .28), (r - w * .10, t + h * .56),
            (x + w * .12, t + h * .67), (x + w * .08, y),
            (x - w * .1, y), (x - w * .12, t + h * .66),
            (l + w * .07, t + h * .54), (l + w * .08, t + h * .30)]
        objects.append((key, "tree", y, outline, (), 5, ""))
    pond = [(232,935),(236,909),(252,882),(280,884),(297,902),(362,891),(412,899),
            (444,910),(462,923),(472,955),(465,993),(442,1014),(396,1025),
            (348,1024),(295,1016),(257,1005),(235,977)]
    objects.append(("pond-main", "pond", 1008, pond, (), 5, ""))

    used = np.zeros((SIZE, SIZE), np.uint8)
    layers = []
    replay = Image.new("RGBA", (SIZE * RESOLUTION, SIZE * RESOLUTION))
    sprites = []
    for key, role, depth, points, holes, margin, editor in sorted(objects, key=lambda x: x[2], reverse=True):
        (l, t, r, b), mask = point_mask(low, points, holes, margin + 1)
        covered = used[t:b, l:r]
        mask &= ~covered
        if cv2.countNonZero(mask) < 12:
            if editor:
                raise ValueError(f"Missing required scenery asset: {key}")
            continue
        covered |= mask
        ox, oy, w, h = cv2.boundingRect(mask)
        # Retain a one-pixel alpha margin so the renderer can sample the antialiased boundary.
        x0, y0 = max(ox - 1, 0), max(oy - 1, 0)
        x1, y1 = min(ox + w + 1, r - l), min(oy + h + 1, b - t)
        l, t, r, b = l + x0, t + y0, l + x1, t + y1
        mask = mask[y0:y1, x0:x1]
        pixels = high[t * RESOLUTION:b * RESOLUTION, l * RESOLUTION:r * RESOLUTION]
        size = (pixels.shape[1], pixels.shape[0])
        alpha = Image.fromarray(resize(mask, size, cv2.INTER_LINEAR))
        sprite = Image.fromarray(pixels).convert("RGBA")
        sprite.putalpha(alpha)
        sprite.save(TEXTURES / (key + ".png"), compress_level=4)
        layers.append({"key": key, "role": role, "depth": depth, "editor": editor,
                       "box": [l, t, r - l, b - t]})
        sprites.append((sprite, (l * RESOLUTION, t * RESOLUTION)))
    for sprite, at in reversed(sprites):
        replay.alpha_composite(sprite, at)
    # Hidden interiors are genuine terrain underpaint; the approved scenery is drawn by sprites.
    inner = cv2.erode(used, np.ones((5, 5), np.uint8))
    softened = cv2.inpaint(low, inner, 6, cv2.INPAINT_TELEA)
    fill = resize(softened, (high.shape[1], high.shape[0]))
    floor = high.copy()
    holes = resize(inner, (high.shape[1], high.shape[0]), cv2.INTER_NEAREST) != 0
    floor[holes] = fill[holes]
    preview = Image.fromarray(floor).convert("RGBA")
    preview.alpha_composite(replay)
    preview.convert("RGB").resize((1881, 1881), Image.Resampling.LANCZOS).save(OUT / "art-overview.png")
    Image.fromarray(used).save(HERE / "object-coverage.png")
    save(HERE / "layers.json", list(reversed(layers)))
    return floor, list(reversed(layers))


def floor_chunks(floor, master):
    count, tile_size = 8, 1024
    mosaic = count * tile_size
    display_per_ref = SCALE * mosaic / EXTENT
    width = round(SIZE * display_per_ref)
    offset_x = round(mosaic / 2 - CENTER[0] * display_per_ref)
    offset_y = round(mosaic / 2 - CENTER[1] * display_per_ref)
    rendered = resize(floor, (width, width), cv2.INTER_AREA)
    grass = resize(master[186:240, 535:590], (128, 128))
    mirrored = np.concatenate((grass, grass[:, ::-1]), axis=1)
    grass = np.concatenate((mirrored, mirrored[::-1]), axis=0)
    rows, cols = np.mgrid[:tile_size, :tile_size]
    turf = grass[rows % grass.shape[0], cols % grass.shape[1]]
    Image.fromarray(turf).save(TEXTURES / "floor-meadow.png", compress_level=5)
    chunks = []
    for row in range(count):
        for col in range(count):
            x = cols + col * tile_size - offset_x
            y = rows + row * tile_size - offset_y
            dist = np.maximum.reduce((-x, x - width + 1, -y, y - width + 1))
            key = "floor-meadow"
            if dist.min() < 18:
                key = f"floor-{col}-{row}"
                a = np.clip(1 - dist / 18, 0, 1)[..., None]
                pixels = rendered[np.clip(y, 0, width - 1), np.clip(x, 0, width - 1)]
                composed = np.uint8(np.rint(turf * (1 - a) + pixels * a))
                Image.fromarray(composed).save(TEXTURES / (key + ".png"), compress_level=4)
            chunks.append({"texture": f"maps/{REVISION}/{key}", "x": round(col * EXTENT / count, 5),
                           "y": round(row * EXTENT / count, 5), "width": EXTENT / count,
                           "height": EXTENT / count, "sha256": digest(TEXTURES / (key + ".png"))})
    return chunks


SERVICES = {
    "north": ("smith-npc", (339, 788), (411, 806)),
    "west": ("bloodstone-npc", (944, 337), (880, 315)),
    "east": ("vip-npc", (401, 304), (365, 306)),
    "bestiary": ("recycle-npc", (908, 952), (939, 956)),
    "tailor": ("tailor-visitor", (838, 789), (855, 808)),
    "jeweller": ("gemshop-npc", (847, 554), (849, 571)),
    "weapons": ("weapon-seller-npc", (398, 553), (398, 570)),
}


def assemble():
    cv2.setNumThreads(2)
    master, high = master_art()
    floor, layers = scenery(high)
    chunks = floor_chunks(floor, master)
    features = blockers(master)
    grid, sealed = collision(features)
    data = read(HERE / "baseline-map.json")
    scene = data["scene"]
    props, assets, entities = [], {}, []
    for layer in layers:
        key, editor = layer["key"], layer["editor"]
        l, t, w, h = layer["box"]
        x, y = source(l + w / 2, t + h)
        role = layer["role"]
        record = {"assetId": key, "x": x, "y": y, "width": round(w * SCALE, 6),
                  "height": round(h * SCALE, 6), "depth": source(0, layer["depth"])[1],
                  "scale": SCALE / RESOLUTION, "pivot": [.5, 1], "role": role,
                  "rotation": 0, "flipX": False, "layer": "rear" if role == "pond" else "objects"}
        if editor:
            record["editorId"] = editor
            entities.append({"id": editor, "kind": role, "x": x, "y": y,
                             "hidden": False, "rotation": 0, "facingAxis": "south"})
        props.append(record)
        assets[key] = {"texture": f"maps/{REVISION}/{key}", "width": w * RESOLUTION, "height": h * RESOLUTION,
                       "sha256": digest(TEXTURES / (key + ".png"))}

    baseline_npcs = {p["editorId"]: p for p in scene["props"] if p["role"] == "npc"}
    routes = {}
    for service, (editor, foot, approach) in SERVICES.items():
        npc = baseline_npcs[editor].copy()
        x, y = source(*foot)
        npc.update(x=x, y=y, depth=y)
        props.append(npc)
        assets[npc["assetId"]] = scene["assets"][npc["assetId"]]
        entities.append({"id": editor, "kind": "npc", "x": x, "y": y,
                         "hidden": False, "rotation": 0, "facingAxis": "south"})
        routes[service] = world(*approach)
        routes[f"{service}-foot"] = world(*foot)
    for name, at in {"plaza": CENTER, "gate-north": (627, 161), "gate-south": (627, 1060),
                     "wall-west": (100, 618), "wall-east": (1150, 618),
                     "plaza-north": (627, 452), "plaza-south": (627, 796),
                     "plaza-west": (449, 616), "plaza-east": (806, 616),
                     "southwest-pool-west": (208, 951), "southwest-pool-east": (479, 953),
                     "northwest-yard": (358, 324), "northeast-yard": (879, 330),
                     "residence-apron": (835, 954)}.items():
        routes[name] = world(*at)
    layout_path = HERE / "layout.json"
    layout = {"revision": REVISION, "referenceSha256": digest(HERE / "design.png"),
              "referenceSize": [SIZE, SIZE], "referenceCenter": list(CENTER),
              "sourcePixelsPerReferencePixel": SCALE, "world": [WORLD, WORLD],
              "gates": {"north": [627, 129], "south": [627, 1157]}, "entities": entities,
              "routes": routes, "colliderCorrections": sealed,
              "registeredRoadEdges": [[80, 578, 450, 578], [80, 652, 450, 652],
                                      [804, 578, 1172, 578], [804, 652, 1172, 652]]}
    save(layout_path, layout)
    relative_layout = layout_path.relative_to(PROJECT).as_posix()
    data.update(revision=REVISION, referenceReplicaRevision=REVISION, width=WORLD, height=WORLD, collisionGrid=grid)
    data["approvedLayout"].update(source=relative_layout, sha256=digest(layout_path), entities=entities,
        replacesPreviouslyFrozenLayout=data["approvedLayout"]["source"])
    data["landscape"].update(blockers=[{"id": name, "kind": "polygon", "points": [source(*p) for p in path]}
                                       for name, path in features], treeCount=sum(p["role"] == "tree" for p in props),
        editorRevision=REVISION, pondRevision=REVISION)
    data["ponds"] = {"revision": REVISION, "main": {"waterBlockerId": "pond-main",
                     "referenceOutline": features[-1][1]}}
    scene.update(sourceWidth=EXTENT, sourceHeight=EXTENT, floorChunks=chunks, props=props,
                 assets=assets, terrainSourceRevision=REVISION, sourceMapId=REVISION)
    scene["registrySha256"] = hashlib.sha256(json.dumps([props, chunks, assets], sort_keys=True).encode()).hexdigest()
    save(HERE / "installed-map.json", data)
    print(f"{len(layers)} scenery textures, {len(chunks)} streamed floor chunks, {len(routes)} reference paths.")


if __name__ == "__main__":
    assemble()

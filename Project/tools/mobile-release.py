"""Build the player Web distribution from a private Creator project, preserving authoring assets."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, ExitStack
import gzip
import hashlib
import filecmp
import io
import re
import json
from pathlib import Path
import shutil
import subprocess
import uuid
import os
import errno
import time
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET

from PIL import Image, ImageChops
from mobile_content import publish_content_routes
from mobile_fonts import PLAYER_FONTS, stage_player_font
from mobile_skeletons import deduplicate_outfit_skeletons
from mobile_textures import UI_LAYOUTS, UI_LAYOUTS_FILE, ZUMA_PAGE, ZUMA_PAGE_SIZE, SWORD_SHEETS, pack_image, pack_sword_sheet, resize_region_preview
from taptap_h5 import package_player, prepare_engine, prepare_entry


PROJECT = Path(__file__).resolve().parents[1]
RESOURCES = PROJECT / "assets/resources"
STAGE = PROJECT / "temp/mobile-web-project"
PUBLISHED = PROJECT / "build/mobile-web"
# Existing H5 servers expose immutable non-entry paths under any 16-digit version.
SHARED_CONTENT = PUBLISHED / "0000000000000000"
# These four paths are assembled by TownInteractionUi outside the scene texture table.
TOWN_UI = {"maps/mengzhong-original-art/ui-panel"}
TAPTAP_UNUSED_ART = frozenset({"art/recycle-body-paper", "art/recycle-settings-paper"})
RETIRED_UI_ART_KEYS = TAPTAP_UNUSED_ART | frozenset({
    "art/world-map-seven-installed-20261204/overview",
    "art/town-interaction-ui/portal-frame",
    "art/outfits/tianmo-male-r3-20261029/back",
    "art/outfits/thunder-male-r2-20261028/back",
    "art/outfits/fengtian-armor-male-20261028/back",
    "art/outfits/wangzhe-armor-male-20261028/back",
    "art/outfits/tianlong-holy-robe-male-20261028/back",
    "art/combat-minimap/square-forest",
    "art/combat-minimap/lost-desert",
    "art/combat-minimap/scorching-canyon",
    "art/combat-minimap/demon-dragon-wasteland",
    "art/combat-minimap/woma-temple",
    "art/combat-minimap/woma-forest-temple",
})
RETIRED_UI_ART_PREFIXES = (
    "art/mengzhong-square-icons/",
    "art/backpack/derived-weapons/",
    "art/town-bubble-icons-20261113/",
    "art/equipment-recycle-panel/",
    "art/equipment-enhancement-selected-second-20261115/",
    "art/pickup-feed-transparent/",
    "art/mengzhong-service-badges-20261205/",
    "art/membership-upgrade-panel/",
    "art/scene-modal-template-topheroes-20261113/",
    "art/mengzhong-service-icons-tight-20261205/",
    "art/return-to-town/",
    "art/character-approved-20261114/",
    "art/world-map-travel/",
    "art/top-message-toast-20261124/",
    "art/equipment-detail-third-installed-20261113/",
    "art/npc-modal-approved-20261114/",
    "art/enamel-action-buttons-20261205/",
)
ARCHIVED_WORLD_ART = {
    "art/mengzhong-world-map/world-map", "art/world-map-portrait-continent-20261113/map",
    "art/world-map-ordered-fit-20261113/map", "art/world-map-individual-previews-20261115/newborn-forest",
    "art/world-map-approved-main-20261114/reference", "art/world-map-highlight/ui-atlas",
    "art/world-map-current-plaque-20261116/current", "art/world-map-selected-clean-20261105/plate",
    "art/world-map-ordered-fit-20261113/controls", "art/world-map-portrait-continent-20261113/ui",
    "art/world-map-cloud-idle-20261113/clouds", "art/world-map-cloud-header-20261114/ornaments",
    "art/world-map-forest-identity-20261115/map", "art/world-map-individual-previews-20261115/mengzhong",
    "art/world-map-individual-previews-20261115/lost-desert",
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_if_changed(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)


def write_json(path, data):
    write_if_changed(path, json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode())


def copy(source, target):
    source, target = Path(source), Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists() or source.stat().st_size != target.stat().st_size or source.stat().st_mtime_ns != target.stat().st_mtime_ns:
        shutil.copy2(source, target)


def scene_assets(entries=None):
    owners = defaultdict(set)
    floors = set()
    scenes = {}
    if entries is None:
        entries = read(RESOURCES / "data/map-catalog.json")["maps"]
    for entry in entries:
        data = read(RESOURCES / (entry["resource"] + ".json")).get("scene")
        if not data:
            continue
        bundle = "map-" + entry["resource"].rsplit("/", 1)[-1]
        paths = {chunk["texture"] for chunk in data["floorChunks"]}
        floors.update(paths)
        for asset_id in {placement["assetId"] for placement in data["props"]}:
            asset = data["assets"][asset_id]
            paths.add(asset["animation"]["texture"] if asset.get("animation") else asset["texture"])
        scenes[data["sourceMapId"]] = paths
        for key in paths:
            owners[key].add(bundle)
    owner = {k: next(iter(v)) if len(v) == 1 else "map-shared" for k, v in owners.items() if k not in TOWN_UI}
    for key in set(owner) | TOWN_UI:
        if not (RESOURCES / (key + ".png")).is_file():
            raise FileNotFoundError(key)
    routes = {scene: sorted({owner[k] for k in keys if k in owner}) for scene, keys in scenes.items()}
    return owner, floors, routes


def stage_image(job):
    original, destination, quality, preview = job
    key = original.relative_to(RESOURCES).with_suffix("").as_posix()
    pixels = original
    packed_size = None
    sword_layout = None
    if key in UI_LAYOUTS or key == ZUMA_PAGE or preview or key in SWORD_SHEETS:
        with Image.open(original) as source:
            if key in SWORD_SHEETS:
                packed, sword_layout = pack_sword_sheet(source, key)
            elif preview:
                packed = resize_region_preview(source) if source.width > 1080 else None
            else:
                packed = pack_image(source, key)
            if packed is not None:
                packed_size = packed.size
                png = io.BytesIO()
                packed.save(png, format="PNG", compress_level=1)
                pixels = STAGE / "texture-cache/packed" / (key + ".png")
                write_if_changed(pixels, png.getvalue())
    signature = hashlib.sha256(pixels.read_bytes()).hexdigest()
    # Preserve fine woven trim, the equipment rims, and baked glyph outlines at phone scale.
    preserve_pixels = key in {"art/global-message-toast-chestnut-20261125/band",
                              "art/equipment-slot-art", "art/equipment-slot-level", "art/equipment-paralysis-frame",
                              "art/equipment-enhancement-panel/level-ribbon",
                              "art/equipment-enhancement-panel/forge-sparks-20261201",
                              "art/equipment-enhancement-panel/forge-burst-20261201",
                              "art/equipment-detail-faithful/reference-rows",
                              "art/pk-health-frame-gray", "art/pk-health-frame-red", "art/pk-health-frame-yellow",
                              "art/recycle-body-paper", "art/recycle-settings-paper"}
    # Large painted UI panels/skins stay visually identical at high-quality lossy WebP with exact alpha.
    high_quality_ui = key in {"art/recycle-body-controls", "art/bestiary/skin",
                              "art/popup-parchment-panel",
                              "art/equipment-enhancement-panel/approved-detail",
                              "art/equipment-enhancement-panel/forge-vignette"}
    eff_quality = 92 if high_quality_ui else quality
    eff_method = 6 if high_quality_ui else 4
    encoding = f"lossless-q{eff_quality}" if preserve_pixels else f"hq-q{eff_quality}-m{eff_method}" if high_quality_ui else f"q{eff_quality}"
    cached = STAGE / "texture-cache" / f"player-v2-{encoding}-{signature}.webp"
    if not cached.exists():
        cached.parent.mkdir(exist_ok=True, parents=True)
        temporary = cached.with_name(cached.stem + '-' + uuid.uuid4().hex + '.tmp')
        with Image.open(pixels) as source:
            # Keep small icons and thin pixel lettering exact, including transparent edges.
            lossless = preserve_pixels or max(source.size) <= 256
            source.save(temporary, format="WEBP", quality=eff_quality, method=eff_method,
                        lossless=lossless, alpha_quality=100, exact=True)
            with Image.open(temporary) as encoded:
                alpha = ImageChops.difference(source.convert("RGBA").getchannel("A"),
                                              encoded.convert("RGBA").getchannel("A"))
                if encoded.size != source.size or alpha.getbbox():
                    raise ValueError(f"Changed texture dimensions or alpha: {original}")
        os.replace(temporary, cached)
    chosen = cached if cached.stat().st_size < pixels.stat().st_size else pixels
    target = destination.with_suffix(chosen.suffix)
    copy(chosen, target)
    metadata = read(original.with_suffix(".png.meta"))
    if packed_size:
        for meta in metadata["subMetas"].values():
            if meta["importer"] == "sprite-frame":
                frame = meta["userData"]
                frame.update(width=packed_size[0], height=packed_size[1], rawWidth=packed_size[0],
                             rawHeight=packed_size[1], trimX=0, trimY=0, offsetX=0, offsetY=0, trimType="none")
                frame.pop("vertices", None)  # Creator regenerates the mesh for the packed dimensions.
    if chosen == cached:
        metadata["files"] = [".webp" if name == ".png" else name for name in metadata["files"]]
    write_json(target.with_suffix(target.suffix + ".meta"), metadata)
    return original, target, sword_layout


def stage_atlas(source, destination, images):
    pages = 0

    def page_name(match):
        nonlocal pages
        name = match[1].decode("utf-8")
        image = source.parent / name
        if image not in images:
            raise ValueError(f"Missing atlas page {name} in {source}")
        pages += 1
        return Path(name).with_suffix(images[image].suffix).as_posix().encode()

    # Page headers are separated by a blank line. Preserve all region geometry verbatim.
    data = re.sub(rb"(?m)^([^\r\n]+\.png)(?=\r?\n(?:size|format|filter):)",
                  page_name, source.read_bytes())
    if source.relative_to(RESOURCES).as_posix() == ZUMA_PAGE + "Pixels.atlas":
        width, height = ZUMA_PAGE_SIZE
        regions = re.findall(rb"rotate:\s*(\w+)\s+xy:\s*(\d+),\s*(\d+)\s+size:\s*(\d+),\s*(\d+)", data)
        if not regions or len(regions) != data.count(b"rotate:"):
            raise ValueError(f"Unrecognized atlas regions: {source}")
        for rotated, x, y, w, h in regions:
            if rotated != b"false" or int(x)+int(w) > width or int(y)+int(h) > height:
                raise ValueError(f"Atlas region exceeds trimmed page: {source}")
        data, changed = re.subn(rb"(?m)^size:\s*4096,\s*4096(?=\r?$)", f"size: {width},{height}".encode(), data)
        if changed != 1 or pages != 1:
            raise ValueError(f"Unexpected original page dimensions: {source}")
    if not pages:
        raise ValueError(f"No texture pages in {source}")
    write_if_changed(destination, data)


def encode_passable_rle(rows):
    encoded = []
    for line in rows:
        if not line or "1" not in line:
            encoded.append("")
            continue
        runs = []
        expect = "0"
        count = 0
        for ch in line:
            if ch == expect:
                count += 1
            else:
                runs.append(str(count))
                expect = "1" if expect == "0" else "0"
                count = 1
        if expect == "1" and count > 0:
            runs.append(str(count))
        encoded.append(",".join(runs))
    return ";".join(encoded)


def round_num(value):
    if isinstance(value, float):
        rounded = round(value, 3)
        return int(rounded) if rounded.is_integer() else rounded
    return value


def stage_map_json(source, destination):
    data = read(source)
    grid = data.get("collisionGrid")
    if isinstance(grid, dict) and isinstance(grid.get("passable"), list):
        grid["passableRle"] = encode_passable_rle(grid["passable"])
        del grid["passable"]
    scene = data.get("scene")
    if isinstance(scene, dict):
        for chunk in scene.get("floorChunks") or ():
            if isinstance(chunk, dict):
                chunk.pop("sha256", None)
        assets = scene.get("assets")
        if isinstance(assets, dict):
            for entry in assets.values():
                if isinstance(entry, dict):
                    entry.pop("sha256", None)
        for prop in scene.get("props") or ():
            if not isinstance(prop, dict):
                continue
            prop.pop("instanceId", None)
            if prop.get("role") != "npc":
                prop.pop("role", None)
            if prop.get("rotation") == 0:
                prop.pop("rotation", None)
            for key in ("x", "y", "scale", "width", "height", "depth"):
                if key in prop:
                    prop[key] = round_num(prop[key])
    write_json(destination, data)


def stage_audio(source, destination):
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        copy(source, destination)
        copy(source.with_suffix(source.suffix + ".meta"), destination.with_suffix(destination.suffix + ".meta"))
        return destination, destination.with_suffix(destination.suffix + ".meta")
    signature = hashlib.sha256(source.read_bytes()).hexdigest()
    cached = STAGE / "audio-cache" / f"mp3-128k-{signature}.mp3"
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        temporary = cached.with_name(cached.stem + "-" + uuid.uuid4().hex + ".tmp.mp3")
        subprocess.run(
            [ffmpeg, "-y", "-v", "error", "-i", str(source), "-codec:a", "libmp3lame", "-b:a", "128k", str(temporary)],
            check=True,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        os.replace(temporary, cached)
    chosen = cached if cached.stat().st_size < source.stat().st_size else source
    target = destination.with_suffix(chosen.suffix)
    copy(chosen, target)
    metadata = read(source.with_suffix(source.suffix + ".meta"))
    if chosen == cached:
        metadata["files"] = [".mp3" if name == ".wav" else name for name in metadata.get("files", [])]
    meta_target = target.with_suffix(target.suffix + ".meta")
    write_json(meta_target, metadata)
    return target, meta_target


def precompress_release(out, shared=None):
    compressible = {".js", ".json", ".css", ".atlas", ".wasm", ".bin", ".ttf", ".svg"}
    routes_file = out / "content-routes.json"
    routes = read(routes_file) if routes_file.is_file() else {}
    engine_dir = routes.get("engine")
    overrides = routes.get("overrides") or {}
    generated = 0
    for target in list(out.rglob("*")):
        if not target.is_file() or target.suffix not in compressible:
            continue
        raw = target.read_bytes()
        if len(raw) < 1024:
            continue
        gz = gzip.compress(raw, compresslevel=9, mtime=0)
        if len(gz) + 32 < len(raw):
            gz_path = target.with_name(target.name + ".gz")
            write_if_changed(gz_path, gz)
            if shared is not None:
                rel = target.relative_to(out).as_posix()
                shared_target = None
                if rel.startswith("startup/"):
                    shared_target = shared / (rel + ".gz")
                elif rel.startswith("cocos-js/") and engine_dir:
                    shared_target = shared / engine_dir / (rel[len("cocos-js/"):] + ".gz")
                elif rel.startswith("assets/"):
                    mapped = overrides.get(rel, rel)
                    if (shared / mapped).is_file():
                        shared_target = shared / (mapped + ".gz")
                if shared_target is not None:
                    write_if_changed(shared_target, gz)
            generated += 1
    return generated


def stage_bitmap_font(source, destination, images):
    font = ET.parse(source)
    for page in font.findall('pages/page'):
        texture = images.get(source.parent / page.attrib['file'])
        if texture:
            page.set('file', texture.relative_to(destination.parent).as_posix())
    write_if_changed(destination, ET.tostring(font.getroot(), encoding='utf-8', xml_declaration=True))


def stage(taptap=False, wechat=False):
    for name in ("package.json", "tsconfig.json"):
        copy(PROJECT / name, STAGE / name)
    for folder in ("settings", "extensions"):
        shutil.copytree(PROJECT / folder, STAGE / folder, dirs_exist_ok=True, copy_function=copy)
    catalog = read(RESOURCES / "data/map-catalog.json")
    if wechat:
        catalog["maps"] = [row for row in catalog["maps"] if row.get("enabled", True) and not row.get("previewOnly")]
    owner, floors, routes = scene_assets(catalog["maps"])
    map_json = {entry["resource"] + ".json" for entry in catalog["maps"]}
    world_map = read(RESOURCES / "data/mengzhong-world-map.json")
    appearance = world_map["appearance"]
    previews = set(appearance["regionPreviews"].values())
    world_art = {world_map["texture"], *appearance["regionPreviews"].values()}
    if appearance.get("forestCorrection"):
        world_art.add(appearance["forestCorrection"]["texture"])
    illustrations = {RESOURCES / (key + ".png") for key in world_art}
    # A later catalog revision may select one of these archived pictures again.
    catalog_text = json.dumps(world_map, ensure_ascii=False)
    excluded_art = {key for key in ARCHIVED_WORLD_ART if json.dumps(key) not in catalog_text}
    monsters = read(RESOURCES / "data/monster-catalog.json")["monsters"]
    outfits = read(RESOURCES / "data/outfit-art.json")["outfits"]
    # Keep every page and atlas next to each runtime rig, including the debug catalogue.
    rigs = {RESOURCES / Path(row["skeleton"]).parent for row in monsters + outfits if row.get("skeleton")}
    rigs.add(RESOURCES / "spine/human")
    if any(not directory.is_dir() for directory in rigs):
        raise RuntimeError("Skeleton catalogue refers to a missing directory")
    skipped_rigs = 0
    # WeChat already serves resources remotely. Keep the original resources.load paths.
    bundles = set() if wechat else set(owner.values())
    expected = set()
    image_jobs = []
    atlas_jobs = []
    bitmap_fonts = []
    skipped = 0
    for source in (PROJECT / "assets").rglob("*"):
        if not source.is_file():
            continue
        rel = source.relative_to(PROJECT)
        dest = STAGE / rel
        if wechat and source == RESOURCES / "data/map-catalog.json":
            write_json(dest, catalog)
            expected.add(dest)
            continue
        if wechat and source.name in ("preview-map-catalog.json", "preview-map-catalog.json.meta"):
            continue
        if source.is_relative_to(RESOURCES / "data/maps"):
            rel_res = source.relative_to(RESOURCES).as_posix()
            if rel_res.removesuffix(".meta") not in map_json:
                continue
            if source.suffix == ".json":
                stage_map_json(source, dest)
                expected.add(dest)
                continue
        if source.is_relative_to(RESOURCES / "audio"):
            if source.name.endswith(".wav.meta"):
                continue
            if source.suffix == ".wav":
                audio_target, meta_target = stage_audio(source, dest)
                expected.update((audio_target, meta_target))
                continue
        if source.is_relative_to(RESOURCES / "spine"):
            asset=Path(str(source).removesuffix(".meta"))
            if not any(asset.is_relative_to(rig) or rig.is_relative_to(asset) for rig in rigs):
                if source.suffix!=".meta":
                    skipped_rigs+=source.stat().st_size
                continue
        if source.is_relative_to(RESOURCES / "maps"):
            relative = source.relative_to(RESOURCES).as_posix()
            is_meta = relative.endswith(".meta")
            filename = relative.removesuffix(".meta")
            if not filename.endswith(".png"):
                continue
            key = filename[:-4]
            if key not in owner and key not in TOWN_UI:
                if not is_meta:
                    skipped += source.stat().st_size
                continue
            if not wechat:
                dest = STAGE / "assets" / owner.get(key, "resources") / relative
        if source.is_relative_to(RESOURCES):
            if source.relative_to(RESOURCES).as_posix() in PLAYER_FONTS:
                stage_player_font(source, dest, PROJECT, STAGE / "font-cache")
                expected.add(dest)
                continue
            if source.name.endswith(".png.meta"):
                continue
            if source.suffix == ".png":
                key = source.relative_to(RESOURCES).with_suffix("").as_posix()
                if key in excluded_art or key in RETIRED_UI_ART_KEYS or key.startswith(RETIRED_UI_ART_PREFIXES):
                    continue
                quality = 82 if key in floors else 84 if source in illustrations else 85 if key in owner else 88
                if key == world_map["texture"]:
                    quality = appearance.get("overviewWebpQuality", 76)
                image_jobs.append((source, dest, quality, key in previews))
                continue
            if source.suffix == ".atlas":
                atlas_jobs.append((source, dest))
                continue
            if source.suffix == '.fnt':
                bitmap_fonts.append((source, dest))
                continue
        copy(source, dest)
        expected.add(dest)
    with ThreadPoolExecutor(max_workers=4) as workers:
        staged = list(workers.map(stage_image, image_jobs))
    images = {original: target for original, target, _ in staged}
    write_json(STAGE / "combat-sheets.json", {original.stem: layout for original, _, layout in staged if layout})
    for target in images.values():
        expected.update((target, target.with_suffix(target.suffix + ".meta")))
    for source, dest in atlas_jobs:
        stage_atlas(source, dest, images)
        expected.add(dest)
    for source, dest in bitmap_fonts:
        stage_bitmap_font(source, dest, images)
        expected.add(dest)
    for name in bundles:
        meta = read(RESOURCES.with_suffix(".meta"))
        meta["uuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, "legend-project/mobile/" + name))
        meta["userData"].update(bundleName=name, priority=8)
        target = STAGE / "assets" / (name + ".meta")
        write_json(target, meta)
        expected.add(target)
    # Only files owned by this staging procedure may be retired on incremental builds.
    inventory = STAGE / "staged-files.json"
    for old in read(inventory) if inventory.exists() else ():
        path = (STAGE / old).resolve()
        if not path.is_relative_to((STAGE / "assets").resolve()):
            raise ValueError("Invalid staging inventory path")
        if path not in expected:
            path.unlink(missing_ok=True)
    write_json(inventory, sorted(p.relative_to(STAGE).as_posix() for p in expected))
    config = read(PROJECT / "build-config.json")
    config.update(debug=False, sourceMaps=False, md5Cache=True, outputName="player")
    if taptap:
        config["nativeCodeBundleMode"] = "asmjs"
    write_json(STAGE / "build-config.json", config)
    write_json(STAGE / "map-bundles.json", routes)
    print(f"{len(bundles)} map bundles, {len(images)} player textures, {len(atlas_jobs)} atlases, excluded {skipped / 2**20:.1f} MiB of unreferenced map PNGs and {skipped_rigs / 2**20:.1f} MiB of archived rig sources", flush=True)
    return list(images.values())


@contextmanager
def build_lock():
    import msvcrt
    STAGE.mkdir(parents=True, exist_ok=True)
    with (STAGE / "build.lock").open("a+b") as lock:
        lock.seek(0)
        announced = False
        while True:
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError as error:
                if error.errno not in (errno.EAGAIN, errno.EACCES):
                    raise
                if not announced:
                    print("Another mobile build is running, waiting for its staging directory.", flush=True)
                    announced = True
                time.sleep(1)
        try:
            yield
        finally:
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)


def reuse_previous_files(out):
    pointer = PUBLISHED / "current.json"
    previous_id = read(pointer)["release"] if pointer.is_file() else ""
    if not re.fullmatch("[0-9a-f]{16}", previous_id):
        return None
    previous = PUBLISHED / previous_id
    if not previous.is_dir():
        return None
    same = True
    files = [p for p in out.rglob("*") if p.is_file()]
    for target in files:
        published = previous / target.relative_to(out)
        if not published.is_file() or not filecmp.cmp(published, target, shallow=False):
            same = False
            continue
        # Only replace the private candidate. Published URLs retain their original content.
        temporary = target.with_name(target.name + ".link-tmp")
        try:
            os.link(published, temporary)
        except OSError:
            continue
        os.replace(temporary, target)
    if same and len(files) == sum(p.is_file() for p in previous.rglob("*")):
        return previous
    return None


def input_versions(review=False):
    names = [
        "package.json", "tsconfig.json", "build-config.json", "tools/finish-build.cjs",
        "tools/mobile-release.py", "tools/mobile_textures.py", "tools/mobile-ui-layouts.json",
        "tools/mobile_fonts.py", "tools/mobile-font-requirements.txt", "tools/mobile_skeletons.py",
        "tools/mobile_content.py", "tools/mobile-content-client.js",
        "tools/taptap_h5.py", "tools/player-save-test.cjs", "tools/fixtures/player-save-v1.json",
        "art-source/ui/loading-screens-20261127/home.png", "art-source/ui/loading-screens-20261127/travel.png",
        "tools/serve.cjs", "tools/mobile-download-gate.cjs",
    ]
    if review:
        names.extend([
            "tools/mobile-player-assets-test.py", "tools/mobile-cross-release-test.cjs",
            "tools/mobile-loading-test.cjs", "tools/mobile-startup-recovery-test.cjs", "tools/mobile-streaming-test.cjs",
            "tools/mobile-performance-test.cjs", "tools/mobile-budget-comparison.py",
        ])
    files = [PROJECT / name for name in names]
    for directory in ("assets", "settings", "extensions", "web/loading"):
        files.extend(p for p in (PROJECT / directory).rglob("*") if p.is_file())
    return {p: (info.st_size, info.st_mtime_ns) for p in files for info in (p.stat(),)}


def build(editor, review, taptap_output):
    while True:
        snapshot = input_versions(review)
        if build_candidate(editor, snapshot, review, taptap_output):
            return
        print("Project changed during the build. Restaging the latest sources.", flush=True)


def build_candidate(editor, snapshot, review, taptap_output):
    subprocess.run(["node", PROJECT / "tools/player-save-test.cjs"], cwd=PROJECT, check=True)
    for args in (["inventory-redesign.py", "verify"], ["monster-frame-batch.py", "guard"]):
        import sys
        subprocess.run([sys.executable, "-X", "utf8", PROJECT / "tools" / args[0], *args[1:]], cwd=PROJECT, check=True)
    images = stage(taptap=taptap_output is not None)
    out = STAGE / "build/player"
    if out.exists():
        if out.resolve() != STAGE.resolve() / "build/player":
            raise ValueError("Unexpected staging build path")
        shutil.rmtree(out)
    with ExitStack() as stack:
        args = [editor, "--no-sandbox", "--project", str(STAGE)]
        if taptap_output is not None:
            work = stack.enter_context(TemporaryDirectory(prefix="taptap-engine-"))
            args.extend(["--engine", str(prepare_engine(editor, Path(work)))])
        args.extend(["--build", "configPath=" + str(STAGE / "build-config.json")])
        log = stack.enter_context((STAGE / "creator.log").open("w", encoding="utf-8"))
        proc = subprocess.run(args, cwd=STAGE,
                              stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
    if proc.returncode != 36 or not (out / "index.html").is_file():
        raise RuntimeError(f"Creator exit {proc.returncode}, see {STAGE / 'creator.log'}")
    subprocess.run(["node", PROJECT / "tools/finish-build.cjs", out, STAGE / "map-bundles.json", UI_LAYOUTS_FILE, STAGE / "combat-sheets.json"], check=True)
    for bundle in {b for paths in read(STAGE / "map-bundles.json").values() for b in paths}:
        if not list((out / "assets" / bundle).glob("config*.json")):
            raise RuntimeError("Missing built bundle " + bundle)
    for source in images:
        bundle=source.relative_to(STAGE / "assets").parts[0]
        asset_id=read(source.with_suffix(source.suffix + ".meta"))["uuid"]
        directory=out / "assets" / bundle / "native" / asset_id[:2]
        matches=list(directory.glob(asset_id + ".*" + source.suffix))
        if len(matches)!=1 or matches[0].read_bytes()!=source.read_bytes():
            raise RuntimeError("Built texture missing or changed: "+str(source))
    if any(out.rglob("*.map")):
        raise RuntimeError("Unexpected release texture format or debug symbols")
    aliases = deduplicate_outfit_skeletons(out)
    if taptap_output is not None:
        publish_content_routes(out, None, aliases)
        prepare_entry(out)
        return package_player(out, taptap_output, lambda: snapshot == input_versions(review))
    publish_content_routes(out, SHARED_CONTENT, aliases)
    precompressed = precompress_release(out, SHARED_CONTENT)
    print(f"Pre-compressed {precompressed} gzip sidecars", flush=True)
    identical = reuse_previous_files(out)
    if snapshot != input_versions(review):
        return False
    PUBLISHED.mkdir(parents=True, exist_ok=True)
    destination = identical
    if destination is None:
        while destination is None or destination.exists():
            destination = PUBLISHED / uuid.uuid4().hex[:16]
    if identical is None:
        out.rename(destination)
    release = destination.name
    print(f"Testing candidate {release}", flush=True)
    checks = ["node", PROJECT / "tools/mobile-download-gate.cjs", release]
    if review:
        checks.append("--review")
    audit = subprocess.run(checks, cwd=PROJECT)
    if snapshot != input_versions(review):
        return False
    audit.check_returncode()
    if identical is not None:
        print("Current release is up to date: " + str(identical))
        return True
    pointer = PUBLISHED / "current.tmp"
    write_json(pointer, {"release": release})
    os.replace(pointer, PUBLISHED / "current.json")
    print("Published " + str(destination))
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage-only", action="store_true")
    parser.add_argument("--review", action="store_true", help="Run browser and visual acceptance before promotion")
    parser.add_argument("--taptap-output", type=Path, help="Build a standalone TapTap H5 ZIP at this path")
    parser.add_argument("--editor", default=os.environ.get("COCOS_CREATOR", "E:/CocosEditors/Creator/3.8.8/CocosCreator.exe"))
    args = parser.parse_args()
    with build_lock():
        if args.stage_only:
            stage()
        else:
            build(args.editor, args.review, args.taptap_output)

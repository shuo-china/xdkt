"""Check the actual H5 fonts, native outfit bodies and world map previews."""
import argparse
from collections import defaultdict
import hashlib
from io import BytesIO
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

from mobile_fonts import DETAIL_FONT, PLAYER_FONTS, font_characters
from mobile_textures import resize_region_preview


PROJECT = Path(__file__).resolve().parents[1]
RESOURCES = PROJECT / "assets/resources"


def native_paths(release, source, pattern):
    asset_id = json.loads(source.with_suffix(source.suffix + ".meta").read_bytes())["uuid"]
    directory = release / "assets/resources/native" / asset_id[:2]
    return list(directory.glob(asset_id + "." + pattern))


def native_file(release, source, pattern):
    [file] = native_paths(release, source, pattern)
    return file


def verify_fonts(release):
    rows = {}
    for key in sorted(PLAYER_FONTS):
        source = RESOURCES / key
        native = native_file(release, source, "*/*.ttf")
        with TTFont(source) as original, TTFont(native) as player:
            required = font_characters(key, PROJECT).intersection(original.getBestCmap())
            assert required <= player.getBestCmap().keys(), f"Missing glyphs: {key}"
            for name_id in (0, 13, 14):
                before = {n.toUnicode() for n in original["name"].names if n.nameID == name_id}
                after = {n.toUnicode() for n in player["name"].names if n.nameID == name_id}
                assert before == after, f"Font attribution changed: {key}, {name_id}"
        before = ImageFont.truetype(str(source), 38)
        after = ImageFont.truetype(str(native), 38)
        strings = ["木剑 +1000", "强化等级：123", "基本属性", "附加属性"] if key == DETAIL_FONT else ["+1", "+3,800", "+4,000"]
        for run in strings + [chr(n) for n in sorted(required)]:
            a, b = before.getmask(run), after.getmask(run)
            assert before.getbbox(run) == after.getbbox(run) and before.getlength(run) == after.getlength(run), (key, run)
            assert a.size == b.size and bytes(a) == bytes(b), f"Font glyph raster changed: {key}, {run}"
        assert native.stat().st_size < source.stat().st_size, key
        rows[key] = {"sourceBytes": source.stat().st_size, "playerBytes": native.stat().st_size, "glyphsChecked": len(required)}
    return rows


def verify_skeletons(release):
    catalog = json.loads((RESOURCES / "data/outfit-art.json").read_bytes())
    sources = defaultdict(list)
    for key in sorted({r["skeleton"] for r in catalog["outfits"] if r.get("skeleton")}):
        source = (RESOURCES / key).with_suffix(".skel")
        sources[hashlib.sha256(source.read_bytes()).digest()].append(source)
    stored = 0
    for digest, members in sources.items():
        files = [f for source in members for f in native_paths(release, source, "*.bin")]
        assert len(files) == 1 and hashlib.sha256(files[0].read_bytes()).digest() == digest, members
        stored += files[0].stat().st_size
    base = RESOURCES / "spine/human/human.skel"
    assert native_file(release, base, "*.bin").read_bytes() == base.read_bytes(), "Base skeleton changed"
    return {"outfits": sum(map(len, sources.values())), "uniqueBinaries": len(sources),
            "playerBytes": stored, "sourceBytes": sum(p.stat().st_size for paths in sources.values() for p in paths)}


def compare_at_size(first, second, width, height):
    size = (width, height)
    images = [im.convert("RGB").resize(size, Image.Resampling.LANCZOS) for im in (first, second)]
    hist = ImageChops.difference(*images).histogram()
    mse = sum(n * (i % 256) ** 2 for i, n in enumerate(hist)) / sum(hist)
    return round(10 * math.log10(255**2 / mse), 2) if mse else 100


def verify_previews(release, report_dir):
    regions = json.loads((RESOURCES / "data/mengzhong-world-map.json").read_bytes())["appearance"]["regionPreviews"]
    gallery = Image.new("RGB", (760, 220 * len(regions)), "#f5f1e8") if report_dir else None
    rows = {}
    for index, (name, key) in enumerate(regions.items()):
        source = RESOURCES / (key + ".png")
        output = native_file(release, source, "*.webp")
        with Image.open(source) as original, Image.open(output) as player:
            scaled = resize_region_preview(original)
            assert player.size == scaled.size, (key, player.size, scaled.size)
            assert ImageChops.difference(player.convert("RGBA").getchannel("A"), scaled.convert("RGBA").getchannel("A")).getbbox() is None, key
            # Compare at a matched physical width against the previous full-size,
            # quality-84 H5 encoding as well as against the authoring PNG.
            baseline_buffer = BytesIO()
            original.save(baseline_buffer, "WEBP", quality=84, method=4, alpha_quality=100, exact=True)
            baseline = Image.open(baseline_buffer)
            old_scores, png_scores = {}, {}
            for width in (360, 720, 1080):
                height = round(width * original.height / original.width)
                old_scores[width] = compare_at_size(baseline, player, width, height)
                png_scores[width] = compare_at_size(original, player, width, height)
            assert min(old_scores.values()) >= 30, f"Preview regression: {key}, {old_scores}"
            rows[name] = {"size": player.size, "sourceSize": original.size, "playerBytes": output.stat().st_size,
                          "previousEncodingBytes": len(baseline_buffer.getbuffer()), "priorPSNRdB": old_scores,
                          "sourcePSNRdB": png_scores}
            if gallery:
                draw = ImageDraw.Draw(gallery)
                for col, (label, im) in enumerate((("Authoring PNG", original), ("H5 WebP", player))):
                    thumb = im.convert("RGB")
                    thumb.thumbnail((360, 184), Image.Resampling.LANCZOS)
                    x, y = 12 + 380 * col, index * 220 + 8
                    draw.text((x, y), f"{name} / {label}", fill="#282621")
                    gallery.paste(thumb, (x, y + 21))
    if gallery:
        gallery.save(report_dir / "travel-previews.jpg", quality=95, subsampling=0)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path, help="Versioned H5 release directory")
    parser.add_argument("--report", type=Path, help="Write the measured JSON and side-by-side preview sheet")
    args = parser.parse_args()
    if args.report:
        args.report.mkdir(parents=True, exist_ok=True)
    result = {"fonts": verify_fonts(args.release), "skeletons": verify_skeletons(args.release),
              "previews": verify_previews(args.release, args.report)}
    text = json.dumps(result, ensure_ascii=False, indent=2)
    if args.report:
        (args.report / "player-assets.json").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()

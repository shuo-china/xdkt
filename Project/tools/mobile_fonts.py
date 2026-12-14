"""Subset the two downloadable H5 fonts in staging, preserving the editor originals."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
from tempfile import NamedTemporaryFile

try:
    import fontTools
    from fontTools import subset
    from fontTools.ttLib import TTFont
except ModuleNotFoundError as error:
    if error.name != "fontTools":
        raise
    raise SystemExit(
        "Install the H5 font build dependency with python -m pip install -r tools/mobile-font-requirements.txt"
    ) from error


DETAIL_FONT = "art/equipment-detail-pixel-faithful-20261113/detail-bold.otf"
PICKUP_FONT = "art/pickup-original/font.ttf"
PLAYER_FONTS = {DETAIL_FONT, PICKUP_FONT}
_ESCAPED_CODEPOINT = re.compile(r"\\u(?:\{([\da-fA-F]{1,6})\}|([\da-fA-F]{4}))")


def font_characters(key, project):
    # This preview only displays quantities. Include its authored text to pick up
    # future captions or units alongside all printable ASCII and formatted digits.
    characters = set(chr(n) for n in range(32, 127))
    if key == PICKUP_FONT:
        scripts = [project / "assets/scripts/OriginalPickupPreview.ts"]
    elif key == DETAIL_FONT:
        scripts = (project / "assets/scripts").rglob("*.ts")
        for config in (project / "assets/resources/data").rglob("*.json"):
            # ensure_ascii=False also recovers glyphs encoded as surrogate pairs
            # in item names and localized configuration strings.
            value = json.loads(config.read_text(encoding="utf-8-sig"))
            characters.update(json.dumps(value, ensure_ascii=False))
    else:
        raise ValueError(f"Unknown player font: {key}")
    for script in scripts:
        content = script.read_text(encoding="utf-8-sig")
        characters.update(content)
        for escaped, fixed in _ESCAPED_CODEPOINT.findall(content):
            characters.add(chr(int(escaped or fixed, 16)))
    return {ord(c) for c in characters if ord(c) >= 32}


def rename_subset(font, family, style):
    # Keep copyright, license and designer records. A staged derivative uses its
    # own family names, including the CFF/PostScript names for the CJK font.
    full = family + " " + style
    postscript = family.replace(" ", "") + "-" + style
    names = {1: family, 3: postscript, 4: full, 6: postscript, 16: family,
             18: full, 20: postscript, 21: family, 25: postscript}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = postscript
        top = cff.topDictIndex[0]
        top.FamilyName = family
        top.FullName = full
        for i, subfont in enumerate(top.FDArray):
            subfont.FontName = f"{postscript}-{i}"


def stage_player_font(source, destination, project, cache_dir):
    key = source.relative_to(project / "assets/resources").as_posix()
    required = font_characters(key, project)
    fingerprint = hashlib.sha256(Path(__file__).read_bytes())
    for data in (fontTools.__version__.encode(), source.read_bytes(),
                 ",".join(map(str, sorted(required))).encode()):
        fingerprint.update(data)
    cache_dir.mkdir(parents=True, exist_ok=True)
    cached = cache_dir / (fingerprint.hexdigest() + source.suffix)
    if not cached.is_file():
        with TTFont(source, recalcTimestamp=False) as font:
            supported = required.intersection(font.getBestCmap())
            options = subset.Options()
            options.layout_features = ["*"]
            options.name_IDs = ["*"]
            options.name_languages = ["*"]
            options.name_legacy = True
            worker = subset.Subsetter(options)
            worker.populate(unicodes=supported)
            worker.subset(font)
            family = "Project Equipment" if key == DETAIL_FONT else "Project Pickup"
            rename_subset(font, family, "Bold" if key == DETAIL_FONT else "Regular")
            with NamedTemporaryFile(dir=cache_dir, delete=False) as tmp:
                temporary = Path(tmp.name)
            try:
                font.save(temporary)
                with TTFont(temporary) as result:
                    if not supported.issubset(result.getBestCmap()):
                        raise ValueError(f"Missing player glyphs in {key}")
                os.replace(temporary, cached)
            finally:
                temporary.unlink(missing_ok=True)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.is_file() or destination.read_bytes() != cached.read_bytes():
        shutil.copyfile(cached, destination)


"""Package a reviewed H5 release for an ordinary static host, with index.html at the ZIP root."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


def package(release, output):
    root = Path(__file__).resolve().parents[1]
    if not re.fullmatch(r"[0-9a-f]{16}", release) or release == "0" * 16:
        raise ValueError("Invalid player release")
    directory = root / "build/mobile-web" / release
    if not (root / "reports/h5-download-budget" / release / "review-passed.json").is_file():
        raise ValueError("Player has not completed H5 release review")
    routes = json.loads((directory / "content-routes.json").read_bytes())
    compact = lambda value: json.dumps(value, sort_keys=True, separators=(",", ":")).replace("<", "\\u003c")
    html = (directory / "index.html").read_text(encoding="utf-8")
    old_routes = compact(routes)
    if html.count(old_routes) != 1 or not routes["engine"]:
        raise ValueError("Cannot identify the versioned server resource configuration")
    # All engine and asset files are in this ZIP, including on hosts with a /v/<id>/ prefix.
    routes["engine"] = None
    html = html.replace(old_routes, compact(routes))
    names = {}
    for name in ("loading/loading.js", "loading/loading.css"):
        source = directory / name
        digest = hashlib.sha256(source.read_bytes()).hexdigest()[:12]
        target = "loading/" + source.stem + "." + digest + source.suffix
        if html.count('"./' + name + '"') != 1:
            raise ValueError("Cannot identify loading asset " + name)
        html = html.replace('"./' + name + '"', '"./' + target + '"')
        names[name] = target
    replacements = {"index.html": html.encode(), "content-routes.json": compact(routes).encode()}
    files = sorted(p for p in directory.rglob("*") if p.is_file())
    if output.suffix.lower() != ".zip" or any(p.suffix == ".map" for p in files):
        raise ValueError("Invalid H5 ZIP target or unexpected debug files")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent, prefix="standalone-h5-") as temporary:
        candidate = Path(temporary) / output.name
        with ZipFile(candidate, "w", compression=ZIP_DEFLATED, compresslevel=9, allowZip64=False) as archive:
            for source in files:
                name = source.relative_to(directory).as_posix()
                if name in replacements:
                    archive.writestr(name, replacements[name])
                else:
                    archive.write(source, names.get(name, name))
        with ZipFile(candidate) as archive:
            if len(archive.namelist()) != len(files) or archive.testzip() is not None:
                raise ValueError("H5 ZIP integrity check failed")
            for source in files:
                name = source.relative_to(directory).as_posix()
                expected = replacements[name] if name in replacements else source.read_bytes()
                if archive.read(names.get(name, name)) != expected:
                    raise ValueError("H5 ZIP content mismatch: " + name)
        candidate.replace(output)
    print(f"Packaged reviewed {release}, {len(files)} files, {output.stat().st_size} bytes: {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    package(args.release, args.output.resolve())

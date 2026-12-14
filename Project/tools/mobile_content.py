"""Publish immutable Cocos download targets without changing Creator asset identifiers."""
import base64
import filecmp
import hashlib
import json
import os
from pathlib import Path
import re
import shutil


def link_content(source, target):
    if target.exists():
        return filecmp.cmp(source, target, shallow=False)
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(source, target)
    except OSError:
        temporary = target.with_suffix(target.suffix + ".tmp")
        shutil.copyfile(source, temporary)
        os.replace(temporary, target)
    return True


def publish_shared_content(out, shared):
    # Creator's UUID + short digest is stable across builds. Disambiguate a short-hash
    # collision by full content hash, preserving previously published immutable URLs.
    overrides = {}
    for bundle in (out / "assets").iterdir():
        for group in ("import", "native"):
            for source in (bundle / group).rglob("*"):
                if not source.is_file():
                    continue
                name = source.relative_to(out).as_posix()
                if not link_content(source, shared / name):
                    digest = hashlib.sha256(source.read_bytes()).hexdigest()
                    override = f"by-hash/{digest}/{source.name}"
                    if not link_content(source, shared / override):
                        raise ValueError(f"Immutable content mismatch: {name}")
                    overrides[name] = override

    # ES/SystemJS engine modules have sibling-relative imports, including Spine WASM.
    # Give the whole dependency graph one immutable base URL.
    engine = out / "cocos-js"
    files = sorted(p for p in engine.rglob("*") if p.is_file())
    if not files:
        raise ValueError("Missing Creator engine files")
    tree = hashlib.sha256()
    for source in files:
        tree.update(source.relative_to(engine).as_posix().encode() + b"\0")
        tree.update(hashlib.sha256(source.read_bytes()).digest())
    engine_path = "engine/" + tree.hexdigest() + "/cocos-js"
    for source in files:
        if not link_content(source, shared / engine_path / source.relative_to(engine)):
            raise ValueError(f"Immutable engine mismatch: {source.name}")

    return engine_path, overrides


def write_startup_index(out, shared):
    # Keep the first response small enough to start measuring progress on a weak connection.
    # Large Creator records already have immutable URLs. Batch only the small records.
    files, packs = {}, {}
    records = []
    pack_bytes = 2

    def flush_pack():
        if not records:
            return
        body = b"{" + b",".join(records) + b"}"
        digest = hashlib.sha256(body).hexdigest()[:16]
        key = f"startup/imports.{digest}.json"
        dest = out / key
        dest.parent.mkdir(exist_ok=True)
        dest.write_bytes(body)
        if shared is not None and not link_content(dest, shared / key):
            raise ValueError(f"Immutable startup metadata mismatch: {key}")
        packs[key] = len(body)
        records.clear()

    for bundle in sorted((out / "assets").iterdir()):
        for group in ("import", "native"):
            for source in sorted((bundle / group).rglob("*")):
                if not source.is_file():
                    continue
                key = source.relative_to(out).as_posix()
                size = source.stat().st_size
                if group != "import" or source.suffix != ".json" or size > 128 * 1024:
                    files[key] = size
                    continue
                record = (json.dumps(key) + ":" + json.dumps(source.read_text(encoding="utf-8"),
                                                               ensure_ascii=False)).encode("utf-8")
                if pack_bytes + len(record) + 1 > 512 * 1024:
                    flush_pack()
                    pack_bytes = 2
                records.append(record)
                pack_bytes += len(record) + 1
    flush_pack()
    body = json.dumps({"packs": packs, "files": files}, separators=(",", ":")).encode()
    name = "startup-assets." + hashlib.sha256(body).hexdigest()[:16] + ".json"
    (out / name).write_bytes(body)
    return name


def publish_content_routes(out, shared, aliases):
    engine, overrides = publish_shared_content(out, shared) if shared is not None else (None, {})
    startup = write_startup_index(out, shared)
    routes = {"engine": engine, "aliases": aliases, "overrides": overrides, "startup": startup,
              "startupBytes": (out / startup).stat().st_size}
    compact = json.dumps(routes, sort_keys=True, separators=(",", ":"))
    (out / "content-routes.json").write_text(compact, encoding="utf-8")
    index = out / "index.html"
    html = index.read_text(encoding="utf-8")
    icon = base64.b64encode((out / "favicon.ico").read_bytes()).decode("ascii")
    html = html.replace('href="favicon.ico"', f'href="data:image/x-icon;base64,{icon}"')
    import_tag = re.search(r'<script\b[^>]*src="(src/import-map[^"]*\.json)"[^>]*>\s*</script>', html)
    boot = re.search(r"System\.import\(('\./index[^']*\.js')\)", html)
    if not import_tag or not boot:
        raise ValueError("Unrecognized Creator bootstrap")
    import_file = import_tag[1]
    import_data = json.loads((out / import_file).read_text(encoding="utf-8"))
    if set(import_data) != {"imports"} or "cc" not in import_data["imports"]:
        raise ValueError("Unrecognized Creator import map")
    client = Path(__file__).with_name("mobile-content-client.js").read_text(encoding="utf-8")
    args = json.dumps([routes, import_file, import_data], separators=(",", ":"), sort_keys=True).replace("<", "\\u003c")
    html = html.replace(boot[0], f"startPlayer({boot[1]})", 1)
    html = html.replace(import_tag[0], "<script>\n" + client + "\nconst startPlayer = configurePlayerContent(..." + args + ");\n</script>", 1)
    index.write_text(html, encoding="utf-8")

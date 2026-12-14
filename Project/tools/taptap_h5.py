"""Prepare a self-contained H5 upload archive from a Creator player."""
import hashlib
import json
import re
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


def prepare_engine(editor, target):
    source = Path(editor).resolve().parent / "resources/resources/3d/engine"
    if not (source / "cc.config.json").is_file():
        raise FileNotFoundError(f"Missing Creator engine at {source}")
    # The compiler resolves junctions to their real source paths when checking rootDir.
    shutil.copytree(source, target, dirs_exist_ok=True)
    config_path = target / "cc.config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config["constants"]["SUPPORT_JIT"]["value"] = False
    config_path.write_text(json.dumps(config, indent=4) + "\n", encoding="utf-8")
    return target


def write_script(root, name, content):
    body = content.encode("utf-8")
    digest = hashlib.sha256(body).hexdigest()[:12]
    filename = f"{name}.{digest}.js"
    (root / filename).write_bytes(body)
    return filename


def fingerprint_loading_stylesheet(root, html):
    # Some TapTap clients use a legacy decoding fallback for CSS. The stylesheet
    # must remain ASCII-safe and versioned, including on an old cached player URL.
    stylesheet = root / "loading/loading.css"
    body = stylesheet.read_bytes()
    body.decode("ascii")
    digest = hashlib.sha256(body).hexdigest()[:12]
    versioned = stylesheet.with_name(f"loading.{digest}.css")
    old_link = 'href="./loading/loading.css"'
    if html.count(old_link) != 1:
        raise ValueError("Expected one loading stylesheet link")
    stylesheet.rename(versioned)
    return html.replace(old_link, f'href="./loading/{versioned.name}"')


def protect_player_encoding(root, html):
    # Classic scripts and HTML may be served with a bad HTTP charset. A UTF-8
    # signature takes precedence without rewriting JavaScript tokens. JSON is
    # kept BOM-free and decoded by Fetch's UTF-8 JSON reader.
    for script in root.rglob("*.js"):
        body = script.read_bytes()
        if body.isascii() or body.startswith(b"\xef\xbb\xbf"):
            continue
        encoded = body.decode("utf-8").encode("utf-8-sig")
        if re.fullmatch(r"(?:loading|taptap-config|taptap-player)\.[a-f0-9]{12}\.js", script.name):
            stem = script.name.split(".")[0]
            digest = hashlib.sha256(encoded).hexdigest()[:12]
            versioned = script.with_name(f"{stem}.{digest}.js")
            old_link = "./" + script.relative_to(root).as_posix()
            if old_link not in html:
                raise ValueError(f"Missing HTML link to {old_link}")
            html = html.replace(old_link, "./" + versioned.relative_to(root).as_posix())
            versioned.write_bytes(encoded)
            script.unlink()
        else:
            script.write_bytes(encoded)
    html, count = re.subn(r'[ \t]*<meta charset="utf-8">[ \t]*(?:\r?\n)?', "", html,
                          count=1, flags=re.IGNORECASE)
    if count != 1 or "<head>" not in html:
        raise ValueError("Missing HTML UTF-8 declaration")
    return html.replace("<head>", '<head>\n<meta charset="utf-8">', 1)


def prepare_entry(root):
    index = root / "index.html"
    html = index.read_text(encoding="utf-8")
    if html.count("<html>") != 1:
        raise ValueError("Expected one TapTap player document root")
    html = html.replace("<html>", "<html data-taptap-player>", 1)
    html = fingerprint_loading_stylesheet(root, html)
    # An updated archive may be served at the same URL as the previous player.
    # Pin the recovery controls to the same build as the resource loader.
    loading = root / "loading/loading.js"
    digest = hashlib.sha256(loading.read_bytes()).hexdigest()[:12]
    script = loading.with_name(f"loading.{digest}.js")
    loading.rename(script)
    html = html.replace('src="./loading/loading.js"', f'src="./loading/{script.name}"')
    entry = re.search(r"startPlayer\('\./(index\.[a-f0-9]+\.js)'\)", html)
    if not entry:
        raise ValueError("Missing Cocos entry script")
    entry_file = root / entry[1]
    entry_text = entry_file.read_text(encoding="utf-8")
    if entry_text.count("console.error(err);") != 1:
        raise ValueError("Missing Cocos startup error handler")
    entry_text = entry_text.replace(
        "console.error(err);", "window.gameLoading.fail('H5-ENGINE'); console.error(err);"
    )
    wrapped_entry = write_script(root, "taptap-player", entry_text)
    html = html.replace(entry[1], wrapped_entry)
    entry_file.unlink()
    html = html.replace(
        "function(err) { console.error(err); }",
        "function(err) { window.gameLoading.fail('H5-ENGINE'); console.error(err); }",
    )

    def move_scripts(match):
        scripts = re.findall(r"<script>([\s\S]*?)</script>", match[0])
        filename = write_script(root, "taptap-config", ";\n".join(scripts))
        return f'<script src="./{filename}"></script>\n'

    # TapTap may serve the page with a CSP that restricts inline script execution.
    html = re.sub(r"(?:<script>[\s\S]*?</script>[ \t\r\n]*)+", move_scripts, html)
    index.write_text(protect_player_encoding(root, html), encoding="utf-8-sig")


def package_player(root, destination, sources_are_current):
    if destination.suffix.lower() != ".zip":
        raise ValueError("TapTap output must be a .zip file")
    files = sorted(file for file in root.rglob("*") if file.is_file())
    names = ["game/" + file.relative_to(root).as_posix() for file in files]
    if "game/index.html" not in names or "game/game.json" in names:
        raise ValueError("TapTap requires a single game directory containing index.html")
    if any(file.suffix in (".wasm", ".map") for file in files):
        raise ValueError("TapTap player unexpectedly contains Wasm or source maps")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="taptap-", dir=destination.parent) as stage:
        candidate = Path(stage) / destination.name
        with ZipFile(candidate, "w", compression=ZIP_DEFLATED, compresslevel=9, allowZip64=False) as archive:
            archive.mkdir("game")
            for file, name in zip(files, names):
                archive.write(file, name)
        with ZipFile(candidate) as archive:
            if archive.namelist() != ["game/", *names] or archive.testzip() is not None:
                raise ValueError("TapTap package failed ZIP verification")
        if not sources_are_current():
            return False
        candidate.replace(destination)
    print(f"Packaged {len(files)} files, {destination.stat().st_size} bytes: {destination}", flush=True)
    return True

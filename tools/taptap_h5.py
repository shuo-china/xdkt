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


def prepare_entry(root):
    index = root / "index.html"
    html = index.read_text(encoding="utf-8")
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
    index.write_text(html, encoding="utf-8")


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

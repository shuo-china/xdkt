import hashlib
import json
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def artwork_history(project, source):
    seen = set()
    while True:
        path = (project / source).resolve()
        if path in seen:
            raise ValueError(f"Cycle in artwork source history: {source}")
        seen.add(path)
        registration = read(path)
        yield path, registration
        if registration.get("receipts"):
            return
        previous = registration.get("previous") or registration.get("previousSource")
        if isinstance(previous, dict):
            previous = previous.get("source")
        if not isinstance(previous, str) or not previous:
            raise ValueError(f"No artwork receipts in source history: {source}")
        source = previous


def require_artwork(runtime, master, expected):
    for path in (master, runtime):
        if not path.is_file():
            raise FileNotFoundError(f"Missing artwork: {path} (runtime {runtime}, master {master})")
        if sha(path) != expected:
            raise ValueError(f"Artwork checksum mismatch: {path} (runtime {runtime}, master {master})")


def panel_artwork(project, active):
    panel = {}
    for path, registration in reversed(list(artwork_history(project, read(active)["source"]))):
        for runtime, digest in registration.get("runtime", {}).items():
            if runtime.startswith("assets/resources/art/") and Path(runtime).suffix == ".png":
                panel[runtime] = (path.parent / "runtime" / runtime, digest)
        for item in registration.get("receipts", []):
            panel[item["runtime"]] = (project / item["master"], item["sha256"])
    for runtime, (master, digest) in panel.items():
        require_artwork(project / runtime, master, digest)
    return panel

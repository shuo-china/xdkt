"""Install the versioned artwork over the registered road-dressing layout."""
import hashlib
import json
from pathlib import Path
import shutil
import uuid

from pack import HERE, OUTPUT, PEOPLE, PROJECT, RESOURCES, SHOPS, TEXTURES

REV = HERE.name


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def write(path, value):
    data = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    temp = path.with_name(path.name+".tmp")
    temp.write_bytes(data.encode("utf8"))
    temp.replace(path)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def install():
    map_path = RESOURCES / "data/maps/mengzhong.json"
    data = read(map_path)
    assert data == read(HERE / "before-map.json"), "A different town map is active"
    active_path = PROJECT / "art-source/maps/mengzhong-active.json"
    active = read(active_path)
    assert active["revision"] == data["revision"] == "town-road-ground-dressing-20261115"
    manifest_path = PROJECT / "resource-manifest.json"
    manifest = read(manifest_path)
    source_map = HERE / "installed-map.json"
    dest = RESOURCES / "maps" / REV
    dest.mkdir(exist_ok=True)
    rows = {}
    textures = {}
    def record(path, source):
        rel = path.relative_to(PROJECT).as_posix()
        rows[rel] = dict(path=rel, sha256=digest(path), source=source.as_posix(),
                         sourceSha256=digest(source), artSource=REV)
    def guid(name):
        return str(uuid.uuid5(uuid.NAMESPACE_URL, REV+"/"+name))
    directory_meta = read(RESOURCES / "maps/mengzhong-editor-approved.meta")
    directory_meta["uuid"] = guid("directory")
    write(dest.with_suffix(".meta"), directory_meta)
    record(dest.with_suffix(".meta"), dest.with_suffix(".meta"))
    def texture(previous):
        filename = Path(previous).name + ".png"
        path = dest / filename
        shutil.copyfile(TEXTURES / filename, path)
        meta_path = path.with_suffix(".png.meta")
        template = read(RESOURCES / (previous + ".png.meta"))
        meta = json.loads(json.dumps(template).replace(template["uuid"], guid(filename)))
        write(meta_path, meta)
        record(path, TEXTURES / filename)
        record(meta_path, meta_path)
        textures[path.relative_to(RESOURCES).as_posix()] = digest(path)
        return path.with_suffix("").relative_to(RESOURCES).as_posix(), digest(path)
    for key in SHOPS + PEOPLE:
        asset = data["scene"]["assets"][key]
        asset["texture"], asset["sha256"] = texture(asset["texture"])
        if "animation" in asset:
            asset["animation"]["texture"], _ = texture(asset["animation"]["texture"])
    data["subjectArtRevision"] = REV
    table = json.dumps(textures, sort_keys=True) + data["scene"]["registrySha256"]
    data["scene"]["registrySha256"] = hashlib.sha256(table.encode()).hexdigest()
    write(source_map, data)
    assert read(map_path) == read(HERE / "before-map.json")
    write(map_path, data)
    record(map_path, source_map)
    for index, row in enumerate(manifest["resources"]):
        if row["path"] in rows:
            replacement = rows.pop(row["path"])
            replacement["previousSource"] = row
            manifest["resources"][index] = replacement
    manifest["resources"].extend(rows.values())
    manifest["resourceCount"] = len(manifest["resources"])
    write(manifest_path, manifest)
    active.update(subjectArtRevision=REV, subjectArtSource=f"art-source/maps/{REV}/registration.json")
    write(active_path, active)
    write(HERE / "registration.json", dict(revision=REV, layoutSource=active["source"],
          subjects=SHOPS+PEOPLE, textures=textures, art_source="host_image", route="built-in image_gen",
          generationCalls=7, originals=str(OUTPUT / "originals"), prompts=str(OUTPUT / "prompts.json"),
          mapSha256=digest(map_path)))


if __name__ == "__main__":
    install()

"""Publish the registered scene textures without changing the town's spatial data."""
import hashlib
import json
import shutil
import uuid

from PIL import Image

from art import HERE, MAP, ORIGINALS, OUT, READ, RES, ROOT, TEXTURES, sha

REV = HERE.name


def save(path, value):
    data = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    temp = path.with_name(path.name + ".writing")
    temp.write_bytes(data.encode("utf8"))
    temp.replace(path)


def install():
    map_path = RES / "data/maps/mengzhong.json"
    data = READ(map_path)
    assert data == MAP, "Map changed since art registration"
    old_scene = data["scene"]
    jobs = [(key, asset) for key, asset in old_scene["assets"].items() if "animation" not in asset]
    jobs.extend((chunk["texture"].split("/")[-1], chunk) for chunk in old_scene["floorChunks"])
    assert {key for key, _ in jobs} == {p.stem for p in TEXTURES.glob("*.png")}
    assert len(jobs) == 74
    dest = RES / "maps" / REV
    dest.mkdir(exist_ok=True)
    rows, textures = {}, {}

    def record(path, source):
        key = path.relative_to(ROOT).as_posix()
        rows[key] = dict(path=key, sha256=sha(path), source=source.as_posix(),
                         sourceSha256=sha(source), artSource=REV)

    def guid(name):
        return str(uuid.uuid5(uuid.NAMESPACE_URL, REV + "/" + name))

    directory = READ(RES / "maps/mengzhong-editor-approved.meta")
    directory["uuid"] = guid("directory")
    save(dest.with_suffix(".meta"), directory)
    record(dest.with_suffix(".meta"), dest.with_suffix(".meta"))
    for key, asset in jobs:
        filename = key + ".png"
        path = dest / filename
        previous = RES / (asset["texture"] + ".png")
        source = TEXTURES / filename
        assert Image.open(source).size == Image.open(previous).size == (asset["width"], asset["height"]), key
        assert sha(source) != sha(previous), key
        shutil.copyfile(source, path)
        template = READ(previous.with_suffix(".png.meta"))
        meta = json.loads(json.dumps(template).replace(template["uuid"], guid(filename)))
        for sub in meta["subMetas"].values():
            sub["displayName"] = key
        meta_path = path.with_suffix(".png.meta")
        save(meta_path, meta)
        record(path, source)
        record(meta_path, meta_path)
        textures[path.relative_to(RES).as_posix()] = sha(path)
        asset.update(texture=path.with_suffix("").relative_to(RES).as_posix(), sha256=sha(path))
    data["environmentArtRevision"] = REV
    table = json.dumps(textures, sort_keys=True) + old_scene["registrySha256"]
    old_scene["registrySha256"] = hashlib.sha256(table.encode()).hexdigest()
    save(HERE / "installed-map.json", data)
    assert READ(map_path) == MAP
    save(map_path, data)
    record(map_path, HERE / "installed-map.json")
    manifest_path = ROOT / "resource-manifest.json"
    manifest = READ(manifest_path)
    for index, row in enumerate(manifest["resources"]):
        if row["path"] in rows:
            updated = rows.pop(row["path"])
            updated["previousSource"] = row
            manifest["resources"][index] = updated
    manifest["resources"].extend(rows.values())
    manifest["resourceCount"] = len(manifest["resources"])
    save(manifest_path, manifest)
    active_path = ROOT / "art-source/maps/mengzhong-active.json"
    active = READ(active_path)
    assert active["subjectArtRevision"] == data["subjectArtRevision"]
    active.update(environmentArtRevision=REV, environmentArtSource=f"art-source/maps/{REV}/registration.json")
    save(active_path, active)
    save(HERE / "registration.json", dict(revision=REV, prior=active["subjectArtSource"],
         textures=textures, beforeSha256=sha(HERE / "before-map.json"), mapSha256=sha(map_path),
         originals={p.name:sha(p) for p in sorted(ORIGINALS.glob("*.png"))},
         prompts=(OUT / "prompts.json").as_posix(), art_source="host_image", generationCalls=9))


if __name__ == "__main__":
    install()

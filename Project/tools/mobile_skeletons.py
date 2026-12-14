"""Preserve separate outfit assets and share identical native skeleton bytes in H5."""
import hashlib
import json
from pathlib import Path
from uuid import UUID


RESOURCES = Path(__file__).resolve().parents[1] / "assets/resources"


def deduplicate_outfit_skeletons(out: Path, resources=RESOURCES) -> dict[str, str]:
    outfits = json.loads((resources / "data/outfit-art.json").read_bytes())["outfits"]
    routes = {}
    by_digest = {}
    # Validate every native file against its authoring rig before pruning. Each
    # SkeletonData import, atlas and set of texture dependencies remains distinct.
    for skeleton in sorted({row["skeleton"] for row in outfits if row.get("skeleton")}):
        source = (resources / skeleton).with_suffix(".skel")
        meta = json.loads(source.with_suffix(".skel.meta").read_bytes())
        asset_id = str(UUID(meta["uuid"]))
        matches = list((out / "assets/resources/native" / asset_id[:2]).glob(asset_id + ".*.bin"))
        if len(matches) != 1:
            raise ValueError(f"Expected one native outfit skeleton for {skeleton}, found {len(matches)}")
        path = matches[0]
        data = path.read_bytes()
        if data != source.read_bytes():
            raise ValueError(f"Built outfit skeleton differs from its source: {skeleton}")
        name = path.relative_to(out).as_posix()
        digest = hashlib.sha256(data).digest()
        if digest in by_digest:
            routes[name] = by_digest[digest]
        else:
            by_digest[digest] = name
    for name in routes:
        (out / name).unlink()
    return routes

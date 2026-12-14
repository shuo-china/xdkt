"""Register the four painted sheets to the production cel footprints."""
import hashlib
import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
ART = PROJECT / "assets/resources/art"
LAYERS = {"liehuo-frames": 6, "kaitian-long-blade": 6, "kaitian-long-wave": 5, "zhuri": 6}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def cell(im, index):
    size = im.width // 3
    x, y = index % 3 * size, index // 3 * size
    return im.crop((x, y, x + size, y + size))


def light_bounds(im):
    rgba = np.asarray(im, dtype=float) / 255
    light = (rgba[:, :, :3] @ [.2126, .7152, .0722] * rgba[:, :, 3]) ** 1.15
    bounds = []
    for profile in (light.sum(0), light.sum(1)):
        cdf = np.cumsum(profile)
        bounds.append(np.interp([.01, .99], cdf / cdf[-1], np.arange(len(cdf))))
    return np.array(bounds)


def register(new, old):
    # Match the visible footprint, so a few faint outlying sparks do not shift the blade.
    new.putalpha(new.getchannel("A").point(lambda a: max(0, round((a - 6) * 255 / 249))))
    source, target = light_bounds(new), light_bounds(old)
    sx, sy = (target[:, 1] - target[:, 0]) / (source[:, 1] - source[:, 0])
    dx, dy = target[:, 0] - source[:, 0] * [sx, sy]
    return new.convert("RGBa").transform(old.size, Image.Transform.AFFINE,
        (1/sx, 0, -dx/sx, 0, 1/sy, -dy/sy), Image.Resampling.BICUBIC).convert("RGBA")


def main():
    receipts, layers = [], {}
    manifest = PROJECT / "resource-manifest.json"
    original = manifest.read_bytes()
    contents = original.decode("utf-8")
    for name, count in LAYERS.items():
        filename = name + ".png"
        before, painted = HERE / "before" / filename, HERE / (name + "-painted.png")
        old, new = Image.open(before).convert("RGBA"), Image.open(painted).convert("RGBA")
        master, live = HERE / filename, ART / filename
        previous = sha(master) if master.exists() else None
        assert sha(live) in (sha(before), previous), f"Concurrent artwork edit in {live}"
        atlas = Image.new("RGBA", old.size)
        assert old.width * 2 == old.height * 3 and new.width * 2 == new.height * 3
        size = old.width // 3
        for i in range(count):
            cel = register(cell(new, i), cell(old, i))
            if name == "zhuri" and i >= 2:
                # The dash crosses the caster at the 280 px foot pivot. Keep the ghost
                # translucent there, with the solid cutting edge ahead of the character.
                t = np.clip((np.arange(size) - 271) / 124, 0, 1)
                opacity = .25 + .75 * t * t * (3 - 2*t)
                cel.putalpha(Image.fromarray(np.uint8(np.asarray(cel.getchannel("A")) * opacity)))
            if name == "liehuo-frames":
                light = (np.asarray(cel)[:, :, :3] @ [.2126, .7152, .0722]) / 255
                opacity = .45 + .55 * np.sqrt(light)
                cel.putalpha(Image.fromarray(np.uint8(np.asarray(cel.getchannel("A")) * opacity)))
            assert cel.getbbox() and cel.getpixel((0, 0))[3] == 0
            atlas.paste(cel, (i % 3 * size, i // 3 * size))
        atlas.save(master, optimize=True)
        digest = sha(master)
        shutil.copyfile(master, live)
        relative = live.relative_to(PROJECT).as_posix()
        receipts.append(dict(master=master.relative_to(PROJECT).as_posix(), runtime=relative, sha256=digest))
        layers[name] = dict(frames=count, original=sha(before), generation=sha(painted))
        pattern = r'("path": "' + re.escape(relative) + r'",\s*"sha256": ")[^"]+(",\s*"source": ")[^"]+(",\s*"sourceSha256": ")[^"]+'
        contents, hits = re.subn(pattern, lambda m: m[1]+digest+m[2]+master.as_posix()+m[3]+digest, contents)
        assert hits == 1
    assert manifest.read_bytes() == original
    manifest.write_bytes(contents.encode("utf-8"))
    source = dict(art_source="host_image", route="built-in image_gen", styleReference="../gongsha-figure-one-20261123/figure-one.png",
                  layers=layers, receipts=receipts)
    (HERE/"source.json").write_text(json.dumps(source, indent=2)+"\n", encoding="utf-8")


if __name__ == "__main__":
    main()

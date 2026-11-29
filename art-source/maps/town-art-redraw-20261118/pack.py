"""Pack the generated cutouts onto the existing town sprite canvases and pivots."""
from pathlib import Path
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
OUTPUT = PROJECT.parent / "outputs" / HERE.name
RESOURCES = PROJECT / "assets/resources"
TEXTURES = HERE / "textures"
SHOPS = ["subject-smith-building", "tailor-building", "gemshop-building", "cottage-west",
         "subject-merchant-building", "cottage-east", "subject-bloodstone-building"]
PEOPLE = ["subject-vip-npc", "subject-recycle-npc", "subject-bloodstone-npc", "tailor-visitor",
          "gemshop-npc", "subject-smith-npc", "weapon-seller-npc"]
LANCZOS = Image.Resampling.LANCZOS


def cutouts(name, count):
    image = np.array(Image.open(OUTPUT / "originals" / (name + ".png")).convert("RGBA"))
    labels, _ = ndimage.label(image[:, :, 3] > 32)
    sizes = np.bincount(labels.ravel())
    objects = []
    for ident, region in enumerate(ndimage.find_objects(labels), 1):
        if sizes[ident] < 4000:
            continue
        ys, xs = region
        y, x = max(0, ys.start - 2), max(0, xs.start - 2)
        roi = np.s_[y:ys.stop + 2, x:xs.stop + 2]
        data = image[roi].copy()
        # Keep the generated antialias fringe adjacent to the visible ink.
        visible = ndimage.binary_dilation(labels[roi] == ident, iterations=2)
        data[~visible | (data[:, :, 3] < 7)] = 0
        objects.append((x, y, Image.fromarray(data)))
    assert len(objects) == count, (name, len(objects))
    objects.sort(key=lambda item: (int(item[1] > image.shape[0] * .42) if name == "shops" else 0, item[0]))
    return [image for _, _, image in objects]


def resized(image, size):
    return image.convert("RGBa").resize(size, LANCZOS).convert("RGBA")


def register(image, scale, canvas, center, floor, right=None):
    size = tuple(round(v * scale) for v in image.size)
    patch = resized(image, size)
    x = round(center - size[0] / 2) if right is None else right - size[0]
    y = floor - size[1]
    assert x >= 0 and y >= 0 and x+size[0] <= canvas[0] and floor <= canvas[1], (x,y,size,canvas)
    result = Image.new("RGBA", canvas)
    result.alpha_composite(patch, (x, y))
    return result


def blink(base, donor, face):
    donor = resized(donor, base.size)
    mask = Image.new("L", base.size)
    region = tuple(round(a * b) for a, b in zip(face, base.size * 2))
    ImageDraw.Draw(mask).rounded_rectangle(region, radius=4, fill=255)
    return Image.composite(donor, base, mask.filter(ImageFilter.GaussianBlur(2)))


def breathe(pose):
    # Two source pixels of upper-body movement. The lowest third stays fixed to the ground.
    result = pose.copy()
    result.paste((0, 0, 0, 0), (0, 0, 256, 246))
    result.alpha_composite(resized(pose.crop((0, 0, 256, 246)), (256, 243)), (0, 3))
    return result


def pack():
    scene = json.loads((HERE / "before-map.json").read_text("utf8"))["scene"]
    TEXTURES.mkdir(exist_ok=True)
    for key, image in zip(SHOPS, cutouts("shops", 6) + cutouts("shrine", 1)):
        info = scene["assets"][key]
        w, h = info["width"], info["height"]
        box = Image.open(RESOURCES / (info["texture"] + ".png")).getchannel("A").getbbox()
        scale = min((box[2]-box[0])/image.width, (box[3]-box[1])/image.height)
        register(image, scale, (w,h), w/2, box[3]).save(TEXTURES / (key+".png"))

    cast, eyes = cutouts("cast", 5), cutouts("blink", 5)
    smith, dealer = cutouts("smith", 4), cutouts("dealer", 2)
    work_eyes = cutouts("work-blink", 2)
    eye_boxes = [(.46,.38,.79,.49), (.46,.31,.82,.43), (.50,.29,.89,.42),
                 (.47,.29,.86,.42), (.44,.30,.82,.43), (.44,.21,.71,.30), (.33,.21,.63,.31)]
    for i, key in enumerate(PEOPLE):
        info = scene["assets"][key]
        original = Image.open(RESOURCES / (info["texture"]+".png")).convert("RGBA")
        left, top, right, floor = original.getchannel("A").getbbox()
        base = (cast + [smith[0],dealer[0]])[i]
        closed = blink(base, (eyes+work_eyes)[i], eye_boxes[i])
        scale = (floor - top) / base.height
        fixed_right = round((right+left+base.width*scale)/2) if i >= 5 else None
        if i == 5:
            fixed_right = max(fixed_right, 2 + round(max(p.width for p in smith) * scale))
        def frame(image):
            return register(image, scale, (256,384), (left+right)/2, floor, fixed_right)
        rest = frame(base)
        idle = breathe(rest)
        if i < 5:
            tiles = [rest, idle, frame(closed)]
        elif i == 5:
            tiles = [rest,frame(smith[1]),frame(smith[2]),frame(smith[3]),frame(closed)]
        else:
            tiles = [rest,idle,frame(dealer[1]),frame(closed)]
        atlas = Image.new("RGBA", (512, ((len(tiles)+1)//2)*384))
        for j, tile in enumerate(tiles):
            atlas.alpha_composite(tile, (256*(j%2),384*(j//2)))
        rest.save(TEXTURES / (key+".png"))
        atlas.save(TEXTURES / (key+"-frames.png"))
    print("Packed six shops, the crystal landmark and seven animated service NPCs.")


if __name__ == "__main__":
    pack()

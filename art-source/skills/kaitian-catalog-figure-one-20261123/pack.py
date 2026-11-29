"""Register the generated brushwork to the installed catalog's exact light mattes."""
import hashlib
import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
PREVIOUS = HERE.with_name("kaitian-catalog-liehuo-locked-20261123")
OUT = PROJECT.parent / "outputs" / HERE.name
DIRECTIONS = ["north", "northeast", "east", "southeast", "south"]
STYLE = HERE.with_name("gongsha-figure-one-20261123") / "figure-one.png"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def paint_cell(sheet, slot):
    w, h = sheet.size
    x, y = slot % 3, slot // 3
    box = (round(w*x/3), round(h*y/4), round(w*(x+1)/3), round(h*(y+1)/4))
    return np.asarray(sheet.crop(box), dtype=float)


def coordinates(target_weight, source_weight):
    """Map pixel centers by equal accumulated light; keep fine brushstrokes contiguous."""
    def cdf(mass):
        mass = mass + np.max(mass) * .0002 + 1e-8
        return (np.cumsum(mass)-mass/2) / np.sum(mass)
    return np.interp(cdf(target_weight), cdf(source_weight), np.arange(len(source_weight)))


def register(old, paint):
    target = old[..., 3].astype(float) / 255
    rgb, opacity = paint[..., :3], paint[..., 3] / 255
    peak = rgb.max(axis=2)
    # Dark transparent fringe can contain encoder matte color. Extend the adjacent
    # painted RGB there before sampling. Geometry always comes from the native atlas.
    pigment = (opacity > .12) & (peak > 48)
    assert np.count_nonzero(pigment) >= 7, "Missing generated cel"
    iy, ix = ndimage.distance_transform_edt(~pigment, return_distances=False, return_indices=True)
    extended = rgb[iy, ix]
    source_weight = opacity * (peak/255)**.7 * pigment
    y_coords = coordinates(target.sum(axis=1), source_weight.sum(axis=1))
    target_bands = ndimage.gaussian_filter1d(target, max(1, old.shape[0]*.035), axis=0)
    source_bands = ndimage.gaussian_filter1d(source_weight, max(1, paint.shape[0]*.035), axis=0)
    x_coords = np.stack([coordinates(row, source_bands[round(y)])
                         for row, y in zip(target_bands, y_coords)])
    y_grid = np.broadcast_to(y_coords[:, None], target.shape)
    sample = np.stack([ndimage.map_coordinates(c, [y_grid, x_coords], order=1, mode="nearest")
                       for c in extended.transpose(2, 0, 1)], axis=2)
    # The additive renderer stores chroma in RGB and peak light in alpha. Separate
    # the pigments' painted value from their alpha, so dark sapphire areas retain
    # their hue and only the top strokes reach white once lit by the original matte.
    def value(color):
        return .5*color[...,0]/255 + .28*color[...,1]/255 + .22*color[...,0]/np.maximum(1,color[...,2])
    values = value(rgb)[pigment]
    low, mid, high = np.percentile(values, [7, 63, 97])
    assert high > low+.001, "Generated cel has no distinct paint"
    tone = np.interp(value(sample), [low, max(low+.0001, min(mid, high-.0001)), high], [0, .5, 1])
    ramp = np.asarray([[28,69,255],[40,104,255],[72,155,255],[142,217,255],[252,254,255]])
    tints = np.stack([np.interp(tone, [0,.30,.56,.82,1], channel) for channel in ramp.T], axis=2)
    raw_chroma = sample*255 / np.maximum(1, sample.max(axis=2,keepdims=True))
    chroma = .84*tints + .16*raw_chroma
    result = old.copy()
    visible = target > 0
    result[visible,:3] = np.rint(chroma*255 / np.maximum(1,chroma.max(axis=2,keepdims=True)))[visible]
    assert np.array_equal(result[...,3],old[...,3])
    assert np.array_equal(result.max(axis=2),old.max(axis=2))
    return result


def thumbnail(rgba):
    im = Image.fromarray(rgba)
    im = im.crop(im.getchannel("A").getbbox())
    im.thumbnail((152, 108), Image.Resampling.LANCZOS)
    return im


def main():
    previous = json.loads((PREVIOUS/"source.json").read_text(encoding="utf-8"))
    sheets = [Image.open(HERE/(d+"-painted.png")).convert("RGBA") for d in DIRECTIONS]
    review = Image.new("RGB",(6*164,10*129),(24,32,48))
    draw = ImageDraw.Draw(review)
    receipts, metrics = [], {}
    manifest = PROJECT/"resource-manifest.json"
    original_manifest = manifest.read_bytes()
    text = original_manifest.decode("utf-8")
    for old_receipt in previous["receipts"]:
        old_file = PROJECT/old_receipt["master"]
        assert sha(old_file.read_bytes()) == old_receipt["sha256"]
        layer = old_file.stem
        old = np.asarray(Image.open(old_file).convert("RGBA"))
        new = old.copy()
        cells = set()
        for frame in previous["layers"][layer]:
            cell, bank, f = frame["cell"],frame["direction"],frame["frame"]
            if cell in cells:
                continue
            cells.add(cell)
            x,y = cell%7*320,cell//7*320
            region = np.s_[y:y+320,x:x+320]
            source = old[region]
            ys,xs = np.nonzero(source[...,3])
            bbox = np.s_[ys.min():ys.max()+1,xs.min():xs.max()+1]
            cut = source[bbox]
            slot = f if layer.endswith("blade") else 6+f
            styled = register(cut,paint_cell(sheets[bank],slot))
            new[region][bbox] = styled
            visible = cut[...,3] != 0
            painted = np.any(styled[...,:3] != cut[...,:3],axis=2) & visible
            assert painted.sum() > .85*visible.sum(), (layer,cell)
            metrics[f"{layer}/{cell}"] = {"alphaSha256":sha(source[...,3].tobytes()),
                "coveredPixels":int(visible.sum()),"repaintedPixels":int(painted.sum())}
            # Show the common ring, the raised blade, the sweep and three wave phases.
            choices = [0,1,4,6,7,9]
            if slot in choices:
                col=choices.index(slot)
                for ri,rgba in enumerate([cut,styled]):
                    im=thumbnail(rgba)
                    row=bank*2+ri
                    review.paste(im,(col*164+(164-im.width)//2,row*129+14+(108-im.height)//2),im)
                    draw.text((col*164+4,row*129+2),DIRECTIONS[bank]+" "+("old" if ri==0 else "paint"),fill="#b9c8db")
        assert np.array_equal(new[...,3],old[...,3])
        assert np.array_equal(new[old[...,3]==0],old[old[...,3]==0])
        assert np.array_equal(new[...,:3].max(axis=2),old[...,:3].max(axis=2))
        master=HERE/old_file.name
        Image.fromarray(new).save(master,optimize=True)
        runtime=PROJECT/old_receipt["runtime"]
        old_hash=sha(runtime.read_bytes())
        digest=sha(master.read_bytes())
        assert old_hash in (old_receipt["sha256"],digest), "Runtime art changed during registration"
        pattern=(r'("path": "'+re.escape(old_receipt["runtime"])+r'",\s*"sha256": ")'+old_hash+
                 r'(",\s*"source": ")[^"]+(",\s*"sourceSha256": ")[^"]+')
        text,n=re.subn(pattern,lambda m:m[1]+digest+m[2]+master.as_posix()+m[3]+digest,text)
        assert n==1
        receipts.append(dict(master=master.relative_to(PROJECT).as_posix(),runtime=old_receipt["runtime"],sha256=digest))
    assert len(metrics)==51
    assert manifest.read_bytes()==original_manifest
    for r in receipts:
        shutil.copyfile(PROJECT/r["master"],PROJECT/r["runtime"])
    manifest.write_bytes(text.encode("utf-8"))
    registration=dict(previous=(PREVIOUS/"source.json").relative_to(PROJECT).as_posix(),
        style=STYLE.relative_to(PROJECT).as_posix(),styleSha256=sha(STYLE.read_bytes()),
        images={d:sha((HERE/(d+"-painted.png")).read_bytes()) for d in DIRECTIONS},
        layers=previous["layers"],variant=previous["variant"],foot=previous["foot"],frameMs=previous["frameMs"],receipts=receipts)
    (HERE/"source.json").write_text(json.dumps(registration,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    (OUT/"frame-checks.json").write_text(json.dumps(metrics,indent=2))
    review.save(OUT/"art-before-after.jpg",quality=95)
    print("Registered",len(metrics),"unique cels; exact original alpha and peak light on both complete atlases.")


if __name__ == "__main__":
    main()

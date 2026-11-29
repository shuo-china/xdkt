"""Render the installed scene for full-map inspection and navigation preview."""
import shutil
from PIL import Image, ImageDraw, ImageOps
from art import HERE, OUT, READ, RES, SHOPS, sha, write


def render():
    scene = READ(RES / "data/maps/mengzhong.json")["scene"]
    floor = Image.new("RGBA", (6144,6144))
    for chunk in scene["floorChunks"]:
        floor.paste(Image.open(RES / (chunk["texture"] + ".png")), (chunk["x"],chunk["y"]))
    guides = Image.new("RGBA",floor.size)
    draw = ImageDraw.Draw(guides)
    axes = READ(OUT / "building-axes.json")
    for prop in sorted(scene["props"],key=lambda p:(p["layer"] != "rear",p["depth"])):
        key = prop["assetId"]
        asset = scene["assets"][key]
        im = Image.open(RES / (asset["texture"] + ".png")).convert("RGBA")
        if "animation" in asset:
            an = asset["animation"]
            fr = an["frames"][0]
            sheet = Image.open(RES / (an["texture"] + ".png"))
            im = sheet.crop((fr["x"], fr["y"], fr["x"]+an["frameWidth"], fr["y"]+an["frameHeight"]))
            scale = an["pixelScale"]
            w,h = round(im.width*scale),round(im.height*scale)
            x = prop["x"]+an["offset"][0]-an["anchor"][0]*scale
            if prop.get("flipX"):
                x = prop["x"]-an["offset"][0]-(im.width-an["anchor"][0])*scale
            y = prop["y"]-an["offset"][1]-an["anchor"][1]*scale
        else:
            w,h = (round(prop.get(size,asset[size]*prop["scale"])) for size in ("width","height"))
            x,y = prop["x"]-w*prop["pivot"][0],prop["y"]-h*prop["pivot"][1]
        if key in SHOPS:
            ax,ay = axes[key]["frontAnchorPx"]
            cx = x+(im.width-ax if prop.get("flipX") else ax)*w/im.width
            cy = y+ay*h/im.height
            dx = w*.43
            dy = dx*565/924
            draw.line([(cx-dx,cy-dy+4),(cx,cy+4),(cx+dx,cy-dy+4)],fill=(255,238,147,235),width=4)
        im = im.convert("RGBa").resize((w,h), Image.Resampling.LANCZOS).convert("RGBA")
        if prop.get("flipX"):
            im = ImageOps.mirror(im)
        floor.alpha_composite(im,(round(x),round(y)))
    floor.resize((1536,1536),Image.Resampling.LANCZOS).save(OUT / "scene-preview-image.png")
    floor.crop((180,1160,5964,5000)).resize((1928,1280),Image.Resampling.LANCZOS).convert("RGB").save(OUT / "map-overview.jpg",quality=94)
    floor.alpha_composite(guides)
    sheet = Image.new("RGB",(1080,660))
    for i,key in enumerate(SHOPS):
        p = next(p for p in scene["props"] if p["assetId"]==key)
        cx,cy = p["x"],p["y"]-p["height"]*.50
        half_h = max(155,p["height"]*.57,p["width"]*.53*330/360)
        half_w = half_h*360/330
        box = tuple(round(v) for v in (cx-half_w,cy-half_h,cx+half_w,cy+half_h))
        crop = floor.crop(box).resize((360,330),Image.Resampling.LANCZOS)
        sheet.paste(crop,(i%3*360,i//3*330))
    sheet.save(OUT / "axes-contact.jpg",quality=94)
    before = OUT.parent / "town-road-ground-dressing-20261115"
    bundle = READ(before / "map-bundle.json")
    bundle["name"] = "Mengzhong town environment and architectural alignment"
    bundle["layers"][0]["sha256"] = sha(OUT / "scene-preview-image.png")
    bundle["provenance"].update(route="built-in image_gen",tool="art.py, ground.py, preview.py",version=HERE.name,
                                inputs=[dict(path="originals/"+name,sha256=digest) for name,digest
                                        in READ(HERE/"registration.json")["originals"].items()])
    shutil.copyfile(before/"native-material-mask.png",OUT/"native-material-mask.png")
    write(OUT/"map-bundle.json",bundle)


if __name__ == "__main__":
    render()

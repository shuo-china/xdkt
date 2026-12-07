"""Render registered map data for a before/after at the same framing."""

from PIL import Image

from integrate import HERE, OUT, RES, REVISION, TEXTURES, read


def art_path(name):
    if name.startswith(f"maps/{REVISION}/"):
        return TEXTURES / (name.rsplit("/", 1)[-1] + ".png")
    return RES / (name + ".png")


def render(map_data):
    stage = map_data["scene"]
    center = stage["sourceWidth"] / 2
    offset_x = center - 627*3.12
    offset_y = center - 616*3.12
    scale = 2/3.12
    view = Image.new("RGBA", (2508, 2508))
    for cell in stage["floorChunks"]:
        x,y,w,h=(cell[k] for k in ("x","y","width","height"))
        l,t,r,b=map(round,((x-offset_x)*scale,(y-offset_y)*scale,
                           (x+w-offset_x)*scale,(y+h-offset_y)*scale))
        if r <= 0 or b <= 0 or l >= 2508 or t >= 2508:
            continue
        with Image.open(art_path(cell["texture"])) as art:
            view.paste(art.resize((r-l,b-t),Image.Resampling.LANCZOS),(l,t))
    objects=sorted((p for p in stage["props"] if p["role"]!="npc"),
                   key=lambda p:(p["layer"]!="rear",p["depth"]))
    for p in objects:
        x,y,w,h=(p[k] for k in ("x","y","width","height"))
        px,py=p["pivot"]
        at=(round((x-w*px-offset_x)*scale),round((y-h*py-offset_y)*scale))
        with Image.open(art_path(stage["assets"][p["assetId"]]["texture"])) as art:
            view.alpha_composite(art.resize((round(w*scale),round(h*scale)),Image.Resampling.LANCZOS),at)
    return view.convert("RGB")


if __name__ == "__main__":
    old=render(read(HERE/"baseline-map.json"))
    new=render(read(HERE/"installed-map.json"))
    new.resize((1568,1568),Image.Resampling.LANCZOS).save(OUT/"material-overview.png")
    contact=Image.new("RGB",(1180,720),(235,231,216))
    for i,plane in enumerate((old,new)):
        wide=plane.resize((590,590),Image.Resampling.LANCZOS)
        contact.paste(wide,(590*i,0))
        near=plane.crop((390,1320,900,1570)).resize((590,132),Image.Resampling.LANCZOS)
        contact.paste(near,(590*i,588))
    contact.save(OUT/"material-replay-comparison.jpg",quality=95,subsampling=0)

"""Render the authored atlas, then export the native collision mask to the map preview."""
import sys
from PIL import Image, ImageOps
import numpy as np
from town import HERE, OUT, REV, RES, TEXTURES, PPU, WORLD, EXTENT, load, save, sha


def material(path):
    if path.startswith("maps/"+REV+"/"):
        return TEXTURES/(path.rsplit("/",1)[1]+".png")
    return RES/(path+".png")


def render(data,scale):
    scene=data["scene"]
    size=round(EXTENT*scale)
    view=Image.new("RGBA",(size,size),tuple(scene["background"])+(255,))
    for tile in scene["floorChunks"]:
        x,y=tile["x"],tile["y"]
        l,t,r,b=[round(n*scale) for n in (x,y,x+tile["width"],y+tile["height"])]
        with Image.open(material(tile["texture"])) as im:
            view.paste(im.resize((r-l,b-t),Image.Resampling.LANCZOS),(l,t))
    cache={}
    def sprite(path):
        if path not in cache:
            with Image.open(material(path)) as im:
                cache[path]=im.convert("RGBA")
        return cache[path]
    for p in sorted(scene["props"],key=lambda p:(p["layer"]!="rear",p["depth"])):
        a=scene["assets"][p["assetId"]]
        if a.get("animation"):
            anim=a["animation"]; f=anim["frames"][0]
            w,h=anim["frameWidth"],anim["frameHeight"]
            im=sprite(anim["texture"]).crop((f["x"],f["y"],f["x"]+w,f["y"]+h))
            ax,ay=anim["anchor"]; dx,dy=anim["offset"]
            if p.get("flipX"):
                ax,dx=w-ax,-dx
            z=anim["pixelScale"]
            l,t=p["x"]+dx-ax*z,p["y"]-dy-ay*z
            w,h=w*z,h*z
        else:
            im=sprite(a["texture"])
            w,h=p.get("width",a["width"]*p["scale"]),p.get("height",a["height"]*p["scale"])
            l,t=p["x"]-p["pivot"][0]*w,p["y"]-p["pivot"][1]*h
        if p.get("flipX"):
            im=ImageOps.mirror(im)
        x,y=round(l*scale),round(t*scale)
        dims=(max(1,round((l+w)*scale)-x),max(1,round((t+h)*scale)-y))
        view.alpha_composite(im.resize(dims,Image.Resampling.LANCZOS),(x,y))
    return view.convert("RGB")


def overview(data):
    scale=.40
    view=render(data,scale)
    # Leave a strip of countryside past all towers and the south and north gate roofs.
    l,t,r,b=[round((EXTENT/2+p*PPU)*scale) for p in (-38.5,-39.5,38.5,37.5)]
    view.crop((l,t,r,b)).resize((1600,1600),Image.Resampling.LANCZOS).save(OUT/"town-overview.jpg",quality=95)
    view.resize((2000,2000),Image.Resampling.LANCZOS).save(OUT/"scene-preview-image.png")


def bundle(data):
    nav=load(OUT/"navigation.json")
    grid=np.array([[int(c) for c in row] for row in data["collisionGrid"]["passable"]],dtype=np.uint8)
    Image.fromarray(grid).save(OUT/"native-material-mask.png")
    project=2000/WORLD
    def screen(p):
        return dict(x=1000+p["x"]*project,y=1000-p["y"]*project)
    save(OUT/"map-bundle.json",dict(schema="generate2dmap.map_bundle.v2",id="mengzhong",name="盟重土城",
        world=dict(width=2000,height=2000,unit="px"),
        layers=[dict(name="Town",kind="image",image="scene-preview-image.png",sha256=sha(OUT/"scene-preview-image.png"))],
        collision=dict(actorRadius=nav["radius"]*project,ySquash=1),nav=dict(cell=4),
        material_map=dict(image="native-material-mask.png",materials={"blocked":{"class":"solid","index":0},
                      "walkable":{"class":"decor","index":1}}),
        spawns=[dict(id="start",**screen(data["heroSpawn"]))],
        interactions=[dict(id=r["name"],reach=12,**screen(r["approach"])) for r in nav["routes"]],
        provenance=dict(art_source="host_image",route="built-in image_gen and existing registered assets",
            tool="preview.py",version=REV,params=dict(nativeGrid=True),
            inputs=[dict(path="scene-preview-image.png",sha256=sha(OUT/"scene-preview-image.png"))])))


if __name__=="__main__":
    data=load(HERE/"installed-map.json")
    (bundle if "bundle" in sys.argv[1:] else overview)(data)

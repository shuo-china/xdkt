import shutil

import numpy as np
from PIL import Image

import install as town

data=town.read(town.MAP)
old=town.module("prior_court",town.PRIOR/"install.py")
im=old.town_tools().render(data)
out=town.OUT
im.crop((180,1310,5964,5010)).resize((1536,983),Image.Resampling.LANCZOS).convert("RGB").save(out/"town-overview.jpg",quality=94)
im.crop((1540,1950,4650,4170)).resize((1190,850),Image.Resampling.LANCZOS).convert("RGB").save(out/"square-quarter.jpg",quality=94)
im.resize((1536,1536),Image.Resampling.LANCZOS).save(out/"scene-preview-image.png")
prior=out.parent/"town-taller-walls-life-20261119"
bundle=town.read(prior/"map-bundle.json")
bundle["name"]="Mengzhong dragon square"
bundle["layers"][0]["sha256"]=town.sha(out/"scene-preview-image.png")
walk=np.array([[int(c) for c in row] for row in data["collisionGrid"]["passable"]],np.uint8)
previous=Image.open(prior/"native-material-mask.png")
mask=Image.fromarray(walk).resize(previous.size,Image.Resampling.NEAREST)
mask.save(out/"native-material-mask.png")
nav=town.read(out/"navigation.json")
bundle["interactions"]=[dict(id=r["name"],x=(3072+r["approach"]["x"]*64)/4,
                              y=(3072-r["approach"]["y"]*64)/4,reach=12) for r in nav["routes"]]
bundle["provenance"].update(version=town.REV,route="built-in image_gen and existing town art",
    tool="preview.py",scope="Square court, wider roads, peripheral shops and existing service identities",
    inputs=[dict(path=p,sha256=town.sha(town.HERE/p)) for p in ("dragon-court.png","avenue-stone.png","grassed-median.png")])
for row in bundle["provenance"]["inputs"]:
    shutil.copyfile(town.HERE/row["path"],out/row["path"])
town.save(out/"map-bundle.json",bundle)

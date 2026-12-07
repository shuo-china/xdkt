"""Replay the registered game layers and use the current walking grid for the portable route check."""
import importlib.util
from workshop import HERE,BASE,OUT,TEX,RES,REV,SCALE,read
from PIL import Image
import sys
prior=HERE.parent/"mengzhong-front-square-20261204"
sys.path.insert(0,str(prior))
spec=importlib.util.spec_from_file_location("prior_renderer",prior/"preview.py")
render=importlib.util.module_from_spec(spec);spec.loader.exec_module(render)
render.REV,render.OUT,render.TEXTURES=REV,OUT,TEX
data=read(HERE/"installed-map.json")
view=render.render(data,1/SCALE)
view.crop((909,920,909+1254,920+1254)).save(OUT/"town-overview.png")
view.resize((2000,2000),Image.Resampling.LANCZOS).save(OUT/"scene-preview-image.png")
render.bundle(data)

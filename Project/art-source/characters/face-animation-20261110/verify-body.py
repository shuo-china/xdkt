from pathlib import Path
import json,sys
from PIL import Image,ImageChops
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;P=A.parent/'legends-default-male-20261110';old=P/'before/assets/resources/spine/outfits/cloth-male-r2-20261028';sys.path.insert(0,'E:/game/Demo/tools');from export_character_parts import read_atlas
entries=read_atlas((old/'human.atlas').read_text());original=Image.open(old/'human.png').convert('RGBA');new=Image.open(A/'candidate/human.png').convert('RGBA');ignore={c['region'] for c in json.loads((A.parent/'head-only-20261110/candidate-registration.json').read_text())['changes']};checked=[]
for name,e in entries.items():
 if name in ignore or name=='archer24':continue
 x,y=e['xy'];w,h=e['size'];w,h=(h,w) if e.get('rotate') in ('true',True) else (w,h);box=(x,y,x+w,y+h)
 assert all(not c.getbbox() for c in ImageChops.difference(original.crop(box),new.crop(box)).split()),name
 checked.append(name)
(A/'body-pixel-validation.json').write_text(json.dumps({'passed':True,'originalBodyRegionsByteExact':checked,'originalSource':str(old)},indent=2));print('PASS original non-head atlas regions pixel-exact:',len(checked))

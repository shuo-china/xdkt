from pathlib import Path
import json,sys,shutil
from PIL import Image
R=Path(__file__).resolve().parent;G=R.parents[1]
sys.path.insert(0,str(G/'传奇图鉴/tools'))
from extract import contact
import UnityPy
for mid in ['1007','1022','1113']:
 p=Path(json.loads((R/'reference/lgl-idle-index.json').read_text())[mid]);dst=R/'reference'/mid;dst.mkdir(exist_ok=True)
 frames=sorted([x for x in p.parent.glob(f'{mid}_*.png') if 'sactx' not in x.name],key=lambda p:(p.name.split('_')[1],int(p.name.split('_')[2])))
 for f in frames:shutil.copy2(f,dst/f.name)
 contact([(Image.open(f).convert('RGBA'),f.stem.split('_')[1]+' '+f.stem.split('_')[2]) for f in frames],R/f'reference/{mid}-actions.jpg',f'LGL {mid} real source poses',8,(190,180))
 if mid=='1007':
  bundle=G/f'Lets-Go-Legends-Original/raw/unpacked/base/assets/aa/Android/local_monster_assets_assets_02_content_local_monster_{mid}.bundle'
  env=UnityPy.load(str(bundle));meta=[]
  for o in env.objects:
   if o.type.name=='Sprite':
    d=o.read_typetree();meta.append({'name':d['m_Name'],'rect':d['m_Rect'],'pivot':d['m_Pivot'],'rd':{k:v for k,v in d['m_RD'].items() if k in ['textureRect','textureRectOffset','settingsRaw']}})
  (R/'reference/M-native-sprite-metadata.json').write_text(json.dumps(meta,indent=2),'utf-8')
  print('M sprite metadata',len(meta))
records=json.loads((G/'Lets-Go-Legends-Original/resources/configs/Data_Unit_Base_9604c892cbf4.json').read_text())['records']
(R/'reference/M-unit-record.json').write_text(json.dumps(next(x for x in records if x['Index']==1007),indent=2),'utf-8')
shutil.copy2(G/'outputs/woma-leader-letsgo-20261105/reference/topheroes-style.png',R/'reference/topheroes-style.png')

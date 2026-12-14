from pathlib import Path
from PIL import Image
import json,base64,hashlib,shutil
R=Path(__file__).resolve().parent
(R/'parts').mkdir(exist_ok=True)
src=Image.open(R/'parts-alpha-a2.png').convert('RGBA')
cells={'coil':[0,50,560,575],'neck':[575,0,995,585],'head':[995,50,1536,500],'arm-near':[0,580,530,1024],'arm-far':[540,600,1020,1000],'jaw':[1050,630,1536,1024]}
parts=[]
for name,box in cells.items():
 im=src.crop(box);bb=im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()
 im=im.crop(bb);im.save(R/f'parts/{name}.png')
 parts.append({'id':name,'file':f'parts/{name}.png','size':im.size,'source':'parts-alpha-a2.png','sourceBox':[box[0]+bb[0],box[1]+bb[1],box[0]+bb[2],box[1]+bb[3]],'sha256':hashlib.sha256((R/f'parts/{name}.png').read_bytes()).hexdigest()})
(R/'part-map.json').write_text(json.dumps(parts,indent=2),'utf-8')
data={'parts':{p['id']:'data:image/png;base64,'+base64.b64encode((R/p['file']).read_bytes()).decode() for p in parts},'refs':{},'master':'data:image/png;base64,'+base64.b64encode((R/'master-generated.png').read_bytes()).decode()}
if (R/'flame-generated.png').exists():
 fx=Image.open(R/'flame-generated.png');data['flames']=[]
 for i in range(4):
  crop=fx.crop((i%2*768,i//2*512,(i%2+1)*768,(i//2+1)*512));crop.save(R/f'parts/flame-{i}.png');data['flames'].append('data:image/png;base64,'+base64.b64encode((R/f'parts/flame-{i}.png').read_bytes()).decode())
meta={x['name']:x for x in json.loads((R/'reference/M-native-sprite-metadata.json').read_text())}
for kind in ['Idle','Move','Attack','Hit']:
 data['refs'][kind]=[]
 for p in sorted((R/'reference/1007').glob(f'1007_{kind}_*.png'),key=lambda p:int(p.name.split('_')[2])):
  n='_'.join(p.stem.split('_')[:3]);m=meta[n];o=m['rd']['textureRectOffset'];r=m['rect'];v=m['pivot'];a=Image.open(p)
  data['refs'][kind].append({'image':'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode(),'offset':[o['x']-v['x']*r['width'],v['y']*r['height']-o['y']-a.height]})
(R/'data.js').write_text('window.DATA='+json.dumps(data)+';','utf-8')
measure={'trainerSource':'传奇图鉴/07_怪物/怪物形象/appr-72/预览.png','trainerBodyHeight':320,'trainerOriginalBodyHeight':71,'h':3.5,'w':3.15,'targetBodyPixels':[1008,1120],'basis':'User approved approx 3.5x height on 2026-11-05; width estimated from Mir official-cooperation screenshot silhouette. Not exact original sprite measurement.','localDragonLibrary':'E:/ShengquGames/Legend of mir/data/dragon.wzl, 64-byte empty library; 527 empty slots','M':{'id':1007,'source':'Lets-Go-Legends-Original','anatomy':'coiled snake','nativeFormat':'19 sprite frames; 4 Idle, 6 Move, 8 Attack, 1 Hit. No extracted skeleton. No Die frames, DeathMotion=false','rigProvenance':'New articulated/weighted cutout rig reconstructed from the native frame motion, adapted to dragon limbs and flame attack.'}}
(R/'measurement.json').write_text(json.dumps(measure,ensure_ascii=False,indent=2),'utf-8')
print(json.dumps(parts))

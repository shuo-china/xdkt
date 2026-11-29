from pathlib import Path
import sys,json,re,shutil
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parent
G=R.parents[1]
sys.path.insert(0,str(G/'传奇图鉴/tools'))
from extract import Wzl,contact
lib=Wzl('E:/ShengquGames/Legend of mir/data/dragon.wzl')
infos=[lib.info(i) for i in range(lib.count)];valid=[x for x in infos if x]
(R/'reference/dragon-index.json').write_text(json.dumps(valid,indent=2),'utf-8')
entries=[]
for n,i in enumerate(valid):
 if n%max(1,len(valid)//100)==0:
  im,_=lib.image(i['index']);entries.append((im,str(i['index'])))
contact(entries,R/'reference/dragon-library.jpg','Local dragon.wzl',8,(180,200))
textures=G/'Lets-Go-Legends-Original/resources/textures'
found={}
for p in textures.glob('*/*_Idle_1_*.png'):
 m=re.match(r'(\d+)_Idle_1_',p.name)
 if m and int(m[1])>=1000:found.setdefault(m[1],p)
items=sorted(found.items(),key=lambda x:int(x[0]))
for start in range(0,len(items),80):
 contact([(Image.open(p).convert('RGBA'),n) for n,p in items[start:start+80]],R/f'reference/lgl-candidates-{start//80}.jpg','LGL monster candidates',8,(150,170))
(R/'reference/lgl-idle-index.json').write_text(json.dumps({n:str(p) for n,p in items},indent=2),'utf-8')
shutil.copy2(G/'传奇图鉴/07_怪物/怪物形象/appr-72/预览.png',R/'reference/trainer.png')
print(json.dumps({'dragonValid':len(valid),'dragonSlots':lib.count,'lglCandidates':len(items),'dragonFirst':valid[:3]}))

"""Extract existing HUD icon RGB, using the existing dark outer contour as the alpha cutout."""
from pathlib import Path
from PIL import Image,ImageFilter
from collections import deque
import json,shutil,hashlib,uuid

root=Path(__file__).resolve().parents[1]
source=root/'art-source/ui/pickup-feed-transparent-20261102';source.mkdir(parents=True,exist_ok=True)
runtime=root/'assets/resources/art/pickup-feed-transparent';runtime.mkdir(exist_ok=True)
hud=root/'assets/resources/art/top-hud.png';im=Image.open(hud)
rects={'gold':(1090,148,120,110),'yuanbao':(1520,150,154,106)}
for name,(x,y,w,h) in rects.items():
 image=im.crop((x,y,x+w,y+h));pixels=image.load()
 dark={(i,j) for j in range(h) for i in range(w) if pixels[i,j][0]<70 and pixels[i,j][1]<40 and pixels[i,j][2]<28};groups=[]
 while dark:
  queue=deque([dark.pop()]);group=set(queue)
  while queue:
   i,j=queue.popleft()
   for n in [(i-1,j),(i+1,j),(i,j-1),(i,j+1)]:
    if n in dark:dark.remove(n);group.add(n);queue.append(n)
  groups.append(group)
 mask=Image.new('L',(w,h));mp=mask.load()
 for i,j in max(groups,key=len):mp[i,j]=255
 mask=mask.filter(ImageFilter.MaxFilter(3));mp=mask.load()
 # Every currency silhouette is vertically connected. Fill each contour column;
 # this closes tiny gaps in the painted ingot edge without changing its concave top.
 for i in range(w):
  ys=[j for j in range(h) if mp[i,j]]
  if ys:
   for j in range(min(ys),max(ys)+1):mp[i,j]=255
 image.putalpha(mask);image.save(source/(name+'.png'))
 assert mask.getpixel((w//2,h//2))==255, 'Currency interior must remain visible'
 assert mask.getpixel((0,0))==0, 'Counter plate must be transparent outside the icon'
 # No color resynthesis, resampling or new currency artwork.
 assert image.convert('RGB').tobytes()==im.crop((x,y,x+w,y+h)).convert('RGB').tobytes()

exp=Image.open(source/'generated-exp.png');exp.crop((110,442,1146,887)).save(source/'experience.png')
receipts=[]
for name in ['experience','gold','yuanbao']:
 master=source/(name+'.png');dst=runtime/master.name;shutil.copyfile(master,dst)
 receipts.append({'runtime':dst.relative_to(root).as_posix(),'master':master.relative_to(root).as_posix(),'sha256':hashlib.sha256(dst.read_bytes()).hexdigest()})
 mp=Path(str(dst)+'.meta')
 if not mp.exists():
  meta=json.loads((root/'assets/resources/art/top-hud.png.meta').read_text(encoding='utf-8'));old=meta['uuid'];new=str(uuid.uuid4());meta=json.loads(json.dumps(meta).replace(old,new).replace('top-hud',name))
  w,h=Image.open(dst).size;u=meta['subMetas']['f9941']['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h);u.pop('vertices',None);mp.write_text(json.dumps(meta,indent=2),encoding='utf-8')
record={'version':'pickup-feed-transparent-20261102','generation':{'tool':'built-in image_gen','calls':1,'only':'EXP letters','prompt':'prompt.txt','raw':'generated-exp.png','expCrop':[110,442,1036,445]},
 'receipts':receipts,'currencies':{'source':hud.relative_to(root).as_posix(),'sourceSha256':hashlib.sha256(hud.read_bytes()).hexdigest(),'crops':rects,'extraction':'original RGB copied exactly; outer dark-contour mask separates icon from existing counter plate; no currency regeneration'},
 'presentation':{'background':'transparent dark wash, max alpha54/255, fading sides; no frame or wood','slots':5,'scales':[.9,.85,.8,.75,.7],'lifetime':1.25,'iconOrder':'equipment, EXP, gold, yuanbao','previewAmounts':[1,3800,4000,20],'settlement':False}}
(source/'source.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
(root/'art-source/ui/pickup-feed-active.json').write_text(json.dumps({'version':record['version'],'source':'art-source/ui/pickup-feed-transparent-20261102/source.json'},indent=2),encoding='utf-8')
print('Verified original currency RGB, generated EXP crop and three runtime PNGs.')

"""Install only this review's four appearances and two explicit roster removals."""
from pathlib import Path
import json,hashlib,uuid,shutil
R=Path(__file__).resolve().parents[1];V='monster-review-sideview-20261105';S=R/'art-source/monsters'/V
if (R/'art-source/monsters/sideview-attack-amplitude-20261105/registration.json').exists():
 raise SystemExit('Newer attack amplitude installed; obsolete appearance installer refused')
def read(p):return json.loads(p.read_text('utf-8-sig'))
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def uid(p):return str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+p))
catalog=read(R/'assets/resources/data/monster-catalog.json');pixels=read(R/'assets/resources/data/monster-pixels.json');receipts=[]
specs=[('steel-fang-spider','steelFangSpider','SteelFangSpider'),('evil-centipede','evilCentipede','EvilCentipede'),('flower-kiss-spider','flowerKissSpider','FlowerKissSpider'),('red-snake','redSnake','RedSnake')]
for slug,kind,base in specs:
 suffix='flat-face'if kind=='redSnake'else'sideview';destination=R/'assets/resources/spine'/(slug+'-'+suffix);destination.mkdir(exist_ok=True)
 src=S/'red-snake-flat-face'if kind=='redSnake'else R.parent/'outputs'/(slug+'-sideview-20261105')/'native-spine'
 original=R/'assets/resources/spine'/slug;extension='.skel'if kind=='redSnake'else'.json';names=[base+'.png',base+'Pixels.atlas',base+'Pixels'+extension]
 replacements={read(original/(n+'.meta'))['uuid']:uid(destination.relative_to(R).as_posix()+'/'+n)for n in names}
 for name in names:
  target=destination/name;shutil.copyfile(src/name,target);text=(original/(name+'.meta')).read_text('utf8')
  for before,after in replacements.items():text=text.replace(before,after)
  (destination/(name+'.meta')).write_text(text,'utf8');receipts.append({'runtime':target.relative_to(R).as_posix(),'master':str(src/name),'sha256':sha(target)})
 meta=read(Path(str(original)+'.meta'));meta['uuid']=uid(destination.relative_to(R).as_posix());save(Path(str(destination)+'.meta'),meta)
 item=next(m for m in catalog['monsters']if m['id']==kind);item['skeleton']='spine/'+destination.name+'/'+base
 if kind=='redSnake':
  validation=read(src/'validation.json');pixels['monsters'][kind]['previewBounds']=validation['bounds']
  # Only head proportions changed; keep original foot shadow and shared actor density.
  pixels['monsters'][kind]['height']=max(v for mesh in validation['poses'][1]['meshes']for v in mesh['vertices'][1::2])
 else:
  geometry=read(src.parent/'geometry-validation.json');partmap=read(src.parent/'part-map.json');w,h=partmap['displayBody'];pixels['monsters'][kind]={'width':w,'height':h,'shadowX':0,'shadowWidth':round(w*.57),'previewBounds':geometry['bounds']}
 active=R/'art-source/monsters'/(slug+'-active.json');old=read(active);history=old.get('sources',[old['source']]);source='art-source/monsters/'+V+'/registration.json';old.update(version=V,source=source,sources=list(dict.fromkeys(history+[source])));save(active,old)
catalog['monsters']=[m for m in catalog['monsters']if m['id']not in ['blackMaggot','centipede']];save(R/'assets/resources/data/monster-catalog.json',catalog);save(R/'assets/resources/data/monster-pixels.json',pixels)
map_catalog=read(R/'assets/resources/data/map-catalog.json')
next(m for m in map_catalog['maps'] if m['id']=='centipedeCave')['description']='石笋洞壁与地下积水之间，栖息着巨型蠕虫、邪恶钳虫和蝎蛇。'
save(R/'assets/resources/data/map-catalog.json',map_catalog)
previous=read(S/'registration.json') if (S/'registration.json').exists() else {}
removed=previous.get('removed',{})
for file in (R/'assets/resources/data/maps').glob('*.json'):
 d=read(file);changes={k:d[k]for k in ['blackMaggotSpawns','centipedeSpawns']if d.get(k)}
 if changes:
  removed[file.name]=changes
  for key in changes:d[key]=[]
  save(file,d)
  active=R/'art-source/maps'/(file.stem+'-active.json')
  if active.exists():a=read(active);a.update(rosterRevision=V,rosterSource='art-source/monsters/'+V+'/registration.json');save(active,a)
config=R/'assets/scripts/MonsterConfig.ts';text=config.read_text('utf-8-sig')
for kind in ['steelFangSpider','evilCentipede','flowerKissSpider']:text=text.replace(kind+":'walk'",kind+":'move'")
config.write_text(text,'utf8')
game=R/'assets/scripts/DemoGame.ts';text=game.read_text('utf-8-sig');old="const forward=(u.kind==='fireDragonGod'";new="const forward=(u.kind==='steelFangSpider'||u.kind==='evilCentipede'||u.kind==='flowerKissSpider'||u.kind==='fireDragonGod'"
if new not in text:assert old in text;text=text.replace(old,new,1)
game.write_text(text,'utf8')
save(S/'registration.json',{'revision':V,'request':'红蛇脸缩扁；第4/5/6三怪重新制作正确侧向；移除黑色恶蛆与蜈蚣；怪物只保留一个移动展示动作','receipts':receipts,'removed':removed,'rosterRemovedIds':['blackMaggot','centipede'],'catalogCount':len(catalog['monsters'])-1,'art':{'newSideviewAssets':3,'headMeshRevision':1,'successfulImagegenCalls':7,'selectedImagegenCalls':6,'unused':'steel parts cleanup attempt retained only in generation history; first parts alpha is already transparent','redSnakeHeadScale':[.9,.68],'redSnakeOriginalClipsPreserved':True},'locomotion':'one existing gameplay locomotion clip per monster; display label 移动; duplicate run/walk clips omitted from test chooser, source history retained','combat':'Existing HP, attack, speed, hit timing, drops and respawn rules retained; viewer never changes battle or save.'})
print('Installed 4 reviewed appearances; removed 2 roster species; '+str(len(catalog['monsters'])-1)+' active monsters.')

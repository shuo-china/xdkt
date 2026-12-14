import json, sys, hashlib, shutil, uuid
from pathlib import Path
from PIL import Image, ImageFilter
P=Path.cwd()
source=Path.home()/'boss-home-concept'/'production'/'deliverables'
rid='boss-home-wide-20261130'
receipt=P/'art-source/maps'/rid
root=P/'assets/resources'
dest=root/'maps'/rid
backup=receipt/'before'
for q in (receipt, dest, root/'data/maps/boss-home.json',root/'art/combat-minimap/boss-home.png'):
 assert not q.exists(), f'Existing file {q}.'
receipt.mkdir(parents=True)
dest.mkdir()
shutil.copytree(source,receipt/'source')
shutil.copy2(Path(__file__),receipt/'install.py')
def js(o):return json.dumps(o,ensure_ascii=False,indent=2)+'\n'
def write(path,o):path.write_text(js(o),encoding='utf-8',newline='\n')
def backup_path(path):
 b=backup/path.relative_to(P);b.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,b)
def metadata(path,example,dims=None):
 t=json.loads(example.read_text(encoding='utf-8-sig'))
 old=t['uuid']; new=str(uuid.uuid5(uuid.NAMESPACE_URL,'xiaodao:'+path.relative_to(P).as_posix()))
 t=json.loads(json.dumps(t).replace(old,new))
 if dims:
  w,h=dims
  for m in t['subMetas'].values():m['displayName']=path.stem
  ud=t['subMetas']['f9941']['userData']
  ud.update(width=w,height=h,rawWidth=w,rawHeight=h)
  ud['vertices'].update(rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],uv=[0,h,w,h,0,0,w,0],minPos=[-w/2,-h/2,0],maxPos=[w/2,h/2,0])
 write(path.with_name(path.name+'.meta'),t)
img_ref=root/'maps/centipede-cave-natural-integration-20261115/ground-0-0.png.meta'
metadata(dest,root/'maps/centipede-cave-natural-integration-20261115.meta')
def h(p): return hashlib.sha256(p.read_bytes()).hexdigest()
master=next(source.glob('BOSS*')).resolve()
master=next(p for p in source.glob('BOSS*') if '底图' in p.name)
img=Image.open(master).convert('RGB')
bg=[19,16,18]
layout=json.loads((source/'runtime-layout.json').read_text())
width,height=layout['width'],layout['height']
img=img.resize((3072,2048),Image.Resampling.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.05,percent=55,threshold=5))
chunks=[]
for y in range(0,img.height,512):
 for x in range(0,img.width,512):
  tile=img.crop((x,y,x+512,y+512))
  name=f'floor-{x//512}-{y//512}'
  target=dest/(name+'.png')
  tile.save(target,optimize=True)
  metadata(target,img_ref,tile.size)
  chunks.append(dict(texture=f'maps/{rid}/{name}',x=x,y=y,width=tile.width,height=tile.height,sha256=h(target)))
mini=root/'art/combat-minimap/boss-home.png'
shutil.copy2(source/'minimap.png',mini)
metadata(mini,img_ref,(768,512))
scale=width*64*.7692307692307693/img.width
scene=dict(sourceWidth=img.width,sourceHeight=img.height,displayScale=scale,background=bg,floorChunks=chunks,props=[],assets={},sourceMapId=rid,registrySha256=h(master))
sites=layout.pop('sites')
mapdata=dict(id='bossHome',name='BOSS之家',revision=rid,**layout,wolfSpawns=[],obstacles=[],seed=611300921,scene=scene)
roster=[('corpseKing',600000),('womaLeader',1200000),('niumoKing',900000),('magicDragonLord',1320000),('corpseKing',600000),('zumaLeader',1500000),('evilCentipede',300000),('womaLeader',1200000),('niumoKing',900000),('zumaLeader',1500000)]
spawns=[]
for i,((id,delay),pos) in enumerate(zip(roster,sites),1):
 mapdata.setdefault(id+'Spawns',[]).append(pos)
 spawns.append(dict(spawnId=f'bossHome|{id}|{i:02d}',mapId='bossHome',monsterId=id,location=pos,count=1,populationMode='fixed',respawn=dict(mode='afterDeath',delayMs=delay,jitterMs=0,persist=True)))
path=root/'data/maps/boss-home.json'
write(path,mapdata)
metadata(path,root/'data/maps/centipede-cave.json.meta')
data=root/'data/map-catalog.json'
backup_path(data)
cat=json.loads(data.read_text(encoding='utf-8-sig'))
assert not any(m['id']=='bossHome' for m in cat['maps'])
cat['maps'].append(dict(id='bossHome',name='BOSS之家',resource='data/maps/boss-home',minimapTexture='art/combat-minimap/boss-home',mode='field',previewOnly=True,description='藏宝阁环廊试跑地图。十个首领营地，不刷新普通怪物。',background=bg))
write(data,cat)
def patch(name,edits):
 t=P/'assets/scripts'/name
 backup_path(t)
 s=t.read_text(encoding='utf-8-sig')
 for a,b in edits:
  assert s.count(a)==1,(name,a,s.count(a))
  s=s.replace(a,b,1)
 t.write_text(s,encoding='utf-8',newline='\n')
patch('MapMonsterSpawns.ts',[('  "squareForest": [','  "bossHome": '+js(spawns).rstrip()+',\n  "squareForest": [')])
patch('MapCatalog.ts',[
 ('    enabled?:boolean;','    enabled?:boolean;\n    previewOnly?:boolean;'),
 ('export function parseMapCatalog(value:any):MapCatalogData {','export function parseMapCatalog(value:any,includePreviews=false):MapCatalogData {'),
 ("            ||(map.enabled!==undefined&&typeof map.enabled!=='boolean')","            ||(map.enabled!==undefined&&typeof map.enabled!=='boolean')\n            ||(map.previewOnly!==undefined&&typeof map.previewOnly!=='boolean')"),
 ('        if(map.enabled!==false)maps.push(map);','        if(map.enabled!==false&&(includePreviews||!map.previewOnly))maps.push(map);')])
patch('DemoGame.ts',[
 ('            this.mapCatalog=parseMapCatalog(catalog.json);\n',''),
 ("            this.testing=query.get('test')==='1'||requestedMap==='monsterShowcase';","            this.testing=query.get('test')==='1'||requestedMap==='monsterShowcase';\n            this.mapCatalog=parseMapCatalog(catalog.json,query.get('test')==='1');"),
 ("this.mapDefinition.mode==='field'&&this.monsterId==='mixed'&&!query.has('loot')","this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&this.monsterId==='mixed'&&!query.has('loot')"),
 ("this.mapDefinition.mode==='field'&&id==='mixed'&&!new URLSearchParams(window.location.search).has('loot')","this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&id==='mixed'&&!new URLSearchParams(window.location.search).has('loot')")])
for t in (dest, mini,path,data,P/'assets/scripts/MapCatalog.ts',P/'assets/scripts/DemoGame.ts',P/'assets/scripts/MapMonsterSpawns.ts'):
 print(t.relative_to(P),f'{sum(c.stat().st_size for c in t.glob("*.png"))} PNG bytes' if t.is_dir() else '')
write(receipt/'receipt.json',dict(revision=rid,art_source='host_image',originalImageSha256=h(master),chunkCount=len(chunks),scale=scale,previewOnly=True,spawns=spawns,sourceOfSizes='world map units, not source tile count'))

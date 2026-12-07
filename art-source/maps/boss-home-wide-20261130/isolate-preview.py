import json, shutil, uuid
from pathlib import Path
p=Path.cwd()
art=p/'art-source/maps/boss-home-wide-20261130'
root=p/'assets/resources/data'
catalog=root/'map-catalog.json'
mono=p/'assets/scripts/MapMonsterSpawns.ts'
def meta(path,t):
 m=json.loads(t.read_text(encoding='utf-8-sig'))
 m['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,'xiaodao:'+path.relative_to(p).as_posix()))
 path.with_name(path.name+'.meta').write_text(json.dumps(m,indent=2)+'\n',encoding='utf-8')
c=json.loads(catalog.read_text(encoding='utf-8'))
oldcat=art/'before'/catalog.relative_to(p)
entry=[m for m in c['maps'] if m['id']=='bossHome']
assert len(entry)==1
assert dict(c,maps=[m for m in c['maps'] if m['id']!='bossHome'])==json.loads(oldcat.read_text(encoding='utf-8-sig'))
preview=root/'preview-map-catalog.json'
assert not preview.exists()
preview.write_text(json.dumps({'maps':entry},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
meta(preview,root/'maps/boss-home.json.meta')
shutil.copyfile(oldcat,catalog)
oldmono=art/'before'/mono.relative_to(p)
s=mono.read_text(encoding='utf-8-sig')
start=s.index('  "bossHome": [');end=s.index('  "squareForest": [',start)
assert s[:start]+s[end:]==oldmono.read_text(encoding='utf-8-sig')
shutil.copyfile(oldmono,mono)
demo=p/'assets/scripts/DemoGame.ts'
s=demo.read_text(encoding='utf-8')
old="            this.mapCatalog=parseMapCatalog(catalog.json,query.get('test')==='1');"
new="""            const previewCatalog=query.get('test')==='1'?await this.load('data/preview-map-catalog',JsonAsset):null;
            this.mapCatalog=previewCatalog?parseMapCatalog({...catalog.json,maps:[...catalog.json.maps,...previewCatalog.json.maps]},true):
                parseMapCatalog(catalog.json);"""
assert s.count(old)==1
demo.write_text(s.replace(old,new),encoding='utf-8',newline='\n')
r=art/'receipt.json'
rj=json.loads(r.read_text(encoding='utf-8'))
rj['previewRoster']=rj.pop('spawns')
for row in rj['previewRoster']:
 for key in ['spawnId','count','populationMode','respawn','mapId']: row.pop(key)
rj['economy']='none; use only isolated test session. Native preview respawn, not production cooldown.'
r.write_text(json.dumps(rj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

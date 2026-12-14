from pathlib import Path
from PIL import Image
import json, hashlib, shutil, uuid, sys
R=Path(__file__).resolve().parents[1]; V='magic-dragon-fire-map-20261105'; A=R/'art-source/monsters'/V; P=R/'reports'/V
S=R.parent/'outputs/magic-dragon-lord-lgl-20261105'; D=R/'assets/resources/spine/magic-dragon-lord'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def edit(rel,old,new):
 p=R/rel;s=p.read_bytes().decode('utf-8');assert old in s,rel+': missing anchor'
 if not (P/'before'/rel).exists():copy(p,P/'before'/rel)
 p.write_bytes(s.replace(old,new).encode('utf-8'))
def meta(dst,template,atlas=None):
 v=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()));v=json.loads(json.dumps(v).replace(v['uuid'],ident).replace('Centipede','MagicDragonLord'))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'prepare is first-run only'
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(name+'-before-assets.json'),inventory(root))
 for rel in ['assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/resources/data/map-catalog.json','assets/resources/data/maps/scorching-canyon.json','art-source/maps/scorching-canyon-active.json']:
  copy(R/rel,P/'before'/rel)
 records={}
 for p in S.rglob('*'):
  rel=p.relative_to(S)
  if not p.is_file() or rel.parts[0] in ['frames','qa','animations','spritesheets'] or p.suffix in ['.zip','.gif']:continue
  copy(p,A/'approved-source'/rel);records[rel.as_posix()]=sha(p)
 write(A/'source-sha256.json',records)
 copy(R.parent/'prompts/怪物生成公共规则.txt',A/'rules.txt')
 print('Frozen Project/Demo asset hashes and approved source')
def build():
 m=read(A/'sampled-meshes.json');parts=read(A/'approved-source/part-map.json');regions={};x=y=4;row=0
 for p in sorted(parts,key=lambda p:-p['size'][1]):
  w,h=p['size']
  if x+w+4>4096:x=4;y+=row+8;row=0
  regions[p['id']]=[x,y,w,h];x+=w+8;row=max(row,h)
 height=2**(y+row+4-1).bit_length();assert height<=4096
 atlas=Image.new('RGBA',(4096,height));lines=['MagicDragonLord.png',f'size: 4096,{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
 for p in parts:
  x,y,w,h=regions[p['id']];im=Image.open(A/'approved-source'/p['file']).convert('RGBA');atlas.paste(im,(x,y))
  lines += [p['id'],'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
 masters=A/'masters';masters.mkdir(exist_ok=True);atlas.save(masters/'MagicDragonLord.png');(masters/'MagicDragonLordPixels.atlas').write_text('\n'.join(lines)+'\n')
 bones=[]
 for b in m['bones']:
  p=m['setupJoints'][b['id']];base=m['setupJoints'][b['parent']] if b['parent'] else [0,0]
  bones.append({'name':b['id'],**({'parent':b['parent']} if b['parent'] else {}),'x':p[0]-base[0],'y':p[1]-base[1]})
 skin={n:{n:{'type':'mesh','path':n,'uvs':m['meshes'][n]['uvs'],'triangles':m['meshes'][n]['triangles'],'vertices':m['setup'][n],'width':m['meshes'][n]['size'][0],'height':m['meshes'][n]['size'][1]}} for n in m['order']}
 animations={};mapping={'move':'walk','hit':'hurt'}
 for name,a in m['actions'].items():
  deform={n:{n:[{'time':f['time'],'vertices':[round(v-s,5) for v,s in zip(f['meshes'][n],m['setup'][n])]} for f in a['frames']]} for n in m['order']}
  tracks={}
  for b in bones[1:]:
   tracks[b['name']]={'translate':[{'time':f['time'],'x':round(f['joints'][b['name']][0]-f['joints'][b['parent']][0]-b['x'],5),'y':round(f['joints'][b['name']][1]-f['joints'][b['parent']][1]-b['y'],5)} for f in a['frames']]}
  animations[mapping.get(name,name)]={'deform':{'default':deform},'bones':tracks}
 doc={'skeleton':{'spine':'3.8.99','width':948,'height':754,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n} for n in m['order']],'skins':[{'name':'default','attachments':skin}],'animations':animations}
 (masters/'MagicDragonLordPixels.json').write_text(json.dumps(doc,separators=(',',':')),encoding='utf-8');write(A/'atlas-regions.json',regions)
 print('Built native RGBA atlas',atlas.size,'with six Spine deform clips and 25 joint markers')
def install():
 assert not (A/'registration.json').exists(),'One-time installer: use verify after install'
 D.mkdir(parents=True,exist_ok=True);template=R/'assets/resources/spine/centipede';meta(D,Path(str(template)+'.meta'));receipts=[]
 for name in ['MagicDragonLord.png','MagicDragonLordPixels.atlas','MagicDragonLordPixels.json']:
  p=D/name;copy(A/'masters'/name,p);meta(p,template/(name.replace('MagicDragonLord','Centipede')+'.meta'),D/'MagicDragonLordPixels.atlas' if p.suffix=='.json' else None)
  receipts.append({'runtime':p.relative_to(R).as_posix(),'master':(A/'masters'/name).relative_to(R).as_posix(),'sha256':sha(p)})
 cat=read(R/'assets/resources/data/monster-catalog.json');assert not any(x['id']=='magicDragonLord' for x in cat['monsters'])
 cat['monsters'].append({'id':'magicDragonLord','name':'魔龙教主','skeleton':'spine/magic-dragon-lord/MagicDragonLord','spawnKey':'magicDragonLordSpawns'});write(R/'assets/resources/data/monster-catalog.json',cat)
 pixels=read(R/'assets/resources/data/monster-pixels.json');m=read(A/'sampled-meshes.json');allv=[v for a in m['actions'].values() for f in a['frames'] for vs in f['meshes'].values() for v in [vs]];xs=[x for vs in allv for x in vs[::2]];ys=[y for vs in allv for y in vs[1::2]]
 pixels['monsters']['magicDragonLord']={'height':754,'width':948,'shadowX':0,'shadowWidth':380,'previewBounds':[min(xs),min(ys),max(xs),max(ys)]};write(R/'assets/resources/data/monster-pixels.json',pixels)
 mapfile=R/'assets/resources/data/maps/scorching-canyon.json';mapdata=read(mapfile);spawn={'x':-118.25,'y':6.25};mapdata['magicDragonLordSpawns']=[spawn];write(mapfile,mapdata)
 cat=read(R/'assets/resources/data/map-catalog.json');entry=next(x for x in cat['maps'] if x['id']=='scorchingCanyon');entry['mode']='field';entry['description']='熔岩尖岩环绕暗红峡谷，魔龙教主盘踞其中。';write(R/'assets/resources/data/map-catalog.json',cat)
 edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Existing creature integration baseline; no new boss balance or special-skill rules. */\nexport const MAGIC_DRAGON_LORD = { unitId:610218, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,\n    skill:{id:610218,range:110,delayTime:400,reloadTime:800,bullets:[61021801]},\n    bullet:{id:61021801,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;\nexport const MONSTERS={magicDragonLord:MAGIC_DRAGON_LORD,")
 edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={magicDragonLord:'walk',")
 edit('assets/scripts/Battle.ts','export interface MapConfig { zumaLeaderSpawns?', 'export interface MapConfig { magicDragonLordSpawns?: Point[]; zumaLeaderSpawns?')
 edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'magicDragonLord' | ")
 edit('assets/scripts/Battle.ts',"for(const kind of ['zumaLeader'","for(const kind of ['magicDragonLord','zumaLeader'")
 for old,new in [
  ("const generated=u.kind===","const generated=u.kind==='magicDragonLord'||u.kind==="),
  ("root,u.kind==='zumaLeader'?'祖玛教主'","root,u.kind==='magicDragonLord'?'魔龙教主':u.kind==='zumaLeader'?'祖玛教主'"),
  ("if(u.kind==='zumaLeader'||","if(u.kind==='magicDragonLord'||u.kind==='zumaLeader'||"),
  ("if((u.kind==='zumaLeader'||","if((u.kind==='magicDragonLord'||u.kind==='zumaLeader'||"),
  ("if((target.kind==='zumaLeader'||","if((target.kind==='magicDragonLord'||target.kind==='zumaLeader'||"),
  ("tv.hitAge=target.kind==='zumaLeader'?.22:","tv.hitAge=target.kind==='magicDragonLord'?.35:target.kind==='zumaLeader'?.22:"),
  ("(u.kind==='zumaLeader'?500:","(u.kind==='magicDragonLord'?754:u.kind==='zumaLeader'?500:"),
  ("(u.kind==='zumaLeader'?240:","(u.kind==='magicDragonLord'?350:u.kind==='zumaLeader'?240:"),
  ("(u.kind==='hero'||u.kind==='scarecrow'","(u.kind==='magicDragonLord'||u.kind==='hero'||u.kind==='scarecrow'")]:edit('assets/scripts/DemoGame.ts',old,new)
 # Source impact pose is at .59*.8=.472s; uniform playback maps it to the existing 400ms damage event.
 edit('assets/scripts/DemoGame.ts',"if(u.kind==='chicken'&&name==='attack')", "if(u.kind==='magicDragonLord'&&name==='attack')entry.timeScale=1.18;\n\n        if(u.kind==='chicken'&&name==='attack')")
 edit('assets/scripts/DemoGame.ts','(1.8-v.deathAge)/.7',"((u.kind==='magicDragonLord'?2.8:1.8)-v.deathAge)/.7")
 edit('tools/monster-actions-preview.cjs','const monsters=[...specs,',"const monsters=[...specs,{id:'magicDragonLord',label:'魔龙教主',dir:'magic-dragon-lord',base:'MagicDragonLord'},")
 edit('tools/verify-resources.py','owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nmagic_active=R/'art-source/monsters/magic-dragon-lord-active.json'\nif magic_active.exists():\n for item in read(R/read(magic_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])")
 reg={'revision':V,'approvedSource':str(S),'receipts':receipts,'rgbaParts':9,'jointNodes':25,'conversion':'Spine 3.8 unweighted deform meshes sampled from the approved renderer at 30 fps; original 25 joint hierarchy retained as animated markers, not native M bones.','body':[948,754],'trainerBase':320,'map':'scorchingCanyon','spawns':[spawn],'combat':'Existing integration values HP150/attack8/speed1.55/400ms contact/5s respawn; special clip retained without inventing a special-skill trigger.','attackPlayback':1.18,'death':'1.4s animation, hold through2.1s, fade to2.8s','generationCalls':0}
 write(A/'registration.json',reg);write(R/'art-source/monsters/magic-dragon-lord-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 active=read(R/'art-source/maps/scorching-canyon-active.json');active.update(mode='field',rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(R/'art-source/maps/scorching-canyon-active.json',active)
 print('Installed one Magic Dragon Lord into Fire Dragon Canyon',spawn)
if __name__=='__main__':globals()[sys.argv[1]]()

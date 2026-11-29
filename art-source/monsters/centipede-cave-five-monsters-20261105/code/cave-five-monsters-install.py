"""Install frozen authored creatures and the user-approved five-species cave roster."""
from pathlib import Path
import copy,hashlib,json,re,shutil,uuid
R=Path(__file__).resolve().parents[1];D=R.parent/'Demo';V='centipede-cave-five-monsters-20261105'
A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def edit(rel,fn):
    p=R/rel;before=P/'before'/rel
    assert p.read_bytes()==before.read_bytes(),'Refusing to overwrite concurrent changes: '+rel
    p.write_bytes(fn(p.read_bytes().decode('utf-8')).encode('utf-8'))
def meta(dst,template,atlas=None):
    v=read(template);old=v['uuid'];ident=str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))
    v=json.loads(json.dumps(v).replace(old,ident))
    if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
    write(Path(str(dst)+'.meta'),v)
    return ident
assert not (A/'registration.json').exists(),'Installation is one-time; use verify for subsequent checks'
receipts=[]
specs=[('blackMaggot','黑色恶蛆','black-maggot','BlackMaggot'),('centipede','蜈蚣','centipede','Centipede'),('scorpionSnake','蝎蛇','scorpion-snake','ScorpionSnake')]
for ident,label,slug,base in specs:
    dest=R/'assets/resources/spine'/slug;dest.mkdir(parents=True,exist_ok=True)
    meta(dest,R/'assets/resources/spine/giant-worm.meta')
    if slug=='black-maggot':sources=[(R.parent/'outputs/black-maggot-20261103/native-spine'/f'{base}.{ext}',base+('Pixels' if ext!='png' else '')+'.'+ext) for ext in ['atlas','png','json']]
    elif slug=='centipede':sources=[(A/slug/f'{base}{suffix}',base+suffix) for suffix in ['Pixels.atlas','.png','Pixels.json']]
    else:sources=[(D/'assets/resources/spine'/slug/f'{base}{suffix}',base+suffix) for suffix in ['Pixels.atlas','.png','Pixels.skel']]
    for src,name in sources:
        dst=dest/name;assert not dst.exists();shutil.copyfile(src,dst)
        frozen=A/'masters'/slug/name;frozen.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,frozen)
        template=R/'assets/resources/spine/giant-worm'/('GiantWorm.png' if dst.suffix=='.png' else 'GiantWormPixels'+dst.suffix)
        if dst.suffix=='.skel':template=D/'assets/resources/spine'/slug/name
        meta(dst,Path(str(template)+'.meta'),dest/(base+'Pixels.atlas') if dst.suffix in ['.json','.skel'] else None)
        receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':frozen.relative_to(R).as_posix(),'source':src.as_posix(),'sha256':sha(src)})
catalog=read(R/'assets/resources/data/monster-catalog.json')
for ident,label,slug,base in specs:catalog['monsters'].append({'id':ident,'name':label,'skeleton':f'spine/{slug}/{base}','spawnKey':ident+'Spawns'})
write(R/'assets/resources/data/monster-catalog.json',catalog)
pixels=read(R/'assets/resources/data/monster-pixels.json')
b=read(R.parent/'outputs/black-maggot-20261103/native-spine/validation.json')
pixels['monsters']['blackMaggot']={'height':b['body'][1],'width':b['body'][0],'shadowX':0,'shadowWidth':150,'previewBounds':b['previewBounds']}
pixels['monsters']['centipede']={'height':487,'width':255,'shadowX':0,'shadowWidth':200,'previewBounds':[-150,-35,160,510]}
pixels['monsters']['scorpionSnake']=read(D/'assets/resources/data/monster-pixels.json')['monsters']['scorpionSnake']
write(R/'assets/resources/data/monster-pixels.json',pixels)
def config(s):
    new=''
    for const,uid in [('BLACK_MAGGOT',610074),('CENTIPEDE',610073),('SCORPION_SNAKE',610130)]:
        new+=f'/** Existing creature combat baseline; authored contact at 400 ms. */\nexport const {const} = {{ unitId:{uid}, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,\n    skill:{{id:{uid},range:110,delayTime:400,reloadTime:800,bullets:[{uid}01]}},\n    bullet:{{id:{uid}01,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0}} }} as const;\n'
    s=s.replace('export const MONSTERS={',new+'export const MONSTERS={blackMaggot:BLACK_MAGGOT,centipede:CENTIPEDE,scorpionSnake:SCORPION_SNAKE,')
    return s.replace("export const MONSTER_MOVE={","export const MONSTER_MOVE={blackMaggot:'walk',centipede:'walk',scorpionSnake:'run',")
edit('assets/scripts/MonsterConfig.ts',config)
def battle(s):
    s=s.replace('export interface MapConfig {','export interface MapConfig { blackMaggotSpawns?: Point[]; centipedeSpawns?: Point[];')
    s=s.replace('export type UnitKind = ',"export type UnitKind = 'blackMaggot' | 'centipede' | ")
    return s.replace("for(const kind of ['chicken'","for(const kind of ['blackMaggot','centipede','scorpionSnake','chicken'")
edit('assets/scripts/Battle.ts',battle)
def game(s):
    s=s.replace("const generated=u.kind===","const generated=u.kind==='blackMaggot'||u.kind==='centipede'||u.kind===")
    s=s.replace("root,u.kind==='sheep'?'羊'","root,u.kind==='blackMaggot'?'黑色恶蛆':u.kind==='centipede'?'蜈蚣':u.kind==='sheep'?'羊'")
    s=s.replace("if(u.kind==='chicken'||u.kind==='deer'||u.kind==='redSnake'","if(u.kind==='blackMaggot'||u.kind==='centipede'||u.kind==='chicken'||u.kind==='deer'||u.kind==='redSnake'")
    s=s.replace("if((u.kind==='redSnake'||","if((u.kind==='blackMaggot'||u.kind==='centipede'||u.kind==='redSnake'||")
    s=s.replace("if((target.kind==='chicken'||","if((target.kind==='blackMaggot'||target.kind==='centipede'||target.kind==='chicken'||")
    s=s.replace("(target.kind==='steelFangSpider'||","(target.kind==='blackMaggot'||target.kind==='centipede'||target.kind==='steelFangSpider'||")
    s=s.replace("(u.kind==='sheep'?100:","(u.kind==='blackMaggot'?100:u.kind==='centipede'?250:u.kind==='scorpionSnake'?200:u.kind==='sheep'?100:")
    s=s.replace("(u.kind==='giantWorm'?65:","(u.kind==='blackMaggot'?45:u.kind==='centipede'?120:u.kind==='scorpionSnake'?95:u.kind==='giantWorm'?65:")
    return s
edit('assets/scripts/DemoGame.ts',game)
mp=R/'assets/resources/data/maps/centipede-cave.json';m=read(mp);before=copy.deepcopy(m)
placements={'giantWormSpawns':before['giantWormSpawns'][:1],'evilCentipedeSpawns':before['evilCentipedeSpawns'],'blackMaggotSpawns':before['giantWormSpawns'][1:],'centipedeSpawns':before['steelFangSpiderSpawns'],'scorpionSnakeSpawns':before['flowerKissSpiderSpawns']}
assert all(len(v)==1 for v in placements.values())
for k in m:
    if k.endswith('Spawns'):m[k]=[]
m.update(placements);write(mp,m)
maps=read(R/'assets/resources/data/map-catalog.json')
for x in maps['maps']:
    if x['id']=='centipedeCave':x['description']='石笋洞壁与地下积水之间，栖息着黑色恶蛆、巨型蠕虫、蜈蚣、邪恶钳虫和蝎蛇。'
write(R/'assets/resources/data/map-catalog.json',maps)
edit('tools/monster-actions-preview.cjs',lambda s:s.replace("const monsters=[...specs,","const monsters=[...specs,{id:'blackMaggot',label:'黑色恶蛆',dir:'black-maggot',base:'BlackMaggot'},{id:'centipede',label:'蜈蚣',dir:'centipede',base:'Centipede'},{id:'scorpionSnake',label:'蝎蛇',dir:'scorpion-snake',base:'ScorpionSnake'},"))
edit('tools/verify-resources.py',lambda s:s.replace("sheep_registration=", "cave_roster_registration=R/'art-source/monsters/cave-five-active.json'\nif cave_roster_registration.exists():\n registration=read(R/read(cave_roster_registration)['source'])\n owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})\n\nsheep_registration=",1))
registration={'revision':V,'userApprovedRoster':'Five named creatures, one each, at existing cave points','placements':placements,'receipts':receipts,'existingPreserved':['giantWorm','evilCentipede'],'newImageGenerations':0,'combat':'Existing cave baseline: HP150/attack8/speed1.55/400ms contact, independent unit/skill/bullet IDs. Existing loot and respawn rules.','sourceNote':'Black maggot and centipede are prior standalone outputs, not installed Demo runtime creatures; scorpion snake copied from current Demo upright-body-v4.'}
write(A/'registration.json',registration)
write(R/'art-source/monsters/cave-five-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
active=R/'art-source/maps/centipede-cave-active.json';v=read(active);v.update(rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(active,v)
print('Installed three creature assets; cave now has five species, one each; existing geometry and positions preserved.')

from pathlib import Path
import json,shutil
R=Path(__file__).resolve().parents[1]; D=R/'assets/resources/data'; B=R/'reports/equipment-drop-tables-20261116/before'
assert not B.exists(),'Refuse repeated installation'
paths=[D/'economy-config.json',R/'assets/scripts/EconomyStore.ts',R/'assets/scripts/Battle.ts',R/'tools/economy-test.cjs',R/'tools/test.cjs']
for p in paths:
 t=B/p.relative_to(R);t.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,t)
cat=json.loads((D/'backpack-catalog.json').read_text('utf-8-sig'))['items'];lookup={x['name']:x['id'] for x in cat};assert len(lookup)==63
names={
 '新手':'木剑 青铜剑 铁剑 青铜斧 布衣 轻型盔甲 铁手镯 大手镯 古铜戒指 金项链 传统项链',
 '中级':'八荒 凌风 斩马刀 修罗 赤血魔剑 命运之刃 金手镯 死神手套 黑色水晶戒指 金戒指 骷髅戒指 珊瑚戒指 蓝色翡翠项链 魔鬼项链',
 '沃玛':'幽灵手套 龙之戒指 幽灵项链 凝霜 炼狱 井中月 阎罗手套',
 '祖玛':'骑士手镯 力量戒指 绿色项链 裁决之杖 战神盔甲 圣战手镯 圣战戒指 圣战项链 天魔神甲',
 '雷霆':'雷霆战甲 雷霆护腕 雷霆战戒 雷霆项链 屠龙',
 '强化雷霆':'强化雷霆护腕 强化雷霆战戒 强化雷霆项链',
 '战神':'战神手镯 战神戒指 战神项链 开天 凤天魔甲',
 '王者':'王者之刃 王者战甲 王者护腕 王者战戒',
 '天龙':'天龙圣剑 天龙圣衣 天龙护腕 天龙战戒 天龙项链'}
groups={k:[lookup[n] for n in v.split()] for k,v in names.items()};flat=[i for g in groups.values() for i in g];assert len(flat)==63 and len(set(flat))==63 and set(flat)==set(lookup.values())
def table(chance,**weights):return {'chanceBps':chance*100,'weights':weights}
normal={
 'squareForest':table(20,新手=95,中级=5),
 'lostDesert':table(16,新手=55,中级=40,沃玛=5),
 'centipedeCave':table(13,新手=10,中级=65,沃玛=25),
 'womaForestTemple':table(10,中级=20,沃玛=65,祖玛=15),
 'womaTemple':table(8,沃玛=20,祖玛=70,雷霆=10),
 'demonDragonWasteland':table(6,祖玛=45,雷霆=40,强化雷霆=14,战神=1)}
bosses={
 'lostDesert':{'corpseKing':table(30,中级=60,沃玛=35,祖玛=5)},
 'centipedeCave':{'evilCentipede':table(35,中级=30,沃玛=55,祖玛=15)},
 'womaForestTemple':{'womaLeader':table(40,沃玛=25,祖玛=60,雷霆=15)},
 'womaTemple':{'huangquanLeader':table(45,祖玛=45,雷霆=40,强化雷霆=14,战神=1)},
 'demonDragonWasteland':{'magicDragonLord':table(50,雷霆=20,强化雷霆=35,战神=35,王者=9,天龙=1)},
 'scorchingCanyon':{'niumoKing':table(55,强化雷霆=20,战神=45,王者=30,天龙=5)}}
p=D/'economy-config.json';d=json.loads(p.read_text('utf-8-sig'));assert 'equipmentDropTables' not in d
d['equipmentDropTables']={'revision':'equipment-drop-tables-20261116','groups':groups,'normal':normal,'bosses':bosses,'rule':'one probabilistic roll; group weights conditional on a successful equipment drop; choose uniformly among currently eligible items'}
p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Installed 9 explicitly named groups; 6 normal and 6 boss drop tables; preserved existing catalog tiers and boss currency/respawn configuration.')

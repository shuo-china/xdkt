const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}
}).outputText, file);

const {Battle} = require('../assets/scripts/Battle.ts');
const {MAP_MONSTER_SPAWNS, applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const {EconomyStore} = require('../assets/scripts/EconomyStore.ts');
const {experienceRequired, cumulativeExperience, crystalWarriorBaseStats, crystalAttackIntervalMs} = require('../assets/scripts/WarriorProgression.ts');
const {enhancementTerms} = require('../assets/scripts/EquipmentEnhancementRules.ts');
const cfg = require('../assets/resources/data/economy-config.json');
const bag = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const original = require('../assets/resources/data/original.json');
const regions = require('../assets/resources/data/mengzhong-world-map.json').regions.filter(region => region.enabled && region.visible !== false && region.targetScene);
const store = new EconomyStore(cfg, bag, stones, {getItem:()=>null, setItem:()=>{}});
const table = (columns, rows) => [columns, columns.map(()=>'---'), ...rows].map(row=>'| '+row.join(' | ')+' |').join('\n');
const range = (min,max) => min===max ? `${min}` : `${min}–${max}`;
const percentage = bps => `${bps/100}%`;
const output = [];
const add = (...blocks) => output.push(...blocks);

add('# Project 战斗与经济复核 · 2026-11-18',
    '范围：七张有经济结算的野外地图、实际出生点、可学习技能、装备买卖/强化、会员、血石及可见地图入口。表格取自当前 Battle 实例、经济报价和运行目录，而不是旧策划表。所有钱包均在内存中创建，不读写玩家存档。',
    '## 已实施的调平',
    '采用“每 100 点怪物生命可得经验”作为同类普通怪的粗略对照。这个指标不是每小时经验：它不包含走位、攻防、技能、抢怪和刷新等待。优先修正后期普通怪收益明显偏低的情况，不把首领与小怪强行拉平。');
const previousXP = {steelFangSpiderNew:35,blackJawSpider:40,womaGuard:55,zumaStatue:80,zumaGuardian:95};
add(table(['普通怪','生命','原经验 → 现经验','每 100 生命经验：原 → 现'], Object.entries(previousXP).map(([id,previous])=>{
    const monster=MONSTER_TEMPLATES[id], xp=monster.reward.experience;
    return [monster.name,monster.hp,`${previous} → ${xp}`,`${(previous*100/monster.hp).toFixed(1)} → ${(xp*100/monster.hp).toFixed(1)}`];
})));
const fire = regions.find(region=>region.id==='fire-dragon');
const fireSpawns = MAP_MONSTER_SPAWNS[fire.targetScene];
assert.equal(fireSpawns.length,1);
const boss = store.rewardPlan(fire.targetScene,fireSpawns[0].monsterId,fireSpawns[0].spawnId).reward;
const averageGold = (boss.goldMin+boss.goldMax)/2;
add(`火龙：一次入场从 16000 金币 + 40 元宝调整为 ${fire.teleportCost.amount} 金币 + ${fire.teleportCost.yuanbao} 元宝。唯一首领每次有效击杀产金 ${range(boss.goldMin,boss.goldMax)}；按一次入场并击杀一次计算，平均净金币由 ${averageGold-16000} 变为 +${averageGold-fire.teleportCost.amount}，最低净金币 +${boss.goldMin-fire.teleportCost.amount}。不计装备回收，未击杀没有收益；重复进场仍需付费。`);

add('## 野外怪物与掉落', '攻速列为两次攻击间隔，数值越低攻击越快；移速单位为世界单位/秒。元宝列给出命中后的数量及概率；装备列为未加成的主装备抽取概率，不是指定单件掉率。刷新从有效死亡结算起算。');
const monsterRows=[];
for(const [mapId,spawns] of Object.entries(MAP_MONSTER_SPAWNS)){
    const filename=mapId.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
    const map=applyConfiguredMonsterSpawns(require('../assets/resources/data/maps/'+filename+'.json'));
    const battle=new Battle(original,map), groups=new Map();
    for(const spawn of spawns){
        const kind=spawn.monsterId, template=MONSTER_TEMPLATES[kind];
        const unit=battle.units.find(unit=>unit.kind===kind && unit.origin.x===spawn.location.x && unit.origin.y===spawn.location.y);
        assert.ok(unit,spawn.spawnId);
        const {reward,drop,respawnMs}=store.rewardPlan(mapId,kind,spawn.spawnId);
        const defense=unit.defenseRange || [unit.attrs[22]||0,unit.attrs[22]||0];
        const display=[map.name||mapId,template.name+(template.category==='boss'?'（首领）':''),unit.maxHp,range(...template.attackRange),range(...defense),unit.skill.delayTime+unit.skill.reloadTime,unit.speed,reward.experience,range(reward.goldMin,reward.goldMax),range(reward.yuanbaoMin,reward.yuanbaoMax)+' / '+percentage(reward.yuanbaoChanceBps??10000),percentage(drop.chanceBps),respawnMs/1000];
        const group=JSON.stringify(display);groups.set(group,(groups.get(group)||0)+1);
    }
    for(const [group,count] of groups)monsterRows.push([...JSON.parse(group),count]);
}
add(table(['地图','怪物','HP','攻击','物防','攻速 ms','移速','经验','金币','元宝 / 概率','装备','刷新秒','点数'],monsterRows),
    '本次保留怪物生命、攻击、物防、攻速、移速、金币/元宝产出、装备爆率与刷新时间。普通怪经验上调不额外增发货币；各首领依然由其出生点的持久化冷却控制。一并提高血量和收益会掩盖真正改变的是击杀耗时还是奖励。若继续调难度，应先按装备档位实测击杀时间和承伤。');
add('## 人物成长',table(['等级','裸身 HP','物攻','物防','零攻速加成间隔 ms','升下一级经验','达到此级累计经验'],[1,2,5,7,10,20,30,40].map(level=>{
    const stats=crystalWarriorBaseStats(level);return [level,stats.maxHp,range(...stats.attack),range(...stats.defense),crystalAttackIntervalMs(level,0),experienceRequired(level),cumulativeExperience(level)];
})), '人物采用现行 Crystal 战士基础公式；低级裸攻不等于开局带武器实战伤害。保留属性与升级经验曲线，避免改变旧档等级或解锁进度。');
const skillCosts=cfg.skills.reduce((sum,row)=>({gold:sum.gold+row.gold,yuanbao:sum.yuanbao+row.yuanbao}),{gold:0,yuanbao:0});
add('## 技能与资源消耗',table(['技能','首学等级','首学金币 / 钻石','升至 4 级追加金币 / 钻石'],cfg.skills.filter(row=>row.fromLevel===0).map(first=>{
    const later=cfg.skills.filter(row=>row.skillId===first.skillId&&row.fromLevel>0);
    return [first.name,first.requiredCharacterLevel,`${first.gold} / ${first.yuanbao}`,`${later.reduce((total,row)=>total+row.gold,0)} / ${later.reduce((total,row)=>total+row.yuanbao,0)}`];
})), `正式新角色为 1 级、VIP ${cfg.initialGrant.vip}，持有 ${cfg.initialGrant.gold} 金币和 ${cfg.initialGrant.yuanbao} 钻石，五项技能均未学习。从首次学习到五项全部升满，共需 ${skillCosts.gold} 金币和 ${skillCosts.yuanbao} 钻石。技能施放不消耗货币。`);
add('## 传送、商店与强化',table(['可见入口','目的地图','金币','元宝'],regions.map(region=>[region.name,region.targetScene,region.teleportCost.amount,region.teleportCost.yuanbao||0])),
    '商店按件收取金币。'+['入门','成长'].map(tier=>{
        const prices=bag.filter(item=>item.tier===tier).map(item=>store.shopQuote(item.id).gold);
        return tier+'装备售价 '+range(Math.min(...prices),Math.max(...prices))+' 金币';
    }).join('，')+'。商店购入的装备回收时只返还金币。',
    table(['入门武器：目标强化','金币','元宝','成功率'],[1,3,4,8,11,20].map(target=>{const terms=enhancementTerms(cfg.enhancement,'入门','weapon',target-1);return [target,terms.gold,terms.yuanbao,(terms.successChance*100).toFixed(1)+'%'];})),
    '强化费用随等级增长、失败扣费并降一级、成功率最低 50%；前三个目标等级不收元宝。此表忽略旧档抵扣余额。既有高强化装备和抵扣权益不动。');
add('## 会员与魔血石',table(['会员等级','本级元宝','累计元宝','经验加成','掉装加成','攻速加成'],cfg.membership.map(row=>[row.level,row.yuanbao,row.cumulativeYuanbao,percentage(row.experienceBonusBps),percentage(row.equipmentDropBonusBps),percentage(row.attackSpeedBonusBps)])),
    table(['血石等级','本级元宝','累计元宝','生命恢复 / 秒'],cfg.bloodstones.map(row=>[row.tier,row.yuanbao,row.cumulativeYuanbao,row.hpRegenMilli/1000])),
    '保留会员和血石两条长期元宝支出，不把爆率加成当作固定百分点叠加，也不把高档首领的产出当作所有玩家的稳定时薪。',
    '## 参考与边界','本地 Crystal：`Server/MirDatabase/MonsterInfo.cs` 区分怪物攻击、移动时间与经验；`RespawnInfo.cs` 独立描述刷新；`Shared/BaseStats.cs` 提供职业成长参照。Project 的移速是世界单位/秒，不能直接套用 Crystal 的毫秒数。本次没有导入 Crystal 美术，也不把本项目的经济值称为传奇官服值。',
    '复算：从 Project 运行 `node tools/balance-audit.cjs`。这是配置与代码审计，并非实体手机或真实玩家时长测试。下一轮优先收集三项：首次达到 20/30/40 级的战斗时长、同装备的普通怪与首领击杀中位时间、每次火龙进出及实际净收入。');
console.log(output.join('\n\n'));

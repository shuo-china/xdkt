const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {resolveAttributes,physicalDamage,HealthRecovery,ATTRIBUTE_KEYS,itemAttributeLines}=require('../assets/scripts/CharacterAttributes.ts');
const {Battle}=require('../assets/scripts/Battle.ts'),{attributeTrialMap}=require('../assets/scripts/AttributeTrial.ts');
const {EquipmentLoot,equipmentDropProbability}=require('../assets/scripts/EquipmentLoot.ts');
const {EquipmentStore,CombatSettingsStore}=require('../assets/scripts/ProjectUIState.ts');
const {characterStats}=require('../assets/scripts/CharacterStats.ts');
const data=require('../assets/resources/data/original.json'),bag=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const memory=new Map();global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
const starter=[bag.find(i=>i.kind==='weapon'),bag.find(i=>i.kind==='outfit'),stones[0]];
const attrs=resolveAttributes(starter);assert.deepEqual(attrs,{maxHp:19,hpRegenMilli:1000,attackRange:[3,6],defenseRange:[0,2],attackSpeedBps:10000000/1386,attackSpeedBonusBps:0,attackSpeedPoints:0,attackIntervalMs:1386,criticalRateBps:0,criticalDamageBps:20000,monsterDamageBonusBps:0,moveSpeedBonusBps:0,dropRateBonusBps:0});
assert.equal(ATTRIBUTE_KEYS.length,10);assert.deepEqual(ATTRIBUTE_KEYS.slice(-4),['attackSpeed','moveSpeed','monsterDamage','dropRate']);
const statItems=[...starter,{attributes:{maxHp:10,attack:[1,3],defense:[1,3],hpRegenMilli:300,attackSpeedBps:4000,classicAttackSpeedPoints:2,criticalRateBps:2500,criticalDamageBps:2000,dropRateBonusBps:5000}}];
const changed=resolveAttributes(statItems);assert.deepEqual(changed,{maxHp:29,hpRegenMilli:1300,attackRange:[4,9],defenseRange:[1,5],attackSpeedBps:10000000/1266,attackSpeedBonusBps:0,attackSpeedPoints:2,attackIntervalMs:1266,criticalRateBps:2500,criticalDamageBps:22000,monsterDamageBonusBps:0,moveSpeedBonusBps:0,dropRateBonusBps:5000});
const caps=resolveAttributes([{attributes:{classicAttackSpeedPoints:999999,criticalRateBps:999999}}]);assert.equal(caps.attackIntervalMs,600);assert.equal(caps.criticalRateBps,10000);
for(const profile of ['legacy','classic']){
    const belowHalf={attributes:{criticalRateBps:344,criticalDamageBps:854}};
    const halfway={attributes:{criticalRateBps:345,criticalDamageBps:855}};
    assert.deepEqual(itemAttributeLines(belowHalf,profile),['暴击率 +3.4%','暴击伤害 +8.5%']);
    assert.deepEqual(itemAttributeLines(halfway,profile),['暴击率 +3.5%','暴击伤害 +8.6%']);
    const pair=resolveAttributes([halfway,halfway],profile);
    assert.equal(pair.criticalRateBps,700);
    assert.equal(pair.criticalDamageBps,21720);
}
const r=()=>.5;
assert.deepEqual(physicalDamage(6,[2,2],10000,r),{amount:3,critical:false});
assert.equal(physicalDamage(6,[2,2],20000,r).amount,9);
assert.equal(physicalDamage(1,[999,999],10000,r).amount,0);
assert.equal(physicalDamage(10,[2,6],10000,()=>0).amount,8);
assert.equal(physicalDamage(10,[2,6],10000,()=>.999).amount,3);
const rec=new HealthRecovery();let hp=10;for(let i=0;i<99;i++)hp=rec.update(hp,19,200,50);assert.equal(hp,10);hp=rec.update(hp,19,200,50);assert.equal(hp,11);
for(let i=0;i<99;i++)hp=rec.update(hp,19,200,50);rec.update(19,19,200,50);assert.equal(rec.update(10,19,200,50),10);assert.equal(rec.update(0,19,9999,10000),0);
const make=()=>{const b=new Battle(data,attributeTrialMap(),'classic');b.applyAttributes(attrs);b.enabled={kaitian:false,zhuri:false,liehuo:false};b.gongshaEnabled=false;b.cishaEnabled=false;return b;};
const tick=(b,n)=>{for(let i=0;i<n;i++)b.step();};
let b=make();b.hero.hp=10;b.applyAttributes(changed);assert.equal(b.hero.hp,10);b.applyAttributes(changed);assert.equal(b.hero.maxHp,29);b.applyAttributes(attrs);assert.equal(b.hero.hp,10);
b.applyAttributes(changed);b.hero.hp=25;b.applyAttributes(attrs);assert.equal(b.hero.hp,19);b.applyAttributes(changed);assert.equal(b.hero.hp,19);b.applyAttributes(attrs);b.hero.hp=10;
b.units.length=1;b.setInput(1,0);tick(b,100);assert.equal(b.hero.hp,15);assert.ok(b.hero.x>0);assert.equal(b.hero.speed,3.5);b.hero.hp=0;tick(b,100);assert.equal(b.hero.hp,0);assert.equal(b.result,'defeat');b.restart();assert.equal(b.hero.hp,19);
// A delayed area strike keeps the windup stats while each target rolls its own defense and critical.
b=make();b.applyAttributes({...attrs,criticalRateBps:5000,criticalDamageBps:21200,monsterDamageBonusBps:5000});b.enabled.kaitian=true;
const first=b.units[1];first.x=1;first.hp=first.maxHp=1000;first.defenseRange=[0,2];
const second={...first,id:2,x:2,attrs:{...first.attrs}};b.units.push(second);b.hero.target=1;
const sequence=[.999,.5,0,.999,.999,.999,0];let draws=0;b.random=()=>{assert.ok(draws<sequence.length);return sequence[draws++];};
b.startAttack(b.hero,first);b.applyAttributes(attrs);b.updateClassicCast(b.hero,b.hero.timer);b.hero.attrs[3]=999;b.hit(b.bullets[0],first);
const areaHits=b.events.filter(e=>e.type==='hit'),skillMultiplier=require('../assets/scripts/SkillConfig.ts').ACTIVE_SKILLS.kaitian.multiplier/10000;
assert.deepEqual(areaHits.map(e=>[e.target,e.amount,e.critical]),[[1,Math.floor(Math.floor(6*skillMultiplier)*1.5),false],[2,Math.floor(Math.floor(Math.floor(6*skillMultiplier-1)*21200/10000)*1.5),true]]);assert.equal(draws,7);
// A damage-only accessory adds no critical roll to the ordinary attack sequence.
b=make();b.applyAttributes({...attrs,criticalDamageBps:21200});
const defender=b.units[1];defender.x=1;defender.defenseRange=[0,0];b.hero.target=defender.id;
let noChanceDraws=0;b.random=()=>{noChanceDraws++;return 0;};
b.startAttack(b.hero,defender);b.updateCast(b.hero,b.hero.timer);
const beforeHit=noChanceDraws;b.hit(b.bullets[0],defender);
const ordinary=b.events.find(e=>e.type==='hit');
assert.equal(ordinary.critical,false);assert.equal(ordinary.amount,b.hero.castAttack);
assert.equal(noChanceDraws-beforeHit,1); // The target's defense roll only.
const timing=[];
for(const [points,gate,expected] of [[0,1386,1400],[2,1266,1300],[20,600,650]]){
 b=make();b.applyAttributes(resolveAttributes([...starter,{attributes:{classicAttackSpeedPoints:points}}]));b.hero.target=1;b.units[1].x=1;b.units[1].y=0;b.units[1].hp=b.units[1].maxHp=1000000;b.units[1].alert=0;b.units[1].target=-1;b.units[1].speed=0;
 tick(b,2420);const releases=b.events.filter(e=>e.type==='attack-release'&&e.unit===0);const period=(releases.at(-1).time-releases[0].time)/(releases.length-1);
 assert.equal(period,expected);assert.equal(b.hero.hp,19);
 assert.ok(b.events.filter(e=>e.type==='hit').every(e=>e.amount>=3&&e.amount<=6));timing.push({points,gate,releases:releases.length,period});
}
for(const [points,firstMoveMs] of [[0,750],[20,550]]){
 b=make();b.applyEquipment([...starter,{attributes:{classicAttackSpeedPoints:points}}]);
 b.hero.target=1;b.units[1].x=1;b.units[1].hp=b.units[1].maxHp=1000;
 b.step();const started=b.time;b.setInput(-1,0);
 tick(b,firstMoveMs/b.stepMs-1);
 assert.equal(b.hero.x,0);
 assert.equal(b.events.filter(e=>e.unit===0&&e.type==='attack-release').length,1);
 b.step();assert.equal(b.time-started,firstMoveMs);assert.ok(b.hero.x<0);
}
for(const points of [0,20]){b=make();b.applyAttributes(resolveAttributes([...starter,{attributes:{classicAttackSpeedPoints:points}}]));b.enabled.liehuo=true;b.hero.target=1;b.units[1].x=1;tick(b,8);const e=b.events.find(e=>e.type==='attack-release');assert.equal(b.cooldowns.liehuo-e.time,require('../assets/scripts/SkillConfig.ts').ACTIVE_SKILLS.liehuo.cooldownMs);}
for(const [bonus,p] of [[0,.1],[5000,.15],[10000,.2],[100000,1]])assert.ok(Math.abs(equipmentDropProbability(1000,bonus)-p)<1e-10);
assert.equal(equipmentDropProbability(0,100000),0);assert.equal(equipmentDropProbability(10000,100000),1);
const loot=new EquipmentLoot(1),allowed=new Set(['wood']),always=[{itemId:'wood',probabilityBps:10000},{itemId:stones[0].id,probabilityBps:10000}];
assert.deepEqual(loot.died(1,always,0,allowed),['wood']);assert.deepEqual(loot.died(1,always,0,allowed),[]);loot.spawned(1);assert.deepEqual(loot.died(1,always,0,allowed),['wood']);
const rolls=(seed)=>{const l=new EquipmentLoot(seed);let n=0;for(let i=0;i<10000;i++)n+=l.died(i,[{itemId:'wood',probabilityBps:1000}],5000,allowed).length;return n;};
const n=rolls(23);assert.equal(n,rolls(23));assert.ok(n>1350&&n<1650,n);
const left=make(),right=make();for(let i=0;i<50;i++){left.step();loot.died(i,always,0,allowed);right.step();}assert.deepEqual(left.snapshot(),right.snapshot());
memory.set('project.equipment',JSON.stringify({weapon:bag.filter(i=>i.kind==='weapon').at(-1).id}));const before=memory.get('project.equipment');
b=make();const g={battle:b,setWeapon:()=>true,setOutfit:()=>true},store=new EquipmentStore(bag,g,stones);const settings=new CombatSettingsStore(g);
assert.deepEqual(b.characterAttributes,attrs);assert.ok(Object.values(settings.enabled).every(v=>!v));assert.equal(memory.get('project.equipment'),before);
assert.equal(characterStats(b).attack,'3–6');assert.equal(characterStats(b).hpRegen,'1点/秒');assert.equal(characterStats(b).dropRate,'+0%');
assert.ok(itemAttributeLines(stones[0],'classic').includes('生命回复 +1点/秒'));
b.hero.hp=3;store.sync();assert.equal(b.hero.hp,3);store.setRecoveryStone(stones[7].id);assert.equal(b.characterAttributes.hpRegenMilli,0);assert.throws(()=>store.equip('bloodstone',null));
const restored=new EquipmentStore(bag,{...g,battle:make()},stones);assert.equal(restored.get('bloodstone').id,stones[7].id);assert.equal(memory.get('project.equipment'),before);
console.log('PASS ten attributes: starter, post-defense criticals, cast snapshots, fixed-point heal, death/restart, gear no-heal, independent saves, timing',JSON.stringify(timing),'drop samples',n);


const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EXPERIENCE_CURVE,WarriorProgression,previousExperienceToR7,roundEven,warriorBaseStats,normalAttackIntervalMs,experienceRequired,cumulativeExperience,rollWarriorAttack,rollPhysicalDefense,PROGRESSION_STORAGE_KEY}=require('../assets/scripts/WarriorProgression.ts');
const {resolveAttributes,physicalDamage,itemAttributeLines}=require('../assets/scripts/CharacterAttributes.ts');
const {Battle}=require('../assets/scripts/Battle.ts'),{attributeTrialMap}=require('../assets/scripts/AttributeTrial.ts');
const {characterStats}=require('../assets/scripts/CharacterStats.ts');
const {EquipmentStore,readProject,saveProject}=require('../assets/scripts/ProjectUIState.ts');
const data=require('../assets/resources/data/original.json'),bag=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const starter=[bag.find(i=>i.kind==='weapon'),bag.find(i=>i.kind==='outfit'),stones[0]];
const tick=(b,n)=>{for(let i=0;i<n;i++)b.step();};
const currentSave=(level,experience)=>({version:2,curve:EXPERIENCE_CURVE,level,experience,totalExperience:cumulativeExperience(level)+experience});
const make=(level=1,experience=0)=>{
 const b=new Battle(data,attributeTrialMap(),'classic',new WarriorProgression(currentSave(level,experience)));
 b.applyEquipment(starter);b.enabled={kaitian:false,zhuri:false,liehuo:false};b.cishaEnabled=false;b.gongshaEnabled=false;return b;
};
for(const [input,expected] of [[2.5,2],[3.5,4],[-2.5,-2],[-3.5,-4],[2.49,2],[2.51,3]])assert.equal(roundEven(input),expected);
assert.deepEqual(warriorBaseStats(40),{maxHp:674,attack:[7,8],defense:[0,5]});
assert.deepEqual(resolveAttributes([{attack:[5,10]}],'classic',40).attackRange,[12,18]);
const growth=require('../art-source/ui/warrior-formulas-trial-20261104/开源参考_三职业成长.json');
for(const row of growth.rows.filter(r=>r.profession==='战士'))assert.equal(warriorBaseStats(row.level).maxHp,row.max_hp);
const capped=resolveAttributes([{attributes:{maxHp:100000,attack:[10000,10000],defense:[10000,10000]}}],'classic',40);
assert.equal(capped.maxHp,65535);assert.deepEqual(capped.attackRange,[255,255]);assert.deepEqual(capped.defenseRange,[255,255]);
const speedLines=itemAttributeLines({attributes:{classicAttackSpeedPoints:2}},'classic');assert.deepEqual(speedLines,['攻击速度 +2点']);
assert.equal(resolveAttributes([{attributes:{attackSpeedBps:999999}}]).attackIntervalMs,1386,'Retired percent bonuses must not alter point-based trial speed');
for(const [l,s,t] of [[1,0,1386],[27,0,1030],[27,1,970],[27,2,910],[27,4,790],[27,8,600],[40,100,600],[1,-1,1446]])assert.equal(normalAttackIntervalMs(l,s),t);

const plan=require('../art-source/ui/warrior-formulas-trial-20261104/升级经验方案.json');
const thresholds=Object.values(plan).find(v=>Array.isArray(v)&&v[0]?.required_experience!==undefined);
assert.equal(thresholds.length,50);
let legacyTotal=0;
for(const row of thresholds){
 const remainder=row.required_experience-1;
 const migrated=new WarriorProgression({version:1,level:row.level,experience:remainder});
 assert.equal(migrated.totalExperience,new WarriorProgression({version:2,totalExperience:legacyTotal+remainder}).totalExperience);
 assert.ok(migrated.level>=row.level);
 assert.deepEqual(new WarriorProgression(migrated.snapshot()).snapshot(),migrated.snapshot());
 legacyTotal+=row.required_experience;
}
const r9=require('./fixtures/balance-r9.json').experience;
const planned=[
 145,175,215,265,320,365,420,495,600,
 900,1050,1200,1350,1500,
 3200,3400,3700,3900,4300,
 9500,10200,11000,11800,12500,
 19200,25600,32000,38400,44800,
 64000,69000,74000,79000,84000,
 135000,140000,145000,150000,160000,
 240000,270000,300000,330000,360000,
 500000,550000,600000,650000,700000,
 1040000,1120000,1200000,1280000,1360000,
 1600000,1700000,1800000,1900000,2000000,
 ...r9.slice(59,64),
 3147230,3302230,3457230,3612230,3767231,
 4005181,4160181,4315181,4470181,4625185,
 4850115,5005115,5160115,5315115,5470117,
 5682031,5837031,5992031,6147031,6302032,
 6500928,6655928,6810928,6965928,7120932,
 7306808,7461808,7616808,7771808,7926811,
 ...r9.slice(94),
];
assert.equal(planned.length,99);
const tailStep=Math.round((r9[98]-r9[88])/10);
let cumulative=0;
for(let l=1;l<=150;l++){
 const required=l<=99?planned[l-1]:planned[98]+(l-99)*tailStep;
 assert.equal(cumulativeExperience(l),cumulative);assert.equal(experienceRequired(l),required);
 const at=new WarriorProgression();at.setTotal(cumulative+required-1);
 assert.equal(at.level,l);at.grant(1);assert.deepEqual(at.snapshot(),currentSave(l+1,0));
 cumulative+=required;
}
let p=new WarriorProgression();p.grant(experienceRequired(1)-1);assert.deepEqual(p.snapshot(),currentSave(1,experienceRequired(1)-1));
p.grant(1);assert.deepEqual(p.snapshot(),currentSave(2,0));
const jumped=p.grant(cumulativeExperience(4)-cumulativeExperience(2)+50);assert.equal(jumped.levelsGained,2);assert.deepEqual(p.snapshot(),currentSave(4,50));
assert.deepEqual(new WarriorProgression(p.snapshot()).snapshot(),p.snapshot());
const oldExcess=new WarriorProgression({version:1,level:1,experience:650});assert.equal(oldExcess.level,4);
assert.equal(oldExcess.totalExperience,cumulativeExperience(4)+Math.floor(50*experienceRequired(4)/320));
p=new WarriorProgression(currentSave(50,experienceRequired(50)-1));p.grant(1);assert.equal(p.level,51);assert.equal(p.experience,0);
for(const bad of [null,{}, {version:2,level:10,experience:0},{version:2,totalExperience:-1},{version:2,totalExperience:2.5},{version:1,level:0,experience:0},{version:1,level:2,experience:-1},{version:1,level:Infinity,experience:0},{version:1,level:1e15,experience:0}])assert.deepEqual(new WarriorProgression(bad).snapshot(),currentSave(1,0));
for(const bad of [-1,NaN,Infinity,1.5])assert.equal(p.grant(bad),null);
const large=new WarriorProgression();large.grant(Number.MAX_SAFE_INTEGER);assert.ok(large.level>50&&large.experience>=0&&large.experience<large.requiredExperience);
assert.equal(large.totalExperience,Number.MAX_SAFE_INTEGER);
assert.deepEqual(new WarriorProgression(large.snapshot()).snapshot(),large.snapshot());
assert.deepEqual(new WarriorProgression({version:2,level:1,experience:0,totalExperience:24000}).snapshot(),currentSave(30,0));
function sequence(values){let i=0;const roll=()=>{assert.ok(i<values.length,'Unexpected random draw');return values[i++];};roll.done=()=>assert.equal(i,values.length);return roll;}
let r=sequence([.999,.09]);assert.equal(rollWarriorAttack([3,6],r),3);r.done();
r=sequence([.999,.1]);assert.equal(rollWarriorAttack([3,6],r),6);r.done();
r=sequence([0,.5]);assert.equal(rollWarriorAttack([3,6],r),3);r.done();
r=sequence([.999,.999]);assert.equal(rollPhysicalDefense([2,6],r),7);r.done();
r=sequence([0]);assert.equal(rollPhysicalDefense([0,0],r),0);r.done();
assert.equal(physicalDamage(1,[2,2],10000,()=>.999).amount,0);

let b=make();assert.equal(b.units[1].maxHp,20);assert.deepEqual(b.units[1].attackRange,[1,3]);assert.equal(b.units[1].skill.delayTime+b.units[1].skill.reloadTime,3000);
let saved;const unsubscribe=b.subscribeProgression(s=>saved=s);b.hero.hp=10;b.grantExperience(experienceRequired(1));
assert.equal(b.hero.maxHp,24);assert.equal(b.hero.hp,15);assert.equal(b.characterAttributes.attackIntervalMs,1372);
assert.deepEqual(saved,currentSave(2,0));assert.equal(characterStats(b).identity,'战士 · Lv.2');assert.equal(characterStats(b).experience,'经验 0 / '+experienceRequired(2));
b.applyEquipment([...starter,{attributes:{maxHp:10}}]);assert.equal(b.hero.hp,15);assert.equal(b.hero.maxHp,34);
b.grantExperience(experienceRequired(2));assert.equal(b.hero.maxHp,40);assert.equal(b.hero.hp,21,'Level-up keeps equipment and fills only the added maximum');
b.applyEquipment(starter);assert.equal(b.hero.hp,21);b.hero.hp=0;b.grantExperience(experienceRequired(3));assert.equal(b.hero.hp,0,'Level change cannot revive');
unsubscribe();b.restart();assert.equal(b.progression.level,4);assert.equal(b.hero.hp,b.hero.maxHp);assert.equal(b.hero.maxHp,37);
b=make();b.hero.hp=10;b.grantExperience(cumulativeExperience(4));assert.equal(b.hero.maxHp,37);assert.equal(b.hero.hp,28);

// Award at the engine death transition. Duplicate hits/events cannot award a second time.
b=make(1,experienceRequired(1)-100);for(let life=0;life<5;life++){
 const sheep=b.units[1];b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:255}},sheep,{dmg:10000});
 const before=b.progression.snapshot();b.applyHit(b.hero,sheep,{dmg:10000});b.events.push({type:'death',unit:sheep.id,time:b.time});assert.deepEqual(b.progression.snapshot(),before);
 if(life<4){b.hero.x=-10;b.hero.target=-1;b.hero.alert=0;tick(b,100);assert.equal(b.units[1].hp,20);assert.equal(b.units[1].experienceGranted,false);}
}
assert.deepEqual(b.progression.snapshot(),currentSave(2,0));assert.equal(b.events.filter(e=>e.type==='experience').length,5);
const prior=b.progression.snapshot();b.restart();assert.deepEqual(b.progression.snapshot(),prior);

const timings=[];for(const [level,points,gate,period] of [[1,0,1386,1400],[27,0,1030,1050],[27,8,600,650]]){
 b=make(level);b.applyEquipment([...starter,{attributes:{classicAttackSpeedPoints:points}}]);const sheep=b.units[1];
 sheep.x=1;sheep.y=0;sheep.hp=sheep.maxHp=1000000;sheep.alert=0;sheep.speed=0;b.hero.target=1;
 tick(b,2420);const attacks=b.events.filter(e=>e.type==='attack'&&e.unit===0),releases=b.events.filter(e=>e.type==='attack-release'&&e.unit===0);
 for(let i=1;i<attacks.length;i++)assert.equal(attacks[i].time-attacks[i-1].time,period);
 for(let i=1;i<releases.length;i++)assert.equal(releases[i].time-releases[i-1].time,period);
 assert.ok(attacks.length>80);assert.equal(b.characterAttributes.attackIntervalMs,gate);
 timings.push({level,points,gate,period,attacks:attacks.length,releases:releases.length});
}
b=make(27);b.applyEquipment([...starter,{attributes:{classicAttackSpeedPoints:8}}]);b.units[1].x=1;b.units[1].hp=10000;b.hero.target=1;
b.step();const at=b.hero.lastAttackAt;b.setInput(-1,0);b.step();b.setInput(0,0);b.hero.target=1;
while(b.time-at<=600)b.step();const starts=b.events.filter(e=>e.type==='attack'&&e.unit===0);assert.equal(starts[1].time-at,650);assert.equal(b.events.filter(e=>e.type==='attack-release'&&e.unit===0).length,1);assert.equal(b.hero.x,0);
// Equipment/level changes do not shorten a swing already started.
b=make();b.units[1].x=1;b.units[1].hp=10000;b.hero.target=1;b.step();const oldGate=b.hero.castIntervalMs;
b.applyEquipment([...starter,{attributes:{classicAttackSpeedPoints:20}}]);assert.equal(b.hero.castIntervalMs,oldGate);tick(b,28);
assert.equal(b.events.filter(e=>e.type==='attack'&&e.unit===0)[1].time-b.events.find(e=>e.type==='attack'&&e.unit===0).time,1400);

// Reference sheep attacks every 3000 ms, at full multiplier, with a snapshot in [1,3].
b=make();b.applyEquipment([]);b.hero.hp=b.hero.maxHp=10000;b.hero.alert=0;b.hero.speed=0;b.units[1].x=1;b.units[1].target=0;
tick(b,250);const sheepStarts=b.events.filter(e=>e.type==='attack'&&e.unit===1),sheepHits=b.events.filter(e=>e.type==='hit'&&e.unit===1);
assert.ok(sheepStarts.length>=4);for(let i=1;i<sheepStarts.length;i++)assert.equal(sheepStarts[i].time-sheepStarts[i-1].time,3000);
assert.ok(sheepHits.every(e=>e.amount>=1&&e.amount<=3));assert.ok(sheepHits.some(e=>e.amount===3));

const memory=new Map([['project.equipment','{"unchanged":true}'],['project.combat','{"unchanged":true}']]);global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
b=make();new EquipmentStore(bag,{battle:b,setWeapon:()=>true,setOutfit:()=>true},stones);b.subscribeProgression(s=>saveProject(PROGRESSION_STORAGE_KEY,s));b.grantExperience(experienceRequired(1)+20);
const restored=new Battle(data,attributeTrialMap(),'classic',new WarriorProgression(readProject(PROGRESSION_STORAGE_KEY,null)));
new EquipmentStore(bag,{battle:restored,setWeapon:()=>true,setOutfit:()=>true},stones);
assert.equal(restored.hero.maxHp,24);assert.equal(restored.characterAttributes.hpRegenMilli,1000);assert.equal(restored.progression.progress,20/experienceRequired(2));
assert.equal(memory.get('project.equipment'),'{"unchanged":true}');assert.equal(memory.get('project.combat'),'{"unchanged":true}');
const legacy=new Battle(data,attributeTrialMap());assert.equal(legacy.hero.maxHp,200);assert.equal(legacy.units[1].maxHp,require("../assets/scripts/MonsterTemplates.ts").MONSTER_TEMPLATES.sheep.hp);assert.equal(legacy.grantExperience(100),null);

// End-to-end deterministic combat reaches level 2 without forcing deaths or damage.
b=make(1,experienceRequired(1)-100);for(let i=0;i<6000&&b.progression.level<2;i++)b.step();
assert.equal(b.progression.level,2);assert.equal(b.kills,5);assert.equal(b.result,'playing');assert.equal(b.hero.maxHp,24);
console.log('PASS warrior formulas, level 15/30 XP thresholds, 50 legacy save conversions, growth, death/rebirth XP, gear/level HP and attack gates',JSON.stringify({timings,fiveKillsAtMs:b.time,hp:b.hero.hp}));


const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{crystalPhysicalDamage}=require('../assets/scripts/CharacterAttributes.ts'),{EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json');
for(const def of [0,1,2,10,25,49,50,100])assert.equal(crystalPhysicalDamage(50,[def,def],10000,()=>.5).amount,Math.max(0,50-def));
for(let n=0;n<20;n++)assert.equal(crystalPhysicalDamage(50,[30,49],10000,()=>n/20).amount,20-n);
assert.equal(crystalPhysicalDamage(20,[5,5],14000,()=>0).amount,23);
function fixture(vip=0,sheepSpawns=[{x:1.5,y:0}]){let raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>raw=v};const e=new EconomyStore(config,catalog,stones,storage);
 e.transaction(s=>{
  s.vip=vip;
  // This fixture measures skill and VIP formulas with a plain starting sword.
  assert.deepEqual(s.instances.find(item=>item.instanceId===s.equipped.weapon).equipmentAffixes,[]);
 });
 const map={id:'speed-fixture',width:100,height:100,heroSpawn:{x:0,y:0},wolfSpawns:[],sheepSpawns,obstacles:[],seed:123};const b=new Battle(data,map);b.attachEconomy(e,map,false);b.applyEquipment([...Object.values(e.equipped).map(id=>e.ownedItem(id)),e.stoneItem]);b.hero.hp=b.hero.maxHp=1000000;b.units[1].hp=b.units[1].maxHp=1000000;return {b,e,raw:()=>raw};}
const intervals=[];
for(let vip=0;vip<=10;vip++){const {b,e,raw}=fixture(vip),saved=raw();for(let i=0;i<12000;i++)b.step();const times=b.events.filter(x=>x.type==='attack'&&x.unit===0).map(x=>x.time),period=b.characterAttributes.attackIntervalMs;
 assert(times.length>2);assert(Math.abs((times.at(-1)-times[0])-(times.length-1)*period)<=50.001,'fractional deadline drift VIP'+vip);
 assert(Math.abs(period-10000000/b.characterAttributes.attackSpeedBps)<1e-7);assert.equal(raw(),saved,'isolated non-reward combat should not write save');
 intervals.push({vip,period,actualMean:(times.at(-1)-times[0])/(times.length-1),count:times.length});}
for(let n=1;n<intervals.length;n++)if(intervals[n].period<intervals[n-1].period)assert(intervals[n].actualMean<intervals[n-1].actualMean,'each configured speed tier works');
const base=fixture().b,move=fixture().b;
for(let i=0;i<1200;i++)base.step();let moving=false;
for(let i=0;i<1200;i++){if(moving){move.setInput(0,0);moving=false;}const len=move.events.length;move.step();if(move.events.slice(len).some(x=>x.type==='attack-release'&&x.unit===0)&&i<1199){move.setInput(0,move.time%2?1:-1);move.step();moving=true;i++;}}
const starts=b=>b.events.filter(x=>x.type==='attack'&&x.unit===0).map(x=>x.time);assert(starts(move).length<=starts(base).length,'movement cannot bypass cooldown');for(const [i,t]of starts(move).entries())if(i)assert(t-starts(move)[i-1]>=1000);
const {b}=fixture();for(let i=0;i<10;i++)b.step();const deadline=b.hero.nextAttackAt;b.setInput(0,1);b.step();assert.equal(b.hero.nextAttackAt,deadline,'movement input preserves deadline');for(let i=0;i<200;i++)b.step();b.setInput(0,0);b.hero.x=0;b.hero.y=0;b.units[1].x=1.5;b.units[1].y=0;const resume=b.time;for(let i=0;i<100;i++)b.step();const after=starts(b).filter(t=>t>resume);for(let i=1;i<after.length;i++)assert(after[i]-after[i-1]>=1000,'no catch-up burst');
console.log('PASS Crystal uniform AC/subtraction/zero; VIP fractional timing; movement preserves cooldown with no catch-up; isolated save unchanged',JSON.stringify(intervals));
// One roll per passive per ordinary swing. The sword light shares the attack roll,
// but each living monster in the forward strip subtracts its own defence once.
function checkSwordSwing(level,gongshaRoll,cishaRoll,attack=40,active=false){
 const targets=[{x:1,y:0},{x:1.2,y:.65},{x:3.3,y:0},{x:2,y:2},{x:-1,y:0},{x:6,y:0}];
 const {b,e,raw}=fixture(0,targets);
 e.transaction(s=>{s.skills.gongsha=level;s.skills.cisha=level;s.skills.liehuo=active?1:0;});
 b.refreshEconomy();b.attackRange=[attack,attack];b.hero.target=1;
 for(const enemy of b.units.slice(1)){
  Object.assign(enemy,{alert:0,speed:0,target:-1,hp:10000,defenseRange:[enemy.id,enemy.id]});
 }
 const before=raw(),rolls=[.5,gongshaRoll,cishaRoll];
 b.random=()=>rolls.shift()??.5;
 b.step();
 const swing=b.events.find(event=>event.type==='attack'&&event.unit===0);
 const gongsha=!active&&gongshaRoll<level/4,cisha=!active&&cishaRoll<level/4;
 assert.equal(swing.gongshaEnabled,gongsha);assert.equal(swing.cishaEnabled,cisha);
 // Toggling the switches after windup must not alter an already-started swing.
 b.gongshaEnabled=false;b.cishaEnabled=false;
 for(let i=0;i<30&&!b.events.some(ev=>ev.type==='hit');i++)b.step();
 const power=active?Math.floor(attack*1.4):attack+(gongsha?[0,3,6,9,12][level]:0);
 const hits=b.events.filter(ev=>ev.type==='hit'&&ev.unit===0);
 const ids=cisha?[1,2,3]:[1];
 assert.deepEqual(hits.map(ev=>[ev.target,ev.amount]),ids.map(id=>[id,Math.max(0,power-id)]));
 assert(hits.slice(1).every(ev=>ev.ability==='cisha'));assert.equal(raw(),before);
}
for(let level=0;level<=4;level++){
 for(const sword of [.2499,.25,.5,.75,.9999])for(const pierce of [.2499,.25,.5,.75,.9999]){
  checkSwordSwing(level,sword,pierce);
 }
}
for(const attack of [0,1,2,5,30,50,100,500])checkSwordSwing(4,.9999,.9999,attack);
checkSwordSwing(4,0,0,40,true);
for(const [id,gold,yuanbao] of [
 ['gongsha',1140,6],['cisha',9170,64],['liehuo',56600,575],['kaitian',182000,1780],['zhuri',278000,3430],
]){
 const row=config.skills.find(x=>x.skillId===id&&x.toLevel===4);
 assert.deepEqual([row.gold,row.yuanbao],[gold,yuanbao],id);
}
console.log('PASS independent 0–4 sword procs, captured attack and VFX flags, single and group damage, active exclusion, final-rank fees');
// Price changes do not reset/refund existing memberships, learned skills, wallets, or gear.
const expectedVip=[12, 41, 171, 488, 826, 2800, 5400, 14500, 29400, 48500];let total=0;
config.membership.forEach((r,i)=>{assert.equal(r.yuanbao,expectedVip[i]);assert.equal(r.cumulativeYuanbao,total+=expectedVip[i]);});assert.equal(total,102138);
for(const vip of [1,5,9,10]){let raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>raw=v};let e=new EconomyStore(config,catalog,stones,storage);e.transaction(s=>{s.vip=vip;s.gold=123456;s.yuanbao=12345;s.skills.gongsha=4;});const before=raw;e=new EconomyStore(config,catalog,stones,storage);assert.equal(raw,before);assert.equal(e.vip,vip);assert.deepEqual(e.wallet,{gold:123456,yuanbao:12345});assert.equal(e.level('gongsha'),4);assert.equal(e.nextMembership?.yuanbao,expectedVip[vip]>=10000?Math.floor(expectedVip[vip]/1000)*1000:expectedVip[vip]>=100?Math.floor(expectedVip[vip]/10)*10:expectedVip[vip]);}
console.log('PASS approved VIP price/cumulative table and old membership/wallet/skills preserved without refund');

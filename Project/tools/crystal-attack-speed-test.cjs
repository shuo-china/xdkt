const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {crystalAttackIntervalMs,cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const {Battle}=require('../assets/scripts/Battle.ts'),{characterStats}=require('../assets/scripts/CharacterStats.ts'),{EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json');
for(const [level,points,expected] of [[1,0,1386],[20,0,1120],[27,0,1030],[50,0,1030],[1,2,1266],[50,20,550]])assert.equal(crystalAttackIntervalMs(level,points),expected);
function fixture(level,vip=0,points=0){let raw=null;const e=new EconomyStore(config,catalog,stones,{getItem:()=>raw,setItem:(_,v)=>raw=v});e.transaction(s=>{s.vip=vip;s.experienceMilli=cumulativeExperience(level)*1000;});const map={id:'speed-check',width:100,height:100,heroSpawn:{x:0,y:0},wolfSpawns:[],sheepSpawns:[{x:1.5,y:0}],obstacles:[],seed:123};const b=new Battle(data,map);b.attachEconomy(e,map,false);assert.equal(b.progression.level,level);b.applyEquipment([{economyItem:true,attributes:{classicAttackSpeedPoints:points}}]);b.hero.hp=b.hero.maxHp=1e9;b.units[1].hp=b.units[1].maxHp=1e9;return b;}
for(const [level,vip,points,display] of [[1,0,0,'100%'],[20,0,0,'100%'],[100,0,0,'100%'],[50,0,2,'100%'],[1,1,0,'105%'],[1,10,0,'150%']]){
    const b=fixture(level,vip,points),period=b.characterAttributes.attackIntervalMs;
    const expected=crystalAttackIntervalMs(level,points)*10000/(10000+b.economy.membershipBonus.attackSpeedBonusBps);
    assert(Math.abs(period-expected)<1e-8);
    assert.equal(characterStats(b).attackSpeed,display);
    for(let i=0;i<5000;i++)b.step();
    const a=b.events.filter(e=>e.type==='attack'&&e.unit===0).map(e=>e.time);
    assert(a.length>2);
    assert(Math.abs(a.at(-1)-a[0]-(a.length-1)*period)<=50.001);
}
console.log('PASS reference intervals and restored level-dependent live field timing, with equipment points and membership');

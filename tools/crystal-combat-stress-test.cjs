const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json');
function fixture(speed,skills=false){let raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>raw=v},e=new EconomyStore(config,catalog,stones,storage);e.transaction(s=>{s.skills.gongsha=0;if(skills)for(const id of ['gongsha','liehuo','kaitian','zhuri'])s.skills[id]=4;});
const map={id:'isolated-combat-stress',width:100,height:100,heroSpawn:{x:0,y:0},wolfSpawns:[],sheepSpawns:[{x:1.5,y:0}],obstacles:[],seed:123};const b=new Battle(data,map);b.attachEconomy(e,map,false);b.applyEquipment([{economyItem:true,attributes:{attack:[20,20],attackSpeedBps:speed}}]);b.hero.hp=b.hero.maxHp=1e9;b.units[1].hp=b.units[1].maxHp=1e9;return {b,e,raw:()=>raw};}
const results=[];
for(const speed of [-9000,0,1,137,499,1000,3333,9999,10000,20000])for(const skills of [false,true]){
const {b,raw}=fixture(speed,skills),saved=raw();for(let i=0;i<12000;i++)b.step();const attacks=b.events.filter(x=>x.unit===0&&x.type==='attack'),releases=b.events.filter(x=>x.unit===0&&x.type==='attack-release'),hits=b.events.filter(x=>x.unit===0&&x.type==='hit');const period=b.characterAttributes.attackIntervalMs;
assert(Math.abs((attacks.at(-1).time-attacks[0].time)-(attacks.length-1)*period)<=50.001);assert.equal(raw(),saved);assert(hits.length<=releases.length);assert(releases.length>=attacks.length-1);
for(const id of ['liehuo','kaitian','zhuri']){const rr=releases.filter(x=>x.ability===id),cooldown=b.activeSkills[id].cooldownMs;for(let i=1;i<rr.length;i++)assert(rr[i].time-rr[i-1].time>=cooldown,id+' repeated within cooldown');
 if(skills&&speed>=0)assert(rr.length>0,id+' did not release');if(!skills)assert.equal(rr.length,0);}
const priority=['kaitian','zhuri','liehuo'],readyAt={kaitian:0,zhuri:0,liehuo:0};
for(const event of b.events.filter(event=>event.unit===0)){
 if(event.type==='attack')assert.equal(event.ability,(skills&&priority.find(id=>readyAt[id]<=event.time))||'cisha');
 if(event.type==='attack-release'&&priority.includes(event.ability))readyAt[event.ability]=event.time+b.activeSkills[event.ability].cooldownMs;
}
results.push({speed,skills,period,attacks:attacks.length,releases:releases.length,hits:hits.length});}
// Equipment changes during a windup cannot replace the attack already rolled, or clear its deadline.
const {b}=fixture(0);while(!b.events.some(e=>e.type==='attack'&&e.unit===0))b.step();const attack=b.hero.castAttack,deadline=b.hero.nextAttackAt;b.applyEquipment([{economyItem:true,attributes:{attack:[500,500],attackSpeedBps:10000}}]);assert.equal(b.hero.nextAttackAt,deadline);while(!b.events.some(e=>e.type==='hit'&&e.unit===0))b.step();assert.equal(b.events.find(e=>e.type==='hit'&&e.unit===0).amount,attack);
console.log('PASS stress: speed limits/fractional deadlines, learned skills cooldowns, one hit per release, captured attack, isolated save',JSON.stringify(results));



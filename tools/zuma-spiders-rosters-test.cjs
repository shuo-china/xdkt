const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const root=path.resolve(__dirname,'..'),rev='zuma-spiders-map-rosters-20261105',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const data=read('assets/resources/data/original.json'),config=read('assets/resources/data/economy-config.json'),catalog=read('assets/resources/data/backpack-catalog.json').items,stones=read('assets/resources/data/recovery-stones.json').items;
const specs=[['plague-land','zumaLeader'],['woma-temple','steelFangSpider'],['woma-temple','flowerKissSpider']],results=[];
for(const [name,kind] of specs){
 const map=read('assets/resources/data/maps/'+name+'.json'),b=new Battle(data,map),u=b.units.find(x=>x.kind===kind);assert(u);assert.equal(b.units.filter(x=>x.kind===kind).length,1);
 const g=map.collisionGrid,cell=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth),point=i=>({x:g.originX+(i%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(i/g.columns)+.5)*g.cellHeight});
 const queue=[cell(map.heroSpawn)],parent=new Map([[queue[0],-1]]),safe=new Map();
 for(let j=0;j<queue.length;j++){const i=queue[j];for(const n of [i-1,i+1,i-g.columns,i+g.columns]){
  if(n<0||n>=g.rows*g.columns||Math.abs(n%g.columns-i%g.columns)>1||parent.has(n))continue;
  if(!safe.has(n)){const p=point(n);safe.set(n,b.canOccupy(p.x,p.y,.65));}if(!safe.get(n))continue;parent.set(n,i);queue.push(n);
 }}assert(parent.has(cell(u)),kind+' unreachable');
 const route=[];for(let n=cell(u);parent.get(n)!==-1;n=parent.get(n))route.push(point(n));route.reverse();
 const walk=new Battle(data,map);walk.units=walk.units.slice(0,1);walk.hero.alert=walk.hero.chase=0;walk.hero.searchTimer=1e9;let ticks=0;
 for(const p of route){let limit=100;while(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)>.21&&limit--){walk.input={x:p.x-walk.hero.x,y:p.y-walk.hero.y};walk.step();ticks++;}assert(limit>0,'Blocked '+kind);}
 assert(Math.hypot(walk.hero.x-u.x,walk.hero.y-u.y)<1);
 const isolated={id:map.id,width:26,height:26,heroSpawn:{x:0,y:0},wolfSpawns:[],[kind+'Spawns']:[{x:1,y:0}],obstacles:[],seed:123};
 const combat=new Battle(data,isolated);combat.hero.hp=combat.hero.maxHp=100000;combat.hero.alert=combat.hero.chase=0;combat.hero.searchTimer=1e9;combat.units[1].target=0;combat.units[1].alert=100;
 const events=[];for(let i=0;i<50;i++){combat.step();events.push(...combat.events.splice(0));}
 const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1);assert(attack&&hit);assert.equal(hit.time-attack.time,400);
 let now=Date.parse('2026-11-05T03:00:00Z'),raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v;}},econ=()=>new EconomyStore(config,catalog,stones,storage,{},'qa',()=>now),store=econ(),plan=store.rewardPlan(map.id,kind);
 assert.equal(plan.boss?.id||null,kind==='zumaLeader'?'B3':null);assert.equal(plan.respawnMs,kind==='zumaLeader'?45*60000:15000);
 combat.restart();combat.attachEconomy(store,isolated,true);combat.hero.hp=combat.hero.maxHp=100000;combat.attackRange=[10000,10000];let death;
 for(let i=0;i<100&&!death;i++){combat.step();death=combat.events.find(e=>e.type==='death'&&e.unit===1);}assert(death?.reward);assert.equal(death.reward.boss,kind==='zumaLeader');assert.equal(death.reward.respawnMs,plan.respawnMs);
 const reload=new Battle(data,isolated);reload.attachEconomy(econ(),isolated,true);assert.equal(reload.units[1].hp,0);now+=plan.respawnMs;combat.hero.x=-4;combat.step();assert(combat.events.some(e=>e.type==='spawn'&&e.unit===1));
 results.push({kind,map:map.id,spawn:u.origin,connectedCells:queue.length,walkTicks:ticks,hitDelay:400,reward:death.reward,reloadCooldown:true,respawn:true});
}
const desert=read('assets/resources/data/maps/lost-desert.json'),old=read(`reports/${rev}/before/assets/resources/data/maps/lost-desert.json`);assert.deepEqual(desert,{...old,blackMaggotSpawns:[]});assert(!new Battle(data,desert).units.some(u=>u.kind==='blackMaggot'));
assert.equal(new Battle(data,read('assets/resources/data/maps/centipede-cave.json')).units.filter(u=>u.kind==='blackMaggot').length,1);
fs.writeFileSync(path.join(root,'reports',rev,'logic-validation.json'),JSON.stringify({passed:true,results,desertMaggotRemovedOnly:true,caveMaggotRetained:true},null,2));console.log('PASS placement paths, actual movement, attacks, B3/normal reward receipts, saved cooldowns and respawn; desert-only removal.',results.map(x=>({kind:x.kind,ticks:x.walkTicks})));

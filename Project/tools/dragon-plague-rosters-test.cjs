const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS}=require('../assets/scripts/MonsterConfig.ts');
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts'),{loadRig,C,meshes}=require('./monster-hurt-build.cjs');
const root=path.resolve(__dirname,'..'),rev='dragon-plague-rosters-20261105',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const data=read('assets/resources/data/original.json'),config=read('assets/resources/data/economy-config.json'),catalog=read('assets/resources/data/backpack-catalog.json').items,stones=read('assets/resources/data/recovery-stones.json').items;
const expected={noviceCamp:['chicken','chicken','deer','deer','redSnake','redSnake','sheep','sheep'],centipedeCave:['blackMaggot','giantWorm','centipede','evilCentipede','scorpionSnake'],lostDesert:['redBoar','blackBoar','whiteBoar','blackMaggot'],scorchingCanyon:['fireDragonGod'],mengzhong:[],demonDragonWasteland:['demonDragonBladesman','magicDragonLord'],plagueLand:['zumaGuardian','zumaStatue'],womaTemple:['womaLeader']};
const results={rosters:{},navigation:[],combat:[],sourceAnimations:[]};
for(const e of read('assets/resources/data/map-catalog.json').maps){
 const map=read('assets/resources/'+e.resource+'.json'),b=new Battle(data,map);
 const kinds=b.units.slice(1).map(u=>u.kind).sort();
 // Other chats may add their own approved creatures; verify this task's placements exactly.
 if(['plagueLand','demonDragonWasteland'].includes(e.id))for(const kind of expected[e.id])assert.equal(kinds.filter(x=>x===kind).length,1);
 assert(e.id==='demonDragonWasteland'||!kinds.includes('magicDragonLord'));results.rosters[e.id]=kinds;
 if(['plagueLand','demonDragonWasteland'].includes(e.id)){
  assert.equal(e.mode,'field');assert.equal(map.safeZone,false);
  const g=map.collisionGrid,cell=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth),point=i=>({x:g.originX+(i%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(i/g.columns)+.5)*g.cellHeight});
  const queue=[cell(map.heroSpawn)],parent=new Map([[queue[0],-1]]),safe=new Map();
  for(let j=0;j<queue.length;j++){const i=queue[j];for(const n of [i-1,i+1,i-g.columns,i+g.columns]){
   if(n<0||n>=g.rows*g.columns||Math.abs(n%g.columns-i%g.columns)>1||parent.has(n))continue;
   if(!safe.has(n)){const p=point(n);safe.set(n,b.canOccupy(p.x,p.y,.65));}if(!safe.get(n))continue;parent.set(n,i);queue.push(n);
  }}
  for(const u of b.units)assert(parent.has(cell(u)),'Unreachable '+u.kind);
  // Walk the hero over the actual collision grid to every authored spawn.
  for(const u of b.units.slice(1).filter(u=>expected[e.id].includes(u.kind))){
   const route=[];for(let n=cell(u);parent.get(n)!==-1;n=parent.get(n))route.push(point(n));route.reverse();
   const walk=new Battle(data,map);walk.units=walk.units.slice(0,1);for(const a of walk.units){a.alert=a.chase=0;a.searchTimer=1e9;}let ticks=0;
   for(const p of route){let limit=100;while(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)>.21&&limit--){walk.input={x:p.x-walk.hero.x,y:p.y-walk.hero.y};walk.step();ticks++;}assert(limit>0,'Blocked walking to '+u.kind);}
   assert(Math.hypot(walk.hero.x-u.x,walk.hero.y-u.y)<1);results.navigation.push({map:e.id,kind:u.kind,connectedCells:queue.length,routeCells:route.length,actualMovementTicks:ticks});
  }
 }else if(e.mode==='safe')assert.equal(b.enemyCount,0);
}
for(const [kind,mapId,delay,bossId] of [['zumaGuardian','plagueLand',500,null],['zumaStatue','plagueLand',400,null],['magicDragonLord','demonDragonWasteland',400,'B5']]){
 const map={id:mapId,width:26,height:26,heroSpawn:{x:0,y:0},wolfSpawns:[],[kind+'Spawns']:[{x:1,y:0}],obstacles:[],seed:123};
 const b=new Battle(data,map);b.hero.hp=b.hero.maxHp=100000;b.hero.alert=b.hero.chase=0;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.units[1].target=0;b.units[1].alert=100;
 const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.splice(0));}
 const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1);assert(attack&&hit);assert.equal(hit.time-attack.time,delay);
 let now=Date.parse('2026-11-05T03:00:00Z'),raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v;}};
 const econ=()=>new EconomyStore(config,catalog,stones,storage,{},'qa',()=>now),store=econ();
 const plan=store.rewardPlan(mapId,kind);assert.equal(plan.boss?.id||null,bossId);
 if(bossId)assert.equal(store.rewardPlan('scorchingCanyon',kind).boss,undefined);
 b.restart();b.attachEconomy(store,map,true);b.hero.hp=b.hero.maxHp=100000;b.hero.attrs[3]=1000;b.attackRange=[1000,1000];
 let death;for(let i=0;i<100&&!death;i++){b.step();death=b.events.find(e=>e.type==='death'&&e.unit===1);}
 assert(death?.reward,'Actual kill receipt missing');assert.equal(death.reward.boss,!!bossId);assert.equal(death.reward.respawnMs,plan.respawnMs);
 const restored=new Battle(data,map);restored.attachEconomy(econ(),map,true);assert.equal(restored.units[1].hp,0,'Reload bypassed cooldown');
 now+=plan.respawnMs;b.time=death.time+plan.respawnMs;b.hero.x=-4;b.step();assert(b.events.some(e=>e.type==='spawn'&&e.unit===1));
 results.combat.push({kind,hitDelay:delay,unitId:MONSTERS[kind].unitId,reward:death.reward,reloadCooldownPreserved:true});
}
for(const [kind,slug,base] of [['zumaGuardian','zuma-guardian','ZumaGuardian'],['zumaStatue','zuma-statue','ZumaStatue']]){
 const option=read('assets/resources/data/monster-catalog.json').monsters.find(m=>m.id===kind),forward=option.skeleton.includes('zuma-statue-forward');const rig=loadRig(path.join(root,'assets/resources',option.skeleton+'Pixels'));assert.equal(rig.animations.length,forward?5:8);assert.equal(!!rig.findAnimation('hurt'),forward);
 let poses=0,vertices=0,mirrorError=0;
 for(const a of rig.animations)for(let i=0;i<=Math.ceil(a.duration*30);i++){
  const sk=C.sample(rig,a.name,a.duration*i/Math.ceil(a.duration*30)),before=meshes(sk);sk.scaleX=-1;sk.updateWorldTransform();const after=meshes(sk);
  assert.equal(before.length,after.length);for(let n=0;n<before.length;n++)for(let j=0;j<before[n].vertices.length;j++){
   const x=before[n].vertices[j],y=after[n].vertices[j];assert(Number.isFinite(x)&&Number.isFinite(y));mirrorError=Math.max(mirrorError,Math.abs(x*(j%2?1:-1)-y));vertices++;
  }poses+=2;
 }
 assert(mirrorError<.005);results.sourceAnimations.push({kind,bones:rig.bones.length,slots:rig.slots.length,clips:rig.animations.map(a=>({name:a.name,duration:a.duration})),poses,vertices,mirrorError});
}
fs.writeFileSync(path.join(root,'reports',rev,'logic-validation.json'),JSON.stringify({passed:true,...results},null,2));
console.log('PASS rosters, actual collision-grid walking, original attack timing, current economy/death/persistent cooldown/respawn, all currently registered clips and mirrors',JSON.stringify(results.navigation));

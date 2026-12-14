// Evaluated only through CUA CDP against this project's test=1 page.
(async()=>{
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 await new Promise((resolve,reject)=>{const end=performance.now()+25000;function ready(){if(window.__demoReady&&window.__project?.game?.economyReady)resolve();else if(performance.now()>end)reject(Error('Load timeout'));else requestAnimationFrame(ready)}ready()});
 const g=__project.game,b=g.battle;g.enabled=false;g.pauseController.set('statue-qa',true);
 const originalStorage=JSON.stringify(Object.entries(localStorage).sort());
 // Exercise the real economy and battle pipeline with an in-memory save and clock.
 const oldStore=g.economy,seed=oldStore.snapshot;seed.spawns={};let raw=JSON.stringify(seed),clock=Math.max(Date.now(),seed.lastClock);
 const memory={getItem:()=>raw,setItem:(k,v)=>raw=v};
 const store=new oldStore.constructor(oldStore.config,oldStore.catalog,oldStore.stones,memory,{},'statue-qa-memory',()=>clock);
 g.economy=store;b.attachEconomy(store,g.baseMap,true);
 let u=b.units.find(u=>u.kind==='zumaStatue'),v=g.actors.get(u.id),s=v.skeleton;
 assert(g.map.id==='plagueLand','Wrong map');assert(b.units.filter(u=>u.kind==='zumaStatue').length===1,'Statue count');assert(b.units.filter(u=>u.kind==='zumaGuardian').length===1,'Guardian count');
 assert(s.skeletonData.getRuntimeData().bones.length===16,'Wrong skeleton');
 const sample=(clip,t,facing)=>{u.facing=facing;g.face(u,v);s.paused=false;s.clearTracks();s.setToSetupPose();v.animation='';g.play(u,clip,false);const e=s.getCurrent(0),rate=e.timeScale;e.timeScale=1;s.updateAnimation(t);s.paused=true;return{clip:e.animation.name,t,facing,scaleX:v.body.scale.x,rate}};
 const poses=[];for(const [clip,t]of [['idle',.4],['move',.2],['move',.75],['attack',.3],['attack',.54],['hurt',.12],['die',1.35]])for(const facing of [1,-1]){const p=sample(clip,t,facing);assert(p.clip===clip,'Missing clip');assert(Math.sign(p.scaleX)===facing,'Wrong facing');poses.push(p)}
 const attack=sample('attack',0,1);assert(Math.abs(attack.rate-1.35)<1e-6,'Attack rate');
 s.paused=false;u.state='run';v.hitAge=0;g.updateWorld(.01);assert(v.animation==='move','Chase clip');u.state='return';g.updateWorld(.01);assert(v.animation==='move','Return clip');
 u.state='idle';b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();assert(v.animation==='hurt','Hurt missing');for(let i=0;i<10;i++){s.updateAnimation(.05);g.updateWorld(.05)}assert(v.animation==='idle','Hurt recovery');
 const rewards=[],deaths=[],spawns=[];let drops=0,expectedDrops=0;const spawnItem=g.equipmentDrops.spawn.bind(g.equipmentDrops);g.equipmentDrops.spawn=(...args)=>{drops++;return spawnItem(...args)};
 const opacity=[];
 for(let cycle=0;cycle<2;cycle++){
  u=b.units.find(u=>u.kind==='zumaStatue');v=g.actors.get(u.id);s=v.skeleton;assert(u.hp>0,'Not alive');b.events=[];
  b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:1000000}},u,{dmg:10000});
  const death=b.events.find(e=>e.type==='death'&&e.unit===u.id);assert(death?.reward,'Reward receipt missing');rewards.push(death.reward);expectedDrops+=death.reward.items.length;deaths.push(b.time);g.consumeEvents();assert(v.animation==='die','Death clip');
  s.paused=false;s.updateAnimation(1.35);g.updateWorld(1.35);const held=v.root.getComponent('cc.UIOpacity').opacity;assert(held===255,'Death fades before full motion');g.updateWorld(.86);const faded=v.root.getComponent('cc.UIOpacity').opacity;assert(faded===0,'Death never fades');opacity.push({held,faded});
  if(cycle===0){clock+=death.reward.respawnMs;b.step();const spawned=b.events.find(e=>e.type==='spawn'&&e.unit===u.id);assert(spawned,'No respawn');g.consumeEvents();spawns.push({at:b.time,elapsedWall:death.reward.respawnMs});assert(b.units[u.id].hp>0,'Respawn HP');assert(g.actors.get(u.id).animation==='idle','Respawn animation');}
 }
 assert(drops===expectedDrops,'Drop dispatch count');assert(JSON.stringify(Object.entries(localStorage).sort())===originalStorage,'QA changed persistent storage');
 const result={passed:true,map:g.map.id,spawn:u.origin,roster:b.units.slice(1).map(u=>u.kind),poses,attackRate:attack.rate,contactSeconds:.54/attack.rate,hurtRecovery:true,chaseAndReturn:'move',deaths,spawns,rewards,opacity,drops,expectedDrops,persistentStorageUnchanged:true,viewport:[innerWidth,innerHeight,devicePixelRatio]};window.__statueQA=result;return result;
})()

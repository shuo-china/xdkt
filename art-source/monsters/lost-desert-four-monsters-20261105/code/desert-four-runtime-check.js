// Evaluated only in the temporary local QA page through the browser's CDP capability.
(async()=>{
 const g=window.__project.game,check=(v,m)=>{if(!v)throw Error(m)},results=[];
 g.enabled=false;g.paused=false;
 const kinds=['redBoar','blackBoar','whiteBoar','blackMaggot'];
 check(g.battle.units.length===5,'default count');
 for(const kind of kinds){
  g.restart();g.enabled=false;const b=g.battle,target=b.units.find(u=>u.kind===kind),fx=g.equipmentDrops;check(target,'missing '+kind);
  const actor=g.actors.get(target.id),clips=['idle',kind!=='blackMaggot'?'run':'walk','attack',...(kind!=='blackMaggot'?[]:['hurt']),'die'];
  for(const n of clips)check(actor.skeleton.findAnimation(n),'clip '+kind+'/'+n);
  check(!actor.skeleton.premultipliedAlpha,'alpha');check(actor.body.scale.x===g.actors.get(0).body.scale.x,'density');
  b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];let deathVisual=false;const deaths=[],spawns=[];
  for(let i=0;i<500&&deaths.length<2;i++){
   const u=b.units[target.id];b.hero.x=u.hp>0?u.x-1:u.origin.x-4;b.hero.y=u.y;b.hero.target=u.id;
   b.step();for(const e of b.events){if(e.type==='death'&&e.unit===u.id)deaths.push(b.time);if(e.type==='spawn'&&e.unit===u.id)spawns.push(b.time);}
   g.consumeEvents();g.updateWorld(.05);fx.update(.05,false);deathVisual||=g.actors.get(u.id).animation==='die';
  }
  check(deaths.length===2&&spawns[0]-deaths[0]===5000,'life '+kind);check(deathVisual,'death visual '+kind);
  for(let i=0;i<50;i++)fx.update(.05,false);check(fx.pickups.length>=2,'loot '+kind);
  const loot=fx.pickups.length;
  g.restart();g.enabled=false;const t=g.battle.units.find(u=>u.kind===kind),a=g.actors.get(t.id);t.state='idle';g.battle.events.push({type:'hit',unit:0,target:t.id,amount:1,critical:false});g.consumeEvents();
  const hurt=a.animation;check(kind!=='blackMaggot'?a.hitAge>0:hurt==='hurt','hurt '+kind);
  if(kind==='blackMaggot'){g.updateWorld(.4);check(a.skeleton.getCurrent(0)?.animation.name==='hurt','truncated hurt');g.updateWorld(.2);check(a.skeleton.getCurrent(0)?.animation.name==='idle','hurt recovery');}
  g.play(t,'attack',false);const attackSpeed=a.skeleton.getCurrent(0).timeScale;check(Math.abs(attackSpeed-(kind!=='blackMaggot'?4/3:1))<1e-6,'attack rate');
  results.push({kind,clips,deaths,spawns,loot,hurt,attackSpeed});
 }
 g.restart();g.enabled=false;
 check(JSON.stringify(window.__desertStorage)===JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('project.')).map(k=>[k,localStorage.getItem(k)]))),'persistent state changed');
 return JSON.stringify({passed:true,results,storageUnchanged:true});
})()

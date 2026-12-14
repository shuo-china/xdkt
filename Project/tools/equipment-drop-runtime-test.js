/* Run through the browser's developer capability on the compiled Project. */
window.runEquipmentDropChecks=async function(){
 const g=window.__project.game,fx=g.equipmentDrops,store=window.__project.store,items=store.items;
 const assert=(v,m)=>{if(!v)throw Error(m);},close=(a,b)=>Math.abs(a-b)<1e-5;
 const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const report={items:[],tiers:{},errors:[]},originalAttackRange=[...g.battle.attackRange];
 window.__project.closeDebug();g.pauseController.set('loot-test',true);fx.clear();
 try{
  await g.popups.open('equipment');await frame();
  for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
   g.popups.setCategory(kind);const list=items.filter(i=>i.kind===kind);
   for(let i=0;i<list.length;i++){
    const item=list[i];g.popups.grid.setOffset(Math.floor(i/5)*126);
    const cell=g.popups.grid.cells.find(c=>c.root.active&&c.item?.id===item.id);assert(cell,'Missing inventory cell '+item.id);
    const n=cell.root.getChildByName('EquipmentIcon'),slot=n.getComponent('cc.UITransform'),d=fx.preview(item.id,true);d.age=.65;fx.draw(d);
    const t=d.icon.getComponent('cc.UITransform');
    const density=(item.kind==='weapon'?.46:.38)*(item.dropIconScale??1),slotDensity=112/(item.iconCanvasSize??400);
    assert(close(t.width,item.width*density)&&close(t.height,item.height*density)&&close(slot.width,item.width*slotDensity)&&close(slot.height,item.height*slotDensity)&&close(n.angle,d.icon.angle),'Scaled drop / unchanged slot geometry '+item.id);
    assert(close(d.icon.position.x-n.position.x/slotDensity*density,10+1.5104895104895104)&&close(d.icon.position.y-((n.position.y+2)/slotDensity*density),31+5.387755102040816),'Optical registration '+item.id);
    assert(n.getComponent('cc.Sprite').spriteFrame===d.icon.getComponent('cc.Sprite').spriteFrame,'Project icon identity '+item.id);
    const special=['名器','王者','天龙'].includes(item.tier);
    assert(!!d.column===special,'FX tier '+item.id);
    if(!special)assert(!d.field&&!d.burst&&!d.flow&&d.particles.length===0&&!d.root.getChildByName('LootEffects'),'Plain tier has effect nodes');
    else{
     assert(close(d.column.node.parent.scale.x,.82),'Demo effect scale');
     assert(d.column.node.active&&d.particles.length>0&&d.particles.length<=18,'Live pillar '+item.id);
     const tint=d.column.sprite.color;assert(item.tier==='名器'?tint.r===217&&tint.b===255:tint.r===255&&tint.g===255,'Pillar tint');
     d.age=1;fx.draw(d);const y=d.particles[0].node.position.y;d.age=1.1;fx.draw(d);assert(d.particles[0].node.position.y>y,'Independent particle rise');
     d.age=31;fx.draw(d);assert(d.particles.some(p=>p.node.active)&&d.particles.length<=18,'Sustained emission');
    }
    report.tiers[item.tier]=(report.tiers[item.tier]||0)+1;report.items.push({id:item.id,tier:item.tier,width:t.width,height:t.height,effect:special});
    fx.closePreview();
   }
  }
  g.popups.close();fx.clear();
  const gold=items.find(i=>i.tier==='王者'),plain=items.find(i=>i.tier==='入门'),point={x:0,y:0};
  const frozen=fx.spawn(gold.id,point),age=frozen.age;fx.update(.2,true);assert(frozen.age===age,'Paused normal drop advanced');
  fx.update(.5,false);assert(frozen.tag.active,'Ground nameplate missing');fx.update(1.2,false);assert(frozen.burst.node.active,'Pickup flash absent');fx.update(.5,false);assert(!fx.active.length&&fx.pickups.length===1,'Auto pickup failed');
  fx.preview(gold.id,false);fx.update(2.3,true);assert(!fx.active.length&&fx.pickups.length===1,'Preview changed pickup history');
  const disposed=[];for(let i=0;i<30;i++)disposed.push(fx.spawn(gold.id,point,true));assert(fx.active.length===24,'Drop cap exceeded');
  fx.clear();await frame();assert(disposed.every(d=>!d.root.isValid&&!d.tag.isValid&&!d.flow.isValid),'Drop resources retained');
  fx.enemySpawned(10);fx.enemyDied(10,point);fx.enemyDied(10,point);assert(fx.active.length===1,'Duplicate death');
  fx.enemySpawned(10);fx.enemyDied(10,point);assert(fx.active.length===2,'Same-ID respawn failed');
  g.restart();assert(fx.active.length===0&&fx.pickups.length===0,'Restart did not clear');
  const b=g.battle,target=b.units.find(u=>u.kind!=='hero'),deaths=[];b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];
  for(let i=0;i<2400&&deaths.length<2;i++){
   const live=b.units[target.id];
   if(live.hp>0){live.hp=1;b.hero.target=live.id;b.hero.x=live.x-1;b.hero.y=live.y;}else{b.hero.x=live.origin.x-4;b.hero.y=live.origin.y;}
   b.step();const death=b.events.some(e=>e.type==='death'&&e.unit===target.id);
   g.consumeEvents();
   if(death){const d=fx.active[fx.active.length-1];assert(d,'Actual kill produced no drop');deaths.push({unit:target.id,time:b.time,item:d.item.id});}
   fx.update(.05,false);
  }
  assert(deaths.length===2,'Could not verify two actual kills across respawn '+JSON.stringify({deaths,time:b.time}));report.actualDeaths=deaths;
  report.lifecycle={pause:true,pickup:true,previewNoRewards:true,cap:24,particleCap:18,disposal:true,restart:true,respawn:true};
  report.viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio};return report;
 }finally{g.popups.close();g.battle.attackRange=originalAttackRange;g.restart();g.pauseController.set('loot-test',false);}
};

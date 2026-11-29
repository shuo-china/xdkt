const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/demon-dragon-bladesman-installed-20261105');
const entry='http://127.0.0.1:9400/?test=1&map=demonDragonWasteland&monster=mixed';
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   await page.goto(entry);await page.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
   const loaded=await page.evaluate(()=>{const g=window.__project.game,u=g.battle.units[1],v=g.actors.get(u.id);return{map:g.map.id,hero:g.map.heroSpawn,enemyCount:g.battle.enemyCount,kind:u.kind,label:v.label.string,pma:v.skeleton.premultipliedAlpha,scale:v.body.scale.y,pixels:g.monsterPixels.demonDragonBladesman,clips:v.skeleton.skeletonData.getRuntimeData().animations.map(a=>({name:a.name,duration:a.duration}))};});
   assert.equal(loaded.map,'demonDragonWasteland');assert.equal(loaded.enemyCount,1);assert.equal(loaded.kind,'demonDragonBladesman');assert.equal(loaded.label,'魔龙刀兵');assert.equal(loaded.pma,false);assert.equal(loaded.pixels.height,437);assert.equal(loaded.clips.length,7);assert(Math.abs(loaded.scale-768/3250)<1e-6);
   await page.screenshot({path:path.join(report,`${channel}-${width}-entrance.png`)});
   await page.evaluate(()=>{const b=window.__project.game.battle;b.hero.searchTimer=1e9;b.hero.alert=0;b.units[1].searchTimer=1e9;b.units[1].alert=0;});
   const start=await page.evaluate(()=>window.__project.game.battle.hero.x);await page.keyboard.down('ArrowRight');await page.waitForTimeout(900);await page.keyboard.up('ArrowRight');
   const moved=await page.evaluate(()=>window.__project.game.battle.hero.x);assert(moved>start+.2,`keyboard movement ${start} ${moved}`);
   await page.screenshot({path:path.join(report,`${channel}-${width}-scene.png`)});
   await page.getByRole('button',{name:'调试',exact:true}).click();await page.getByLabel('怪物阵容',{exact:true}).selectOption('demonDragonBladesman');
   await page.waitForFunction(()=>window.__project.game.monsterId==='demonDragonBladesman'&&!window.__project.game.monsterPending);await page.getByRole('button',{name:'调试',exact:true}).click();
   await page.evaluate(()=>{const g=window.__project.game;g.enabled=false;g.pauseController.set('bladesman-qa',true);g.__qaUnit=g.battle.units[1];g.frameMonsterPreview(g.__qaUnit);for(const[id,v]of g.actors)v.root.active=id===g.__qaUnit.id;});
   const phases=[['idle',.2],['walk',.24],['run',.1],['attack',.266],['attack',.4],['attack',.533],['skill0',.65],['stun',.5],['die',.8],['die',1.65]],poses=[];
   for(const facing of [1,-1])for(const [clip,time]of phases){
    const pose=await page.evaluate(({clip,time,facing})=>{const g=window.__project.game,u=g.__qaUnit,v=g.actors.get(u.id),s=v.skeleton;u.facing=facing;g.face(u,v);g.frameMonsterPreview(u);s.paused=false;s.clearTracks();s.setToSetupPose();v.animation='';g.play(u,clip,false);s.updateAnimation(time);s.paused=true;return{animation:s.getCurrent(0).animation.name,scaleX:v.body.scale.x,timeScale:s.getCurrent(0).timeScale,drawSlots:s._skeleton.drawOrder.length,trackTime:s.getCurrent(0).trackTime};},{clip,time,facing});
    assert.equal(pose.animation,clip);assert.equal(Math.sign(pose.scaleX),facing);assert.equal(pose.drawSlots,15);assert.equal(pose.timeScale,1);poses.push({clip,time,facing,...pose});
    if(facing===1||clip==='attack')await page.screenshot({path:path.join(report,`${channel}-${width}-${clip}-${time.toFixed(3)}-${facing}.png`)});
   }
   const mechanics=await page.evaluate(()=>{
    const g=window.__project.game,b=g.battle,u=g.__qaUnit,v=g.actors.get(u.id),storage=JSON.stringify(Object.entries(localStorage).sort());
    u.state='idle';u.hp=u.maxHp;v.animation='';g.play(u,'idle',true);b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const hurt={animation:v.animation,hitAge:v.hitAge};g.updateWorld(.05);const hitTint={r:v.skeleton.color.r,g:v.skeleton.color.g,b:v.skeleton.color.b};g.updateWorld(.2);const recovered={animation:v.animation,hitAge:v.hitAge,r:v.skeleton.color.r,g:v.skeleton.color.g,b:v.skeleton.color.b};
    for(const k of Object.keys(b.map))if(k.endsWith('Spawns'))b.map[k]=[];
    b.map.demonDragonBladesmanSpawns=[{x:1,y:0}];b.map.heroSpawn={x:0,y:0};b.map.collisionGrid=undefined;b.map.obstacles=[];b.map.width=b.map.height=26;g.restart();
    b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[],deathClips=[];let drops=0;const originalDrop=g.equipmentDrops.enemyDied.bind(g.equipmentDrops);g.equipmentDrops.enemyDied=(...args)=>{drops++;return originalDrop(...args);};
    for(let i=0;i<500&&deaths.length<2;i++){const enemy=b.units[1];b.hero.x=enemy.hp>0?enemy.x-1:enemy.origin.x-4;b.hero.y=enemy.y;b.hero.target=1;b.step();const ev=b.events.map(e=>({...e}));g.consumeEvents();for(const e of ev){if(e.type==='death'&&e.unit===1){deaths.push(b.time);deathClips.push(g.actors.get(1).animation);}if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}}
    const actor=g.actors.get(1);actor.deathAge=0;g.updateWorld(1.8333334);const atEnd=actor.root.getComponent('cc.UIOpacity').opacity;g.updateWorld(.35);const halfway=actor.root.getComponent('cc.UIOpacity').opacity;g.updateWorld(.35);const faded=actor.root.getComponent('cc.UIOpacity').opacity;
    return{hurt,hitTint,recovered,deaths,spawns,deathClips,drops,atEnd,halfway,faded,storageUnchanged:storage===JSON.stringify(Object.entries(localStorage).sort())};
   });
   assert.equal(mechanics.hurt.animation,'idle');assert.equal(mechanics.hurt.hitAge,.12);assert.equal(mechanics.hitTint.g,170);assert.equal(mechanics.recovered.g,255);assert.equal(mechanics.recovered.hitAge,0);assert.equal(mechanics.deaths.length,2);assert.equal(mechanics.spawns[0]-mechanics.deaths[0],5000);assert.deepEqual(mechanics.deathClips,['die','die']);assert.equal(mechanics.drops,2);assert(mechanics.storageUnchanged);assert(Math.abs(mechanics.atEnd-255)<.001);assert(Math.abs(mechanics.halfway-127.5)<.001);assert(mechanics.faded<.001);
   await page.goto(entry);await page.waitForFunction(()=>window.__demoReady);assert.equal(await page.evaluate(()=>window.__project.game.battle.units.filter(u=>u.kind==='demonDragonBladesman').length),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto('http://127.0.0.1:9400/?test=1&map=mengzhong');await page.waitForFunction(()=>window.__demoReady);assert.equal(await page.evaluate(()=>window.__project.game.battle.enemyCount),0);
   assert.deepEqual(errors,[]);results.push({channel,width,height,loaded,movement:moved-start,poses,mechanics,errors,warnings});await page.close();console.log('PASS',channel,width,'seven clips, mirrors, flash, death/drop/respawn, reload, safe town');
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:true,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});

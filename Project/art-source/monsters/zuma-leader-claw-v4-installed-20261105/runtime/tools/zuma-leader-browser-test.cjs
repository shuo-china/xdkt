const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/zuma-leader-claw-v4-installed-20261105');
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   await page.goto('http://127.0.0.1:9400/?test=1&map=noviceCamp&monster=mixed');await page.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
   await page.getByRole('button',{name:'调试',exact:true}).click();
   await page.getByLabel('怪物阵容',{exact:true}).selectOption('zumaLeader');await page.waitForFunction(()=>window.__project.game.monsterId==='zumaLeader'&&!window.__project.game.monsterPending);
   const loaded=await page.evaluate(()=>{const g=window.__project.game,units=g.battle.units.slice(1),v=g.actors.get(units[0].id);return {kinds:units.map(u=>u.kind),label:v.label.string,pma:v.skeleton.premultipliedAlpha,scale:v.body.scale.y,height:g.monsterPixels.zumaLeader.height,clips:v.skeleton.skeletonData.getRuntimeData().animations.map(a=>({name:a.name,duration:a.duration}))};});
   assert(loaded.kinds.length&&loaded.kinds.every(k=>k==='zumaLeader'));assert.equal(loaded.label,'祖玛教主');assert.equal(loaded.pma,false);assert.equal(loaded.height,500);
   await page.getByRole('button',{name:'调试',exact:true}).click();
   await page.evaluate(()=>{const g=window.__project.game;g.enabled=false;g.pauseController.set('zuma-qa',true);g.__qaUnit=g.battle.units[1];g.frameMonsterPreview(g.__qaUnit);for(const [id,v]of g.actors)v.root.active=id===g.__qaUnit.id;});
   const phases=[['idle',.2],['walk',.24],['attack',.35],['attack',.45],['hurt',.1]];
   for(const [clip,time]of phases){
    const pose=await page.evaluate(({clip,time})=>{const g=window.__project.game,u=g.__qaUnit,v=g.actors.get(u.id),s=v.skeleton;s.paused=false;s.clearTracks();s.setToSetupPose();g.play(u,clip,false);s.updateAnimation(time);s.paused=true;const a=s.findSlot('body').getAttachment();return {attachment:a.name,animation:s.getCurrent(0).animation.name};},{clip,time});
    assert.equal(pose.animation,clip);assert(pose.attachment);await page.waitForTimeout(50);
    await page.screenshot({path:path.join(report,`${channel}-${width}-${clip}-${time}.png`)});
   }
   const mechanics=await page.evaluate(()=>{
    const g=window.__project.game,b=g.battle,u=g.__qaUnit,v=g.actors.get(u.id),storage=JSON.stringify(Object.entries(localStorage).sort());
    u.state='idle';u.hp=u.maxHp;b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const hurt=v.animation;
    v.skeleton.paused=false;v.skeleton.updateAnimation(.25);g.updateWorld(.25);v.skeleton.paused=true;const recovered=v.animation;
    // Real Battle death/respawn events drive the installed render/drop handlers.
    for(const k of Object.keys(b.map))if(k.endsWith('Spawns'))b.map[k]=[];
    b.map.zumaLeaderSpawns=[{x:1,y:0}];b.map.heroSpawn={x:0,y:0};b.map.collisionGrid=undefined;b.map.obstacles=[];b.map.width=b.map.height=26;g.restart();
    b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[],deathClips=[];
    for(let i=0;i<500&&deaths.length<2;i++){
     const enemy=b.units[1];b.hero.x=enemy.hp>0?enemy.x-1:enemy.origin.x-4;b.hero.y=enemy.y;b.hero.target=1;b.step();
     const ev=b.events.map(e=>({...e}));g.consumeEvents();
     for(const e of ev){if(e.type==='death'&&e.unit===1){deaths.push(b.time);deathClips.push(g.actors.get(1).animation);}if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}
    }
    return {hurt,recovered,deaths,spawns,deathClips,storageUnchanged:storage===JSON.stringify(Object.entries(localStorage).sort())};
   });
   assert.equal(mechanics.hurt,'hurt');assert.equal(mechanics.recovered,'idle');assert.equal(mechanics.deaths.length,2);assert.equal(mechanics.spawns[0]-mechanics.deaths[0],5000);assert.deepEqual(mechanics.deathClips,['die','die']);assert(mechanics.storageUnchanged);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto('http://127.0.0.1:9400/?test=1&map=noviceCamp&monster=mixed');await page.waitForFunction(()=>window.__demoReady);assert(!await page.evaluate(()=>window.__project.game.battle.units.some(u=>u.kind==='zumaLeader')));
   assert.deepEqual(errors,[]);results.push({channel,width,height,loaded,mechanics,errors,warnings});await page.close();
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:true,results},null,2));console.log('PASS Chrome/Edge desktop/390/320: native selection, compiled poses, hurt recovery, death/respawn events, storage and reload.',results.map(x=>({browser:x.channel,width:x.width,warnings:x.warnings.length})));
})().catch(e=>{console.error(e);process.exitCode=1});

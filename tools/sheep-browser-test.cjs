const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{chromium}=require('@playwright/test');
const report=path.resolve(__dirname,'../reports/sheep-installed-20261103');fs.mkdirSync(report,{recursive:true});
(async()=>{const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  for(const [width,height]of [[1280,900],[390,844],[320,568]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await page.goto((process.env.SHEEP_TEST_URL||'http://127.0.0.1:9473')+'/?test=1&monster=mixed');await page.waitForFunction(()=>window.__demoReady);
   const initial=await page.evaluate(()=>window.__project.game.battle.units.map(u=>u.kind));assert(!initial.includes('sheep'));
   await page.getByRole('button',{name:'调试',exact:true}).click();const select=page.locator('select').filter({has:page.locator('option[value="sheep"]')});await select.selectOption('sheep');
   await page.waitForFunction(()=>window.__project.game.monsterId==='sheep');
   const data=await page.evaluate(async()=>{
    const g=window.__project.game;window.__project.closeDebug();g.enabled=false;g.paused=false;
    const enemies=g.battle.units.filter(u=>u.kind!=='hero');if(!enemies.length||enemies.some(u=>u.kind!=='sheep'))throw Error('roster');
    const actor=g.actors.get(enemies[0].id),s=actor.skeleton;
    if(Math.sign(actor.body.scale.x)!==enemies[0].facing)throw Error('Sheep faces away from travel');
    if(s.findAnimation('run'))throw Error('Sheep must have only five actions');
    const clips=['idle','walk','attack','hurt','die'].map(name=>{const a=s.findAnimation(name);if(!a)throw Error('clip '+name);return {name,duration:a.duration}});
    for(const v of g.actors.values())v.skeleton.paused=true;
    return {count:enemies.length,clips,scale:actor.body.scale.x,pma:s.premultipliedAlpha};
   });assert.equal(data.count,initial.length-1);assert.equal(data.pma,false);
   for(const clip of data.clips){
    await page.evaluate(({name,duration})=>{const g=window.__project.game;for(const u of g.battle.units.filter(u=>u.kind==='sheep')){const s=g.actors.get(u.id).skeleton;s.paused=false;s.setAnimation(0,name,false);s.updateAnimation(duration*.5);s.paused=true;}},clip);
    await page.waitForTimeout(100);await page.screenshot({path:path.join(report,`${channel}-${width}-${clip.name}.png`)});
   }
   const life=await page.evaluate(()=>{
    const g=window.__project.game;g.restart();g.enabled=false;const b=g.battle,target=b.units.find(u=>u.kind==='sheep'),fx=g.equipmentDrops,events=[];
    b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];let hurt=false,death=false,spawn=false;
    for(let i=0;i<1000&&events.filter(e=>e.type==='death').length<2;i++){
     const live=b.units[target.id];if(live.hp>0){b.hero.target=live.id;b.hero.x=live.x-1;b.hero.y=live.y;}else{b.hero.x=live.origin.x-4;b.hero.y=live.origin.y;}
     b.step();for(const e of b.events)if((e.type==='death'||e.type==='spawn')&&e.unit===target.id)events.push({type:e.type,time:b.time});
     g.consumeEvents();g.updateWorld(.05);fx.update(.05,false);death||=g.actors.get(target.id).animation==='die';spawn||=events.some(e=>e.type==='spawn');
    }
    if(events.filter(e=>e.type==='death').length!==2||!spawn||!death)throw Error('death/respawn '+JSON.stringify(events));
    for(let i=0;i<30;i++)fx.update(.05,false);if(fx.pickups.length<2)throw Error('loot');
    // Route a nonlethal combat hit through the actual event consumer.
    g.restart();const t=g.battle.units.find(u=>u.kind==='sheep');t.state='idle';g.battle.events.push({type:'hit',unit:0,target:t.id,amount:1,critical:false});g.consumeEvents();hurt=g.actors.get(t.id).animation==='hurt';if(!hurt)throw Error('hurt clip not wired');
    g.updateWorld(.3);if(g.actors.get(t.id).skeleton.getCurrent(0)?.animation.name!=='hurt')throw Error('hurt truncated');g.updateWorld(.11);if(g.actors.get(t.id).skeleton.getCurrent(0)?.animation.name!=='idle')throw Error('hurt recovery');
    g.restart();g.enabled=true;return {events,loot:true,hurt};
   });
   await page.reload();await page.waitForFunction(()=>window.__demoReady);assert.equal(await page.evaluate(()=>window.__project.game.monsterId),'sheep');
   await page.evaluate(()=>{window.__project.game.paused=true;for(const v of window.__project.game.actors.values())v.skeleton.paused=true;});
   await page.screenshot({path:path.join(report,`${channel}-${width}-game.png`)});assert.deepEqual(errors,[]);
   results.push({channel,width,height,...data,...life,errors});await context.close();console.log('PASS',channel,width);
  }await browser.close();
 }fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exit(1)});

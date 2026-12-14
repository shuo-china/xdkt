const {chromium}=require('playwright');
const fs=require('node:fs'), assert=require('node:assert/strict'), path=require('node:path');
const out=path.resolve(__dirname,'../reports/gongsha-gold-arc-20261206');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const results=[];
  for(const direction of [1,-1]){
   const page=await browser.newPage({viewport:{width:540,height:900},deviceScaleFactor:1});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install();
   await page.goto(new URL('?map=squareForest&test=1',process.env.QA_URL||'http://127.0.0.1:9400/').href);
   await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady&&window.__project.game.battle.units.length>1,null,{timeout:60000});
   await page.clock.pauseAt(await page.evaluate(()=>Date.now()+100));
   const event=await page.evaluate(direction=>{
    const g=window.__project.game,b=g.battle;
    g.paused=true;g.clearGongshaFx();
    g.economy.transaction(s=>{s.skills.gongsha=4;});
    b.events.length=0;b.setInput(0,0);
    b.enabled={kaitian:false,zhuri:false,liehuo:false};
    b.gongshaEnabled=true;b.cishaEnabled=false;
    const h=b.hero,t=b.units[1];
    h.hp=h.maxHp=100000;h.state='idle';h.castPhase='none';h.lastAttackAt=undefined;h.target=t.id;
    t.x=h.x+direction*1.3;t.y=h.y;t.origin={x:t.x,y:t.y};t.hp=t.maxHp=100000;t.speed=0;t.alert=0;t.target=-1;
    for(const u of b.units.slice(2)){u.hp=0;g.actors.get(u.id).root.active=false;}
    g.actors.get(t.id).root.active=true;g.updateWorld(1);b.step();
    const e=b.events.find(e=>e.type==='attack'&&e.unit===0);g.consumeEvents();g.paused=false;
    return {event:e, count:g.gongshaFx.length,facing:b.hero.facing};
   },direction);
   console.log('Attack event',event);
   assert.ok(event.event?.gongshaEnabled && !event.event?.cishaEnabled && event.count===1);
   assert.equal(event.facing,direction);
   const frames=[];
   for(let tick=0;tick<120&&frames.length<6;tick++){
    await page.clock.runFor(16);
    const s=await page.evaluate(()=>{
     const g=window.__project.game,f=g.gongshaFx[0];
     g.syncGongshaFx();
     const p=g.captureWeaponFxPose(), q=f?.node.position;
     return {frame:f?.frame,active:f?.node.active,angle:f?.node.angle,x:q?.x,y:q?.y,p,projectile:!!f?.extension.node.active};
    });
    if(!s.active||frames.includes(s.frame))continue;
    assert.ok(s.p&&Number.isFinite(s.angle),JSON.stringify(s));
    assert.equal(s.projectile,false);
    assert.ok(Math.hypot(s.x-(s.p.gx+.28*s.p.tipDX),s.y-(s.p.gy+.28*s.p.tipDY))<0.04);
    frames.push(s.frame);
    await page.screenshot({path:path.join(out,`${direction>0?'right':'left'}-${s.frame+1}.png`)});
   }
   assert.deepEqual(frames,[0,1,2,3,4,5]);
   await page.clock.runFor(170);
   assert.equal(await page.evaluate(()=>window.__project.game.gongshaFx.some(f=>f.extension.node.active)),false);
   assert.deepEqual(errors,[]);
   results.push({direction,frames,projectile:false,errors});
   await page.close();
  }
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(results,null,2));
  console.log('PASS',JSON.stringify(results));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});


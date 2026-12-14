const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=process.env.PROJECT_TEST_REPORT||path.resolve(__dirname,'../reports/warrior-formulas-trial-20261104');fs.mkdirSync(report,{recursive:true});const base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
(async()=>{const results=[];for(const channel of ['chrome','msedge']){
 const browser=await chromium.launch({channel,headless:true});try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'?map=attributeTrial&test=1');await p.waitForFunction(()=>window.__demoReady);
 await p.evaluate(()=>{const g=window.__project.game;g.restart();g.battle.applyAttributes({...g.battle.characterAttributes,dropRateBonusBps:100000});});
 await p.waitForFunction(()=>window.__project.game.battle.kills>=1,{},{timeout:20000});
 const first=await p.evaluate(()=>{const g=window.__project.game,d=g.equipmentDrops,n=d.active.length;d.enemyDied(1,{x:0,y:0});return{kills:g.battle.kills,hp:g.battle.hero.hp,items:d.active.map(x=>x.item.id),before:n,after:d.active.length,time:g.battle.time};});
 assert.equal(first.before,1);assert.equal(first.after,1);assert.deepEqual(first.items,['weapon-wood-sword-192-width2-20261028']);
 await p.screenshot({path:path.join(report,channel+'-actual-drop.png')});
 await p.waitForFunction(()=>window.__project.game.battle.kills>=2,{},{timeout:25000});
 const second=await p.evaluate(()=>{const g=window.__project.game;return{kills:g.battle.kills,pickups:g.equipmentDrops.pickups.length,active:g.equipmentDrops.active.length,time:g.battle.time};});assert.ok(second.pickups>=1);assert.equal(second.active,1);
 await p.evaluate(()=>{const g=window.__project.game;g.paused=true;g.battle.respawns.clear();g.battle.units[1].hp=0;g.battle.hero.hp=10;g.battle.recovery.reset();g.battle.hero.target=-1;window.__demo.externalInput=true;g.battle.setInput(1,0);});
 const t=await p.evaluate(()=>window.__project.game.battle.time);await p.waitForTimeout(200);assert.equal(await p.evaluate(()=>window.__project.game.battle.time),t);
 const x=await p.evaluate(()=>window.__project.game.battle.hero.x);await p.evaluate(()=>window.__project.game.paused=false);
 await p.waitForFunction(t=>window.__project.game.battle.time>=t+5050,t,{timeout:12000});
 const heal=await p.evaluate(()=>{const b=window.__project.game.battle;return{hp:b.hero.hp,x:b.hero.x,speed:b.hero.speed};});assert.equal(heal.hp,11);assert.ok(heal.x>x);assert.equal(heal.speed,3.5);
 await p.evaluate(()=>window.__project.game.battle.hero.hp=0);await p.waitForFunction(()=>window.__project.game.battle.result==='defeat');await p.waitForTimeout(250);assert.equal(await p.evaluate(()=>window.__project.game.battle.hero.hp),0);
 await p.evaluate(()=>{const g=window.__project.game;g.restart();window.__project.store.sync();});assert.equal(await p.evaluate(()=>window.__project.game.battle.hero.hp),19);assert.deepEqual(errors,[]);
 results.push({channel,first,second,heal,deathRestart:true,errors});console.log('PASS gameplay',channel,JSON.stringify(results.at(-1)));
 }finally{await browser.close();}}
 fs.writeFileSync(path.join(report,'gameplay-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

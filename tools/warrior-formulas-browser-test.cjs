const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=process.env.PROJECT_TEST_REPORT||path.resolve(__dirname,'../reports/warrior-formulas-trial-20261104');fs.mkdirSync(report,{recursive:true});
const base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const ready=p=>p.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
const url=map=>base+'?map='+map+'&test=1&rev=warrior-formulas-trial-20261104';
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<720}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text()+' @ '+m.location().url);});p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')console.error('NETWORK',r.url(),r.failure()?.errorText);});
   await p.addInitScript(({experience})=>{
    if(!localStorage.getItem('warrior-test-initialized')){
     localStorage.setItem('warrior-test-initialized','1');localStorage.setItem('project.equipment','{"marker":"production-equipment"}');localStorage.setItem('project.combat','{"marker":"production-combat"}');
     if(experience)localStorage.setItem('project.attributeTrial.progression.v1',JSON.stringify({version:1,level:1,experience}));
    }
   },{experience:width===390?0:80});
   await p.goto(url('attributeTrial'));await ready(p);
   const initial=await p.evaluate(()=>{
    const g=window.__project.game,b=g.battle;g.paused=true;window.warriorTrace=[];
    const grant=b.grantExperience.bind(b);b.grantExperience=amount=>{const before={hp:b.hero.hp,maxHp:b.hero.maxHp,level:b.progression.level};const change=grant(amount);window.warriorTrace.push({before,after:{hp:b.hero.hp,maxHp:b.hero.maxHp,level:b.progression.level},change});return change;};
    // Stop on the upgrade itself so the results cannot race the next kill.
    b.subscribeProgression(()=>{if(b.progression.level>=2)g.paused=true;});
    return {progress:b.progression.snapshot(),hud:g.topHud.values.experienceProgress,gate:b.characterAttributes.attackIntervalMs,sheep:{hp:b.units[1].maxHp,attack:b.units[1].attackRange,period:b.units[1].skill.delayTime+b.units[1].skill.reloadTime}};
   });
   assert.equal(initial.gate,1386);assert.deepEqual(initial.sheep,{hp:20,attack:[1,3],period:3000});assert.equal(initial.hud,width===390?0:.8);
   await p.evaluate(()=>window.__project.game.paused=false);
   await p.waitForFunction(()=>window.__project.game.battle.progression.level===2,{},{timeout:95000});
   const upgraded=await p.evaluate(()=>{
    const g=window.__project.game,b=g.battle,progress=b.progression.snapshot();
    const drops=g.equipmentDrops.active.length;g.equipmentDrops.enemyDied(1,{x:0,y:0});
    return {time:b.time,kills:b.kills,hp:b.hero.hp,maxHp:b.hero.maxHp,progress,trace:window.warriorTrace,save:JSON.parse(localStorage.getItem('project.attributeTrial.progression.v1')),hud:g.topHud.values.experienceProgress,
     drops,dropsAfterDuplicate:g.equipmentDrops.active.length,saveAfterDuplicate:JSON.parse(localStorage.getItem('project.attributeTrial.progression.v1')),
     oldEquipment:localStorage.getItem('project.equipment'),oldCombat:localStorage.getItem('project.combat')};
   });
   assert.equal(upgraded.kills,width===390?5:1);assert.equal(upgraded.maxHp,24);assert.deepEqual(upgraded.progress,{version:2,level:2,experience:0,totalExperience:100});
   assert.deepEqual(upgraded.save,upgraded.progress);assert.deepEqual(upgraded.saveAfterDuplicate,upgraded.progress);assert.equal(upgraded.hud,0);assert.equal(upgraded.dropsAfterDuplicate,upgraded.drops);
   assert.equal(upgraded.oldEquipment,'{"marker":"production-equipment"}');assert.equal(upgraded.oldCombat,'{"marker":"production-combat"}');
   const levelUp=upgraded.trace.at(-1);assert.equal(levelUp.after.hp,Math.min(levelUp.after.maxHp,levelUp.before.hp+5));
   await p.screenshot({path:path.join(report,`${channel}-${width}-actual-level-up.png`)});
   await p.evaluate(()=>window.__project.openPanel('character'));await p.waitForFunction(()=>window.__project.ui.phase==='ready');
   const panel=await p.evaluate(()=>({values:window.__project.ui.character.snapshot(),font:window.__project.ui.character.experience.fontSize,width:window.__project.ui.character.root.getComponent('cc.UITransform').width*window.__project.ui.character.root.scale.x}));
   assert.equal(panel.values.identity,'战士 · Lv.2');assert.equal(panel.values.experience,'经验 0 / 200');assert.equal(panel.values.maxHp,'24');assert.equal(panel.font,25);assert.ok(Math.abs(panel.width-704)<.001);
   const pausedAt=await p.evaluate(()=>window.__project.game.battle.time);await p.waitForTimeout(200);assert.equal(await p.evaluate(()=>window.__project.game.battle.time),pausedAt);
   await p.screenshot({path:path.join(report,`${channel}-${width}-level-two-panel.png`)});
   // Restore in a fresh page lifecycle; no test hook survives this navigation.
   await p.reload();await ready(p);
   const restored=await p.evaluate(()=>{const g=window.__project.game;g.paused=true;return{progress:g.battle.progression.snapshot(),hp:g.battle.hero.hp,maxHp:g.battle.hero.maxHp,hud:g.topHud.values.experienceProgress,equipment:Object.fromEntries(Object.entries(window.__project.store.equipment.slots).map(([k,v])=>[k,v?.id]))};});
   assert.deepEqual(restored.progress,upgraded.progress);assert.equal(restored.hp,24);assert.equal(restored.maxHp,24);assert.equal(restored.hud,0);
   const health=await p.evaluate(()=>{const g=window.__project.game,b=g.battle;b.hero.hp=10;window.__project.store.sync();const afterEquip=b.hero.hp;b.grantExperience(200);return{afterEquip,hp:b.hero.hp,maxHp:b.hero.maxHp,level:b.progression.level,hud:g.topHud.values.experienceProgress};});
   assert.deepEqual(health,{afterEquip:10,hp:16,maxHp:30,level:3,hud:0});
   await p.evaluate(()=>{const g=window.__project.game;g.battle.hero.hp=0;g.paused=false;});await p.waitForFunction(()=>window.__project.game.battle.result==='defeat');
   await p.evaluate(()=>{const g=window.__project.game;g.paused=true;g.restart();});
   const restart=await p.evaluate(()=>{const b=window.__project.game.battle;return{level:b.progression.level,experience:b.progression.experience,hp:b.hero.hp,maxHp:b.hero.maxHp};});
   assert.deepEqual(restart,{level:3,experience:0,hp:30,maxHp:30});
   const regressions=[];
   for(const map of ['noviceCamp','centipedeCave','lostDesert']){
    await p.goto(url(map));await ready(p);
    const state=await p.evaluate(()=>{const g=window.__project.game;g.paused=true;return{map:g.map.id,profile:g.battle.attributeProfile,hp:g.battle.hero.maxHp,count:g.battle.enemyCount,trialSave:JSON.parse(localStorage.getItem('project.attributeTrial.progression.v1'))};});
    assert.equal(state.map,map);assert.equal(state.profile,'legacy');assert.equal(state.hp,200);assert.equal(state.trialSave.level,3);
    if(map==='lostDesert')assert.equal(state.count,0);else assert.ok(state.count>0);regressions.push(state);
   }
   await p.goto(url('attributeTrial'));await ready(p);await p.evaluate(()=>window.__project.game.paused=true);
   assert.equal(await p.evaluate(()=>window.__project.game.battle.progression.level),3);
   assert.deepEqual(errors,[]);results.push({channel,width,height,initial,upgraded,panel,restored,health,restart,regressions,errors});
   fs.writeFileSync(path.join(report,'warrior-browser-progress.json'),JSON.stringify(results,null,2));console.log('PASS warrior browser',channel,width,height,'kills',upgraded.kills,'at',upgraded.time);
   await context.close();
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'warrior-browser-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

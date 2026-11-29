const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/warrior-formulas-trial-20261104');
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{
   const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.goto('http://127.0.0.1:9400/?map=attributeTrial&test=1&rev=warrior-formulas-trial-20261104');
   await page.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
   await page.evaluate(()=>window.__project.openPanel('character'));await page.waitForFunction(()=>window.__project.ui.phase==='ready');
   const result=await page.evaluate(()=>{const g=window.__project.game,c=g.popups.character;return{profile:g.battle.attributeProfile,progress:g.battle.snapshot().progression,values:c.snapshot(),sheepHp:g.battle.units[1].maxHp,gate:g.battle.characterAttributes.attackIntervalMs,experienceFont:c.experience.fontSize};});
   assert.equal(result.profile,'classic');assert.equal(result.progress.level,1);assert.equal(result.values.maxHp,'19');assert.equal(result.sheepHp,20);assert.equal(result.gate,1386);assert.equal(result.experienceFont,25);assert.equal(result.values.attackSpeed,'0.7次/秒');
   await page.screenshot({path:path.join(report,channel+'-main-390.png')});assert.deepEqual(errors,[]);results.push({channel,result,errors});console.log('PASS main 9400',channel);
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'main-smoke.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

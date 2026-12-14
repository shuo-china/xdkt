const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=womaTemple&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const actual=await page.evaluate(()=>{
   const {map,economy}=window.__project.game;
   if(map.id!=='womaTemple')throw Error('wrong map');
   return ['bloodZombie','zumaStatue','zumaGuardian','zumaLeader'].map(kind=>{
    const plan=economy.rewardPlan(map.id,kind);
    if(plan.drop.mode!=='perTier')throw Error('wrong drop mode');
    return [...['沃玛','祖玛','赤月','雷霆'].map(t=>+economy.baseTierDropPercent(map.id,kind,t).toFixed(9)),plan.reward.experience];
   });
  });
  assert.deepEqual(actual,[[3.6,1.2,.2,0,162],[3.5,1.3,.3,0,183],[3.4,1.5,.4,.2,207],[22,16,6,1.5,735]]);
  assert.deepEqual(errors,[]);console.log('PASS',JSON.stringify(actual));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

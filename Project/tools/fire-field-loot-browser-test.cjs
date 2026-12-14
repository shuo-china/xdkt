const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=scorchingCanyon&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const result=await page.evaluate(()=>{
   const game=window.__project.game;
   if(game.map.id!=='scorchingCanyon')throw new Error('unexpected map');
   return ['fireLizard','templeGuard','giantScytheSpider','fireDragonGod'].map(kind=>{
    const p=game.economy.rewardPlan(game.map.id,kind),r=p.reward;
    if(p.drop.mode!=='perTier')throw new Error('unexpected drop mode');
    return [...['雷霆','战神','王者','天龙'].map(t=>+game.economy.baseTierDropPercent(game.map.id,kind,t).toFixed(8)),r.experience,r.goldMin,r.goldMax,r.yuanbaoChanceBps,p.respawnMs];
   });
  });
  assert.deepEqual(result,[
    [1.71517028,0.6468,.0675,.018,400,96,130,1550,34000],
    [1.85758514,0.7,.07875,.021,439,104,142,1600,37000],
    [2,0.7532,.09,.024,479,114,154,1700,40000],
    [15,7,3,.8,1830,504,678,10000,1250000],
  ]);
  assert.deepEqual(errors,[]);console.log('PASS',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

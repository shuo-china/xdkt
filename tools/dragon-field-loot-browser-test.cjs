const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=demonDragonWasteland&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const actual=await page.evaluate(()=>{
   const {map,economy}=window.__project.game;
   if(map.id!=='demonDragonWasteland')throw Error('wrong map');
   return ['dragonMoth','demonDragonBladesman','demonDragonBruiser','magicDragonLord'].map(kind=>{
    const plan=economy.rewardPlan(map.id,kind);
    if(plan.drop.mode!=='perTier')throw Error('wrong drop mode');
    return [...['赤月','雷霆','战神','王者','天龙'].map(t=>+economy.baseTierDropPercent(map.id,kind,t).toFixed(12)),plan.reward.experience];
   });
  });
  const expected=[
   [1.2,0.6860681114551084,.231,0.01194633795,0,262],
   [1.3,0.7430340557275541,.25,0.01378423605,0,288],
   [1.4,.8,.269,0.015622134,0,318],
   [13,6,2.5,.8,.15,1150],
  ];
  assert.equal(actual.length,expected.length);
  expected.forEach((row,i)=>row.forEach((value,j)=>assert.ok(Math.abs(actual[i][j]-value)<1e-10, JSON.stringify(actual))));
  assert.deepEqual(errors,[]);console.log('PASS',JSON.stringify(actual));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

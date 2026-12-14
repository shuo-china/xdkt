const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=lostDesert&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const rows=await page.evaluate(()=>{
   const {economy,map}=window.__project.game;
   if(map.id!=='lostDesert')throw Error('wrong map');
   return ['redBoar','scorpionSnake','whiteBoar','niumoKing'].map(kind=>{
    const p=economy.rewardPlan(map.id,kind);
    return [...['入门','成长','沃玛','祖玛'].map(t=>Number(economy.baseTierDropPercent(map.id,kind,t).toFixed(8))),p.reward.experience];
   });
  });
  assert.deepEqual(rows,[[4.2,2.8,.32,0,65],[3.9,3.1,.4,0,74],[0,5.2,.7,0,85],[0,33,9,1.5,300]]);
  assert.deepEqual(errors,[]);
  console.log('PASS',JSON.stringify(rows));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

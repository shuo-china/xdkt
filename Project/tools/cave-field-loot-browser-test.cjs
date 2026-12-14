const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=centipedeCave&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const result=await page.evaluate(()=>{
   const game=window.__project.game, economy=game.economy, map=game.map.id;
   return {map, kinds:['scorpion','steelFangSpiderNew','blackJawSpider','corpseKing'].map(kind=>{
    const plan=economy.rewardPlan(map,kind);
    const percent=tier=>Number(economy.baseTierDropPercent(map,kind,tier).toFixed(8));
    return {kind,mode:plan.drop.mode,starter:percent('入门'),growth:percent('成长'),
      total:Number((plan.drop.chanceBps/100).toFixed(8)),xp:plan.reward.experience};
   })};
  });
  assert.equal(result.map,'centipedeCave');
  assert.deepEqual(result.kinds.slice(0,3),[
    {kind:'scorpion',mode:'perTier',starter:8,growth:1.6,total:9.472,xp:34},
    {kind:'steelFangSpiderNew',mode:'perTier',starter:7,growth:2.2,total:9.046,xp:42},
    {kind:'blackJawSpider',mode:'perTier',starter:6.5,growth:2.9,total:9.2115,xp:50},
  ]);
  assert.equal(result.kinds[3].starter,33);
  assert.equal(result.kinds[3].growth,25);
  assert.deepEqual(errors,[]);
  console.log('PASS',JSON.stringify(result));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

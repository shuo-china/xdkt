const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=squareForest&test=1');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
  const current=await page.evaluate(()=>{
   const game=window.__project.game, economy=game.economy, map=game.map.id;
   return {map, kinds:['sheep','deer','orc','evilCentipede'].map(kind=>{
    const plan=economy.rewardPlan(map,kind);
    return {kind,mode:plan.drop.mode,starter:economy.baseTierDropPercent(map,kind,'入门'),
      growth:economy.baseTierDropPercent(map,kind,'成长'),xp:plan.reward.experience,
      gold:[plan.reward.goldMin,plan.reward.goldMax],diamond:plan.reward.yuanbaoChanceBps};
   })};
  });
  assert.equal(current.map,'squareForest');
  assert.deepEqual(current.kinds,[
    {kind:'sheep',mode:'perTier',starter:18,growth:0,xp:11,gold:[2,5],diamond:450},
    {kind:'deer',mode:'perTier',starter:21,growth:0,xp:17,gold:[4,6],diamond:500},
    {kind:'orc',mode:'perTier',starter:27,growth:0,xp:25,gold:[5,8],diamond:500},
    {kind:'evilCentipede',mode:'perTier',starter:66,growth:5,xp:88,gold:[18,30],diamond:10000},
  ]);
  assert.deepEqual(errors,[]);
  console.log('PASS',JSON.stringify(current));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});


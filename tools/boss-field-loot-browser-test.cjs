const {chromium}=require('playwright'), assert=require('node:assert/strict');
const tiers=['入门','成长','沃玛','祖玛','赤月','雷霆','战神','王者','天龙'];
const fixtures=[
 ['squareForest','evilCentipede',[66,5,0,0,0,0,0,0,0],88,[18,30,10000,1,2],210000],
 ['centipedeCave','corpseKing',[33,25,2.5,0,0,0,0,0,0],178,[41,67,10000,2,4],300000],
 ['lostDesert','niumoKing',[0,33,9,1.5,0,0,0,0,0],300,[82,118,10000,3,6],400000],
 ['womaForestTemple','womaLeader',[0,25,16,5,1.5,0,0,0,0],465,[138,192,10000,5,9],525000],
 ['womaTemple','zumaLeader',[0,0,22,16,6,1.5,0,0,0],735,[212,288,10000,8,13],680000],
 ['demonDragonWasteland','magicDragonLord',[0,0,0,0,13,6,2.5,.8,.15],1150,[318,438,10000,13,22],920000],
 ['scorchingCanyon','fireDragonGod',[0,0,0,0,0,15,7,3,.8],1830,[504,678,10000,14,22],1250000],
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('http://127.0.0.1:9400/?map=squareForest&test=1');
  await page.waitForFunction(()=>window.__demoReady && window.__project?.game?.economyReady,null,{timeout:75000});
  const actual=await page.evaluate(({fixtures,tiers})=>{
   const economy=window.__project.game.economy;
   return fixtures.map(([map,kind])=>{
    const plan=economy.rewardPlan(map,kind);
    if(!plan?.isBoss||plan.drop?.mode!=='perTier')throw Error('wrong boss reward plan: '+kind);
    const r=plan.reward;
    return [map,kind,tiers.map(tier=>Number(economy.baseTierDropPercent(map,kind,tier).toFixed(8))),r.experience,[r.goldMin,r.goldMax,r.yuanbaoChanceBps,r.yuanbaoMin,r.yuanbaoMax],plan.respawnMs];
   });
  },{fixtures,tiers});
  assert.deepEqual(actual,fixtures);
  assert.deepEqual(errors,[]);
  console.log('PASS: all 63 equipment rate cells, seven bosses and unchanged currencies, XP and respawn.');
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

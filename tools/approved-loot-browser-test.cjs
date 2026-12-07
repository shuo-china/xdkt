
const {chromium}=require('playwright'), fs=require('fs'), assert=require('node:assert/strict');
const dir='D:/Codex/Temp/xdkt-drop-charts-20261207';
const wanted=require('./fixtures/approved-field-loot-20261207.json');
const tiers=['入门','成长','沃玛','祖玛','赤月','雷霆','战神','王者','天龙'];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const actual=[];
  for(const map of [...new Set(wanted.map(x=>x.mapId))]){
   const page=await browser.newPage(), errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:9400/?map='+map+'&test=1');
   await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:75000});
   const list=wanted.filter(x=>x.mapId===map);
   const cells=await page.evaluate(({map,ids,tiers})=>{
    const g=window.__project.game;
    if(g.map.id!==map)throw new Error('wrong map');
    return ids.map(id=>{
     const p=g.economy.rewardPlan(map,id);
     if(p.drop.mode!=='perTier')throw new Error(id+' wrong drop mode');
     return Object.fromEntries(tiers.map(t=>[t,g.economy.baseTierDropPercent(map,id,t)]));
    });
   },{map,ids:list.map(x=>x.id),tiers});
   for(let i=0;i<list.length;i++){
    for(const t of tiers)assert.ok(Math.abs(cells[i][t]-(list[i].rates[t]??0))<1e-8,JSON.stringify([map,list[i].id,t,cells[i][t],list[i].rates[t]]));
    actual.push({...list[i],rates:cells[i]});
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.equal(actual.length,29);if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(actual));console.log('PASS: 29 monsters, 261 base rates match the approved tables');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});


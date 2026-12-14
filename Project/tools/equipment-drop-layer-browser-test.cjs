const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../reports/equipment-drop-above-monsters-20261104');
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const width of [1280,390]){
   const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await page.goto('http://127.0.0.1:9400/?map=noviceCamp&monster=mixed&test=1');await page.waitForFunction(()=>window.__demoReady,null,{timeout:120000});
   const result=await page.evaluate(()=>{
    const g=__project.game,fx=g.equipmentDrops;g.pauseController.set('layer-test',true);g.restart();
    const check=(v,m)=>{if(!v)throw Error(m)},items=__project.store.items;let checks=0;
    for(const item of items){
     const d=fx.preview(item.id,true);
     for(const y of [-10000,0,10000])for(const age of [.25,.8,1.95]){
      d.end.y=y;d.age=age;fx.draw(d);g.updateWorld(0);
      check(d.root.parent.parent===g.objects.parent,'Drop changed world transform');
      check(d.root.parent.getSiblingIndex()>g.objects.getSiblingIndex(),'Drop below monsters');
      check(d.root.parent.getSiblingIndex()<g.overlay.getSiblingIndex(),'Drop above labels');
      check(d.tag.parent===g.overlay,'Name layer changed');
      check(!g.objects.children.includes(d.root),'Drop rejoined actor sorting');
      if(d.column)check(d.column.node.parent.parent===d.root,'Column detached from drop');checks++;
     }
     fx.closePreview();
    }
    // Real battle events still create drops, collect them, and rearm the same enemy ID.
    g.restart();const b=g.battle,target=b.units.find(u=>u.kind==='sheep'),deaths=[];b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];
    for(let i=0;i<2400&&deaths.length<2;i++){
     const live=b.units[target.id];if(live.hp>0){live.hp=1;b.hero.target=live.id;b.hero.x=live.x-1;b.hero.y=live.y}else{b.hero.x=live.origin.x-4;b.hero.y=live.origin.y}
     b.step();const died=b.events.some(e=>e.type==='death'&&e.unit===target.id);g.consumeEvents();
     if(died){const d=fx.active.at(-1);check(d&&d.root.parent.getSiblingIndex()>g.objects.getSiblingIndex(),'Actual drop below actors');deaths.push(b.time)}fx.update(.05,false);
    }
    check(deaths.length===2,'Respawn drop failed');for(let i=0;i<50;i++)fx.update(.05,false);check(fx.pickups.length>0,'Pickup failed');
    g.restart();check(!fx.active.length,'Restart retained drops');
    // Place equipment over a live deer whose foot would previously sort in front of it.
    const deer=b.units.find(u=>u.kind==='deer');deer.x=b.hero.x+1;deer.y=b.hero.y+1;g.updateWorld(10);
    const item=items.find(i=>i.name==='裁决之杖')||items.find(i=>i.kind==='weapon'&&i.tier==='进阶');
    const d=fx.spawn(item.id,{x:deer.x*(1280/26),y:deer.y*(1280/26)+25},true);d.age=.8;fx.draw(d);g.updateWorld(0);
    return {items:items.length,sortChecks:checks,deaths,worldOrder:g.world.children.map(n=>n.name),dropId:item.id};
   });
   await page.screenshot({path:path.join(out,`${channel}-${width}-above.png`)});
   // Capture the previous ordering at identical positions for visual comparison, then restore.
   await page.evaluate(()=>{const g=__project.game,d=g.equipmentDrops.active[0];d.root.parent=g.objects;d.root.depth=d.root.position.y;g.updateWorld(0)});
   await page.screenshot({path:path.join(out,`${channel}-${width}-old-order.png`)});
   await page.evaluate(()=>{const g=__project.game,d=g.equipmentDrops.active[0];d.root.parent=g.equipmentDrops.dropLayer;g.updateWorld(0);g.restart()});
   await page.waitForTimeout(100);
   assert.equal(await page.evaluate(()=>__project.game.equipmentDrops.dropLayer.children.length),0);
   assert.deepEqual(errors,[]);results.push({channel,width,...result,errors});console.log('PASS',JSON.stringify(results.at(-1)));await page.close();
  }}finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
